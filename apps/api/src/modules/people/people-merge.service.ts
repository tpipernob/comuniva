import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  FamilyMemberRole,
  MergePeopleDiscardedAccountAction,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
  PersonMergeConflictField,
  PersonMergeNotesChoice,
  PersonMergeSide,
  extractBirthMonth,
  type MergePeopleInput,
  type MergePeopleResponseDto,
  type PersonDto,
  type PersonFamilySummaryDto,
  type PersonMergeAccountConflictDto,
  type PersonMergeAccountSummaryDto,
  type PersonMergeAutoFillDto,
  type PersonMergeFamilyConflictDto,
  type PersonMergeFamilySummaryDto,
  type PersonMergeFieldConflictDto,
  type PersonMergePreviewQuery,
  type PersonMergePreviewResponseDto,
  type PersonMergeTransferSummaryDto,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  ChurchRole as PrismaChurchRole,
  FamilyMemberRole as PrismaFamilyMemberRole,
  KidsTeamRole as PrismaKidsTeamRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  PersonMaritalStatus as PrismaPersonMaritalStatus,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
  PersonRelationshipType as PrismaPersonRelationshipType,
  Prisma,
  WorshipConstraintType as PrismaWorshipConstraintType,
  WorshipSkillPriority as PrismaWorshipSkillPriority,
  WorshipTeamRole as PrismaWorshipTeamRole,
  type ChurchMembership,
  type Family,
  type FamilyMember,
  type KidsChildProfile,
  type KidsTeamMember,
  type Person,
  type User,
  type WorshipTeamMember,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';

type TxClient = Prisma.TransactionClient;

type PersonForMerge = Person & {
  user: (User & { memberships: ChurchMembership[] }) | null;
  familyMembership:
    | (FamilyMember & {
        family: Family & {
          members: Array<
            FamilyMember & {
              person: Pick<Person, 'id' | 'fullName'>;
            }
          >;
        };
      })
    | null;
  worshipTeamMembers: WorshipTeamMember[];
  kidsTeamMembers: KidsTeamMember[];
  kidsChildProfiles: KidsChildProfile[];
};

const MEMBERSHIP_PRIORITY: Record<PersonMembershipStatus, number> = {
  [PersonMembershipStatus.MEMBER]: 3,
  [PersonMembershipStatus.ATTENDEE]: 2,
  [PersonMembershipStatus.VISITOR]: 1,
};

const FAMILY_ROLE_PRIORITY: Record<PrismaFamilyMemberRole, number> = {
  [PrismaFamilyMemberRole.SPOUSE]: 4,
  [PrismaFamilyMemberRole.RESPONSIBLE]: 3,
  [PrismaFamilyMemberRole.CHILD]: 2,
  [PrismaFamilyMemberRole.OTHER]: 1,
};

const WORSHIP_ROLE_PRIORITY: Record<PrismaWorshipTeamRole, number> = {
  [PrismaWorshipTeamRole.LEADER]: 3,
  [PrismaWorshipTeamRole.MINISTER]: 2,
  [PrismaWorshipTeamRole.MEMBER]: 1,
};

const KIDS_ROLE_PRIORITY: Record<PrismaKidsTeamRole, number> = {
  [PrismaKidsTeamRole.LEADER]: 3,
  [PrismaKidsTeamRole.VOLUNTEER]: 2,
  [PrismaKidsTeamRole.MEDIA]: 1,
};

const GENDER_LABELS: Record<PersonGender, string> = {
  [PersonGender.MALE]: 'Masculino',
  [PersonGender.FEMALE]: 'Feminino',
};

const MEMBERSHIP_LABELS: Record<PersonMembershipStatus, string> = {
  [PersonMembershipStatus.MEMBER]: 'Membro',
  [PersonMembershipStatus.ATTENDEE]: 'Congregado',
  [PersonMembershipStatus.VISITOR]: 'Visitante',
};

const MARITAL_LABELS: Record<PersonMaritalStatus, string> = {
  [PersonMaritalStatus.SINGLE]: 'Solteiro(a)',
  [PersonMaritalStatus.MARRIED]: 'Casado(a)',
  [PersonMaritalStatus.WIDOWED]: 'Viúvo(a)',
  [PersonMaritalStatus.DIVORCED]: 'Divorciado(a)',
};

const SYMMETRIC_RELATIONSHIP_TYPES = new Set<PrismaPersonRelationshipType>([
  PrismaPersonRelationshipType.SIBLING,
  PrismaPersonRelationshipType.OTHER_RELATIVE,
]);

@Injectable()
export class PeopleMergeService {
  constructor(private readonly prisma: PrismaService) {}

  async getMergePreview(
    actor: AuthenticatedContext,
    query: PersonMergePreviewQuery,
  ): Promise<PersonMergePreviewResponseDto> {
    const churchId = actor.churchId;
    const { target, source } = await this.loadPairForMerge(
      this.prisma,
      churchId,
      query.targetPersonId,
      query.sourcePersonId,
    );

    const activeAdminCount = await this.countActiveChurchAdmins(this.prisma, churchId);
    const accountConflict = this.buildAccountConflict(actor, target, source, activeAdminCount);
    const familyConflict = this.buildFamilyConflict(target, source);
    const { fieldConflicts, autoFilledFields } = this.buildFieldDiffs(
      target,
      source,
      accountConflict,
    );
    const transferSummary = await this.buildTransferSummary(churchId, target, source);

    return {
      target: this.toPersonDto(target),
      source: this.toPersonDto(source),
      fieldConflicts,
      autoFilledFields,
      accountConflict,
      familyConflict,
      transferSummary,
    };
  }

  async mergePeople(
    actor: AuthenticatedContext,
    input: MergePeopleInput,
  ): Promise<MergePeopleResponseDto> {
    const churchId = actor.churchId;
    const actorSnapshot = this.resolveActorSnapshot(actor);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const { target, source } = await this.loadPairForMerge(
          tx,
          churchId,
          input.targetPersonId,
          input.sourcePersonId,
        );

        const activeAdminCount = await this.countActiveChurchAdmins(tx, churchId);
        const accountConflict = this.buildAccountConflict(actor, target, source, activeAdminCount);
        const familyConflict = this.buildFamilyConflict(target, source);

        const { finalUserId, discardedAccount, discardedAccountAction } =
          this.resolveAccountDecision(actor, target, source, accountConflict, input.accountChoice);

        const familyDecision = this.resolveFamilyDecision(familyConflict, input.familyChoice);

        const scalarUpdate = this.buildMergedScalarData(
          target,
          source,
          accountConflict,
          input.fieldChoices,
        );

        // 1. Free unique fields (userId, email) on source before updating target
        await tx.person.update({
          where: { id: source.id },
          data: {
            userId: null,
            email: null,
          },
        });

        // If switching target from its old userId to source's userId, clear target.userId first
        if (target.userId && finalUserId && target.userId !== finalUserId) {
          await tx.person.update({
            where: { id: target.id },
            data: { userId: null },
          });
        }

        // 2. Handle discarded account (pre-registration cancellation or deactivation)
        let discardedAccountEmail: string | null = null;
        if (discardedAccount) {
          discardedAccountEmail = discardedAccount.user.email;

          if (discardedAccountAction === MergePeopleDiscardedAccountAction.CANCELLED_PRE_REGISTRATION) {
            const otherChurchMemberships = await tx.churchMembership.count({
              where: {
                userId: discardedAccount.user.id,
                churchId: { not: churchId },
              },
            });

            if (otherChurchMemberships === 0) {
              await tx.user.delete({
                where: { id: discardedAccount.user.id },
              });
            } else {
              await tx.churchMembership.delete({
                where: {
                  churchId_userId: {
                    churchId,
                    userId: discardedAccount.user.id,
                  },
                },
              });
            }

            await tx.churchAccessAuditLog.create({
              data: {
                churchId,
                actorUserId: actor.userId,
                actorName: actorSnapshot.name,
                actorEmail: actorSnapshot.email,
                targetUserId: otherChurchMemberships === 0 ? null : discardedAccount.user.id,
                targetPersonId: target.id,
                targetName: discardedAccount.user.name,
                targetEmail: discardedAccount.user.email,
                action: PrismaChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
                previousRole: discardedAccount.membership.role,
                newRole: null,
              },
            });
          } else if (discardedAccountAction === MergePeopleDiscardedAccountAction.DEACTIVATED) {
            await tx.user.update({
              where: { id: discardedAccount.user.id },
              data: { isActive: false },
            });

            if (discardedAccount.membership.role !== PrismaChurchRole.MEMBER) {
              await tx.churchMembership.update({
                where: { id: discardedAccount.membership.id },
                data: { role: PrismaChurchRole.MEMBER },
              });
            }

            await tx.churchAccessAuditLog.create({
              data: {
                churchId,
                actorUserId: actor.userId,
                actorName: actorSnapshot.name,
                actorEmail: actorSnapshot.email,
                targetUserId: discardedAccount.user.id,
                targetPersonId: target.id,
                targetName: discardedAccount.user.name,
                targetEmail: discardedAccount.user.email,
                action: PrismaChurchAccessAuditAction.DEACTIVATED,
                previousRole: discardedAccount.membership.role,
                newRole: PrismaChurchRole.MEMBER,
              },
            });
          }
        }

        // 3. Apply merged scalar fields + final userId to target
        await tx.person.update({
          where: { id: target.id },
          data: {
            ...scalarUpdate,
            userId: finalUserId,
          },
        });

        if (finalUserId && target.isActive) {
          const mergedFullName = (scalarUpdate.fullName ?? target.fullName).trim().slice(0, 120);
          const keptUserName =
            target.user?.id === finalUserId
              ? target.user.name
              : source.user?.id === finalUserId
                ? source.user.name
                : null;
          if (mergedFullName && keptUserName !== mergedFullName) {
            await tx.user.update({
              where: { id: finalUserId },
              data: { name: mergedFullName },
            });
          }
        }

        // 4. Merge family membership
        await this.mergeFamilyMembershipTx(tx, target, source, familyDecision);

        // 5. Merge guardian links (both directions)
        await this.mergeGuardianLinksTx(tx, churchId, target.id, source.id);

        // 6. Merge person relationships
        await this.mergeRelationshipsTx(tx, churchId, target.id, source.id);

        // 7. Merge family invitations & dependent link requests
        await this.mergeFamilyInvitationsTx(tx, churchId, target.id, source.id);
        await this.mergeDependentLinkRequestsTx(tx, churchId, target.id, source.id);

        // 8. Merge worship team membership & all children
        await this.mergeWorshipTeamTx(tx, churchId, target, source);

        // 9. Merge kids team membership & rotation assignments
        await this.mergeKidsTeamTx(tx, churchId, target, source);

        // 10. Merge kids child profile & kids check-ins
        await this.mergeKidsChildProfileTx(tx, target, source);
        await this.mergeKidsCheckinsTx(tx, churchId, target.id, source.id);

        // 11. Re-point existing audit logs from source to target and record PERSON_MERGED
        await tx.churchAccessAuditLog.updateMany({
          where: { churchId, targetPersonId: source.id },
          data: { targetPersonId: target.id },
        });

        const auditTargetName =
          `${scalarUpdate.fullName} (unificado com ${source.fullName})`.slice(0, 120);
        await tx.churchAccessAuditLog.create({
          data: {
            churchId,
            actorUserId: actor.userId,
            actorName: actorSnapshot.name,
            actorEmail: actorSnapshot.email,
            targetUserId: finalUserId,
            targetPersonId: target.id,
            targetName: auditTargetName,
            targetEmail: scalarUpdate.email,
            action: PrismaChurchAccessAuditAction.PERSON_MERGED,
          },
        });

        // 12. Permanently delete source person
        await tx.person.delete({
          where: { id: source.id },
        });

        const updatedTarget = await tx.person.findUniqueOrThrow({
          where: { id: target.id },
          include: {
            user: true,
            familyMembership: { include: { family: true } },
          },
        });

        return {
          person: this.toPersonDto(updatedTarget),
          mergedSourcePersonId: source.id,
          mergedSourceFullName: source.fullName,
          discardedAccountAction,
          discardedAccountEmail,
        };
      });
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Conflito de unicidade ao mesclar cadastros. Atualize a página e tente novamente.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  private async loadPairForMerge(
    db: PrismaService | TxClient,
    churchId: string,
    targetPersonId: string,
    sourcePersonId: string,
  ): Promise<{ target: PersonForMerge; source: PersonForMerge }> {
    if (targetPersonId === sourcePersonId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Selecione duas pessoas diferentes para mesclar.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const rows = await db.person.findMany({
      where: {
        churchId,
        id: { in: [targetPersonId, sourcePersonId] },
      },
      include: {
        user: {
          include: {
            memberships: {
              where: { churchId },
            },
          },
        },
        familyMembership: {
          include: {
            family: {
              include: {
                members: {
                  include: {
                    person: {
                      select: { id: true, fullName: true },
                    },
                  },
                },
              },
            },
          },
        },
        worshipTeamMembers: {
          where: { churchId },
        },
        kidsTeamMembers: {
          where: { churchId },
        },
        kidsChildProfiles: {
          where: { churchId },
        },
      },
    });

    const target = rows.find((row) => row.id === targetPersonId);
    const source = rows.find((row) => row.id === sourcePersonId);

    if (!target || !source) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Um dos cadastros selecionados não foi encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    return { target, source };
  }

  private async countActiveChurchAdmins(
    db: PrismaService | TxClient,
    churchId: string,
  ): Promise<number> {
    return db.churchMembership.count({
      where: {
        churchId,
        role: PrismaChurchRole.ADMIN,
        user: { isActive: true },
      },
    });
  }

  private buildAccountSummary(
    actor: AuthenticatedContext,
    person: PersonForMerge,
    activeAdminCount: number,
  ): PersonMergeAccountSummaryDto | null {
    if (!person.user) {
      return null;
    }

    const membership = person.user.memberships[0];
    const role = this.toSharedChurchRole(membership?.role ?? PrismaChurchRole.MEMBER);
    const hasLoggedIn = person.user.authUserId !== null;
    const isPreRegistration = !hasLoggedIn;

    let canDiscard = true;
    let discardBlockedReason: string | null = null;

    if (person.user.id === actor.userId) {
      canDiscard = false;
      discardBlockedReason = 'Você não pode descartar a sua própria conta de acesso.';
    } else if (role === ChurchRole.ADMIN && person.user.isActive && activeAdminCount <= 1) {
      canDiscard = false;
      discardBlockedReason = 'Esta é a única conta de administrador ativa da igreja.';
    }

    return {
      userId: person.user.id,
      email: person.user.email,
      name: person.user.name,
      role,
      isActive: person.user.isActive,
      hasLoggedIn,
      isPreRegistration,
      canDiscard,
      discardBlockedReason,
    };
  }

  private buildAccountConflict(
    actor: AuthenticatedContext,
    target: PersonForMerge,
    source: PersonForMerge,
    activeAdminCount: number,
  ): PersonMergeAccountConflictDto {
    const targetAccount = this.buildAccountSummary(actor, target, activeAdminCount);
    const sourceAccount = this.buildAccountSummary(actor, source, activeAdminCount);

    if (targetAccount && sourceAccount) {
      let defaultKeep: PersonMergeSide = PersonMergeSide.TARGET;
      if (!targetAccount.canDiscard && sourceAccount.canDiscard) {
        defaultKeep = PersonMergeSide.TARGET;
      } else if (!sourceAccount.canDiscard && targetAccount.canDiscard) {
        defaultKeep = PersonMergeSide.SOURCE;
      } else if (sourceAccount.hasLoggedIn && !targetAccount.hasLoggedIn) {
        defaultKeep = PersonMergeSide.SOURCE;
      } else if (targetAccount.hasLoggedIn && !sourceAccount.hasLoggedIn) {
        defaultKeep = PersonMergeSide.TARGET;
      } else if (sourceAccount.isActive && !targetAccount.isActive) {
        defaultKeep = PersonMergeSide.SOURCE;
      }

      return {
        requiresChoice: true,
        targetAccount,
        sourceAccount,
        defaultKeep,
      };
    }

    return {
      requiresChoice: false,
      targetAccount,
      sourceAccount,
      defaultKeep: targetAccount
        ? PersonMergeSide.TARGET
        : sourceAccount
          ? PersonMergeSide.SOURCE
          : null,
    };
  }

  private buildFamilySummary(person: PersonForMerge): PersonMergeFamilySummaryDto | null {
    if (!person.familyMembership) {
      return null;
    }

    const fm = person.familyMembership;
    return {
      id: fm.family.id,
      name: fm.family.name,
      role: this.toSharedFamilyRole(fm.role),
      members: fm.family.members
        .map((member) => ({
          personId: member.person.id,
          fullName: member.person.fullName,
          role: this.toSharedFamilyRole(member.role),
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR')),
    };
  }

  private buildFamilyConflict(
    target: PersonForMerge,
    source: PersonForMerge,
  ): PersonMergeFamilyConflictDto {
    const targetFamily = this.buildFamilySummary(target);
    const sourceFamily = this.buildFamilySummary(source);

    if (targetFamily && sourceFamily) {
      if (targetFamily.id === sourceFamily.id) {
        return {
          requiresChoice: false,
          sameFamily: true,
          targetFamily,
          sourceFamily,
          defaultKeep: PersonMergeSide.TARGET,
        };
      }

      const defaultKeep =
        sourceFamily.members.length > targetFamily.members.length
          ? PersonMergeSide.SOURCE
          : PersonMergeSide.TARGET;

      return {
        requiresChoice: true,
        sameFamily: false,
        targetFamily,
        sourceFamily,
        defaultKeep,
      };
    }

    return {
      requiresChoice: false,
      sameFamily: false,
      targetFamily,
      sourceFamily,
      defaultKeep: targetFamily
        ? PersonMergeSide.TARGET
        : sourceFamily
          ? PersonMergeSide.SOURCE
          : null,
    };
  }

  private buildFieldDiffs(
    target: PersonForMerge,
    source: PersonForMerge,
    accountConflict: PersonMergeAccountConflictDto,
  ): {
    fieldConflicts: PersonMergeFieldConflictDto[];
    autoFilledFields: PersonMergeAutoFillDto[];
  } {
    const fieldConflicts: PersonMergeFieldConflictDto[] = [];
    const autoFilledFields: PersonMergeAutoFillDto[] = [];

    const checkSimpleField = (
      field: PersonMergeConflictField,
      label: string,
      targetRaw: string | null,
      sourceRaw: string | null,
      targetDisplay: string | null,
      sourceDisplay: string | null,
      defaultChoice: PersonMergeNotesChoice = PersonMergeNotesChoice.TARGET,
      supportsCombine = false,
    ) => {
      const hasTarget = targetRaw !== null && targetRaw.trim().length > 0;
      const hasSource = sourceRaw !== null && sourceRaw.trim().length > 0;

      if (!hasTarget && hasSource && sourceDisplay) {
        autoFilledFields.push({ field, label, value: sourceDisplay });
      } else if (hasTarget && hasSource && targetRaw!.trim() !== sourceRaw!.trim()) {
        fieldConflicts.push({
          field,
          label,
          targetValue: targetDisplay ?? targetRaw!,
          sourceValue: sourceDisplay ?? sourceRaw!,
          defaultChoice,
          supportsCombine,
        });
      }
    };

    // 1. fullName (default: longer / more words)
    const targetWords = target.fullName.trim().split(/\s+/).length;
    const sourceWords = source.fullName.trim().split(/\s+/).length;
    const fullNameDefault =
      sourceWords > targetWords ||
      (sourceWords === targetWords && source.fullName.trim().length > target.fullName.trim().length)
        ? PersonMergeNotesChoice.SOURCE
        : PersonMergeNotesChoice.TARGET;
    checkSimpleField(
      PersonMergeConflictField.FULL_NAME,
      'Nome completo',
      target.fullName,
      source.fullName,
      target.fullName,
      source.fullName,
      fullNameDefault,
    );

    // 2. displayName
    checkSimpleField(
      PersonMergeConflictField.DISPLAY_NAME,
      'Apelido (nome nas escalas)',
      target.displayName,
      source.displayName,
      target.displayName,
      source.displayName,
    );

    // 3. gender
    const targetGender = this.toSharedGender(target.gender);
    const sourceGender = this.toSharedGender(source.gender);
    checkSimpleField(
      PersonMergeConflictField.GENDER,
      'Gênero',
      targetGender,
      sourceGender,
      targetGender ? GENDER_LABELS[targetGender] : null,
      sourceGender ? GENDER_LABELS[sourceGender] : null,
    );

    // 4. birthDate
    const targetBirth = this.formatUtcDateToIso(target.birthDate);
    const sourceBirth = this.formatUtcDateToIso(source.birthDate);
    checkSimpleField(
      PersonMergeConflictField.BIRTH_DATE,
      'Data de nascimento',
      targetBirth,
      sourceBirth,
      targetBirth ? this.formatIsoDatePtBr(targetBirth) : null,
      sourceBirth ? this.formatIsoDatePtBr(sourceBirth) : null,
    );

    // 5. membershipStatus (default: higher status MEMBER > ATTENDEE > VISITOR)
    const targetStatus = this.toSharedMembershipStatus(target.affiliation, target.membershipStatus);
    const sourceStatus = this.toSharedMembershipStatus(source.affiliation, source.membershipStatus);
    if (targetStatus !== sourceStatus) {
      const defaultStatusChoice =
        MEMBERSHIP_PRIORITY[sourceStatus] > MEMBERSHIP_PRIORITY[targetStatus]
          ? PersonMergeNotesChoice.SOURCE
          : PersonMergeNotesChoice.TARGET;
      fieldConflicts.push({
        field: PersonMergeConflictField.MEMBERSHIP_STATUS,
        label: 'Situação na igreja',
        targetValue: MEMBERSHIP_LABELS[targetStatus],
        sourceValue: MEMBERSHIP_LABELS[sourceStatus],
        defaultChoice: defaultStatusChoice,
        supportsCombine: false,
      });
    }

    // 6. maritalStatus
    const targetMarital = this.toSharedMaritalStatus(target.maritalStatus);
    const sourceMarital = this.toSharedMaritalStatus(source.maritalStatus);
    checkSimpleField(
      PersonMergeConflictField.MARITAL_STATUS,
      'Estado civil',
      targetMarital,
      sourceMarital,
      targetMarital ? MARITAL_LABELS[targetMarital] : null,
      sourceMarital ? MARITAL_LABELS[sourceMarital] : null,
    );

    // 7. baptism (grouped)
    const targetBaptismKey = this.baptismKey(target);
    const sourceBaptismKey = this.baptismKey(source);
    const targetBaptismLabel = this.formatBaptismLabel(target);
    const sourceBaptismLabel = this.formatBaptismLabel(source);
    const baptismDefault =
      source.isBaptized === true && target.isBaptized !== true
        ? PersonMergeNotesChoice.SOURCE
        : source.isBaptized === true &&
            target.isBaptized === true &&
            source.baptismDate !== null &&
            target.baptismDate === null
          ? PersonMergeNotesChoice.SOURCE
          : PersonMergeNotesChoice.TARGET;
    checkSimpleField(
      PersonMergeConflictField.BAPTISM,
      'Batismo',
      targetBaptismKey,
      sourceBaptismKey,
      targetBaptismLabel,
      sourceBaptismLabel,
      baptismDefault,
    );

    // 8. joinedChurchAt (default: earlier date)
    const targetJoined = this.formatUtcDateToIso(target.joinedChurchAt);
    const sourceJoined = this.formatUtcDateToIso(source.joinedChurchAt);
    const joinedDefault =
      targetJoined && sourceJoined && sourceJoined < targetJoined
        ? PersonMergeNotesChoice.SOURCE
        : PersonMergeNotesChoice.TARGET;
    checkSimpleField(
      PersonMergeConflictField.JOINED_CHURCH_AT,
      'Data de entrada',
      targetJoined,
      sourceJoined,
      targetJoined ? this.formatIsoDatePtBr(targetJoined) : null,
      sourceJoined ? this.formatIsoDatePtBr(sourceJoined) : null,
      joinedDefault,
    );

    // 9. address (grouped)
    const targetAddressKey = this.addressKey(target);
    const sourceAddressKey = this.addressKey(source);
    const targetAddressLabel = this.formatAddressLabel(target);
    const sourceAddressLabel = this.formatAddressLabel(source);
    const addressDefault =
      this.countAddressFields(source) > this.countAddressFields(target)
        ? PersonMergeNotesChoice.SOURCE
        : PersonMergeNotesChoice.TARGET;
    checkSimpleField(
      PersonMergeConflictField.ADDRESS,
      'Endereço',
      targetAddressKey,
      sourceAddressKey,
      targetAddressLabel,
      sourceAddressLabel,
      addressDefault,
    );

    // 10. emergencyContact (grouped)
    const targetEmergencyKey = this.emergencyKey(target);
    const sourceEmergencyKey = this.emergencyKey(source);
    const targetEmergencyLabel = this.formatEmergencyLabel(target);
    const sourceEmergencyLabel = this.formatEmergencyLabel(source);
    checkSimpleField(
      PersonMergeConflictField.EMERGENCY_CONTACT,
      'Contato de emergência',
      targetEmergencyKey,
      sourceEmergencyKey,
      targetEmergencyLabel,
      sourceEmergencyLabel,
    );

    // 11. email (default: email matching kept account if applicable)
    let emailDefault: PersonMergeNotesChoice = PersonMergeNotesChoice.TARGET;
    if (accountConflict.defaultKeep === PersonMergeSide.SOURCE && source.email) {
      emailDefault = PersonMergeNotesChoice.SOURCE;
    } else if (accountConflict.defaultKeep === PersonMergeSide.TARGET && target.email) {
      emailDefault = PersonMergeNotesChoice.TARGET;
    }
    checkSimpleField(
      PersonMergeConflictField.EMAIL,
      'E-mail',
      target.email,
      source.email,
      target.email,
      source.email,
      emailDefault,
    );

    // 12. phone
    checkSimpleField(
      PersonMergeConflictField.PHONE,
      'Telefone / WhatsApp',
      target.phone,
      source.phone,
      target.phone,
      source.phone,
    );

    // 13. notes (supports combine)
    checkSimpleField(
      PersonMergeConflictField.NOTES,
      'Observações internas',
      target.notes,
      source.notes,
      target.notes,
      source.notes,
      PersonMergeNotesChoice.COMBINE,
      true,
    );

    // 14. isActive (default: active = true)
    if (target.isActive !== source.isActive) {
      fieldConflicts.push({
        field: PersonMergeConflictField.IS_ACTIVE,
        label: 'Status do cadastro',
        targetValue: target.isActive ? 'Ativo' : 'Inativo',
        sourceValue: source.isActive ? 'Ativo' : 'Inativo',
        defaultChoice: source.isActive
          ? PersonMergeNotesChoice.SOURCE
          : PersonMergeNotesChoice.TARGET,
        supportsCombine: false,
      });
    }

    return { fieldConflicts, autoFilledFields };
  }

  private async buildTransferSummary(
    churchId: string,
    target: PersonForMerge,
    source: PersonForMerge,
  ): Promise<PersonMergeTransferSummaryDto> {
    const targetWtm = target.worshipTeamMembers[0] ?? null;
    const sourceWtm = source.worshipTeamMembers[0] ?? null;
    const targetKtm = target.kidsTeamMembers[0] ?? null;
    const sourceKtm = source.kidsTeamMembers[0] ?? null;
    const sourceChildProfile = source.kidsChildProfiles[0] ?? null;

    const [
      worshipAssignmentsFromSource,
      worshipSkillsFromSource,
      kidsRotationFromSource,
      kidsCheckinsFromSource,
      guardianLinksFromSource,
      relationshipsFromSource,
    ] = await Promise.all([
      sourceWtm
        ? this.prisma.worshipServiceAssignment.count({
            where: { churchId, teamMemberId: sourceWtm.id },
          })
        : Promise.resolve(0),
      sourceWtm
        ? this.prisma.worshipMemberSkill.count({
            where: { churchId, teamMemberId: sourceWtm.id },
          })
        : Promise.resolve(0),
      sourceKtm
        ? this.prisma.kidsRotationTeamMember.count({
            where: { churchId, kidsTeamMemberId: sourceKtm.id },
          })
        : Promise.resolve(0),
      this.prisma.kidsCheckin.count({
        where: {
          churchId,
          OR: [
            { childPersonId: source.id },
            { droppedOffByPersonId: source.id },
            { checkedOutByPersonId: source.id },
          ],
        },
      }),
      this.prisma.personGuardian.count({
        where: {
          churchId,
          OR: [{ dependentPersonId: source.id }, { guardianPersonId: source.id }],
        },
      }),
      this.prisma.personRelationship.count({
        where: {
          churchId,
          OR: [{ sourcePersonId: source.id }, { targetPersonId: source.id }],
        },
      }),
    ]);

    const resultingWorshipRole =
      targetWtm && sourceWtm
        ? WORSHIP_ROLE_PRIORITY[sourceWtm.role] > WORSHIP_ROLE_PRIORITY[targetWtm.role]
          ? sourceWtm.role
          : targetWtm.role
        : (targetWtm?.role ?? sourceWtm?.role ?? null);

    const resultingKidsRole =
      targetKtm && sourceKtm
        ? KIDS_ROLE_PRIORITY[sourceKtm.role] > KIDS_ROLE_PRIORITY[targetKtm.role]
          ? sourceKtm.role
          : targetKtm.role
        : (targetKtm?.role ?? sourceKtm?.role ?? null);

    return {
      resultingWorshipRole,
      worshipTransferredFromSource: !targetWtm && sourceWtm !== null,
      worshipMergedBoth: targetWtm !== null && sourceWtm !== null,
      worshipAssignmentsFromSource,
      worshipSkillsFromSource,
      resultingKidsRole,
      kidsTransferredFromSource: !targetKtm && sourceKtm !== null,
      kidsMergedBoth: targetKtm !== null && sourceKtm !== null,
      kidsRotationFromSource,
      kidsCheckinsFromSource,
      hasKidsChildProfileFromSource: sourceChildProfile !== null,
      guardianLinksFromSource,
      relationshipsFromSource,
    };
  }

  private resolveAccountDecision(
    actor: AuthenticatedContext,
    target: PersonForMerge,
    source: PersonForMerge,
    accountConflict: PersonMergeAccountConflictDto,
    accountChoice: PersonMergeSide | undefined,
  ): {
    finalUserId: string | null;
    discardedAccount: { user: User; membership: ChurchMembership } | null;
    discardedAccountAction: MergePeopleDiscardedAccountAction;
  } {
    if (!target.user && !source.user) {
      return {
        finalUserId: null,
        discardedAccount: null,
        discardedAccountAction: MergePeopleDiscardedAccountAction.NONE,
      };
    }

    if (target.user && !source.user) {
      return {
        finalUserId: target.user.id,
        discardedAccount: null,
        discardedAccountAction: MergePeopleDiscardedAccountAction.NONE,
      };
    }

    if (!target.user && source.user) {
      return {
        finalUserId: source.user.id,
        discardedAccount: null,
        discardedAccountAction: MergePeopleDiscardedAccountAction.NONE,
      };
    }

    // Both have linked accounts
    const chosen = accountChoice ?? accountConflict.defaultKeep;
    if (!chosen) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Escolha qual conta de acesso deve permanecer vinculada ao cadastro.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const keptSideSummary =
      chosen === PersonMergeSide.TARGET
        ? accountConflict.targetAccount!
        : accountConflict.sourceAccount!;
    const discardedSideSummary =
      chosen === PersonMergeSide.TARGET
        ? accountConflict.sourceAccount!
        : accountConflict.targetAccount!;

    const discardedPerson = chosen === PersonMergeSide.TARGET ? source : target;
    const discardedUser = discardedPerson.user!;
    const discardedMembership = discardedUser.memberships[0];

    if (!discardedSideSummary.canDiscard) {
      if (discardedUser.id === actor.userId) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          discardedSideSummary.discardBlockedReason ??
            'Você não pode descartar a sua própria conta de acesso.',
          HttpStatus.FORBIDDEN,
        );
      }

      throw new AppException(
        ErrorCode.CONFLICT,
        discardedSideSummary.discardBlockedReason ??
          'Não é possível descartar a conta selecionada.',
        HttpStatus.CONFLICT,
      );
    }

    if (!discardedMembership) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Vínculo de acesso da conta descartada não encontrado nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    const discardedAccountAction =
      discardedUser.authUserId === null
        ? MergePeopleDiscardedAccountAction.CANCELLED_PRE_REGISTRATION
        : MergePeopleDiscardedAccountAction.DEACTIVATED;

    return {
      finalUserId: keptSideSummary.userId,
      discardedAccount: {
        user: discardedUser,
        membership: discardedMembership,
      },
      discardedAccountAction,
    };
  }

  private resolveFamilyDecision(
    familyConflict: PersonMergeFamilyConflictDto,
    familyChoice: PersonMergeSide | undefined,
  ): PersonMergeSide | null {
    if (!familyConflict.targetFamily && !familyConflict.sourceFamily) {
      return null;
    }

    if (familyConflict.requiresChoice) {
      if (!familyChoice) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Os dois cadastros pertencem a famílias diferentes. Escolha qual núcleo familiar manter.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      return familyChoice;
    }

    return familyConflict.defaultKeep;
  }

  private buildMergedScalarData(
    target: PersonForMerge,
    source: PersonForMerge,
    accountConflict: PersonMergeAccountConflictDto,
    choices: MergePeopleInput['fieldChoices'],
  ): {
    fullName: string;
    displayName: string | null;
    gender: PrismaPersonGender | null;
    birthDate: Date | null;
    birthMonth: number | null;
    affiliation: PrismaPersonAffiliation;
    membershipStatus: PrismaPersonMembershipStatus;
    maritalStatus: PrismaPersonMaritalStatus | null;
    isBaptized: boolean | null;
    baptismDate: Date | null;
    joinedChurchAt: Date | null;
    addressZipCode: string | null;
    addressStreet: string | null;
    addressNumber: string | null;
    addressComplement: string | null;
    addressNeighborhood: string | null;
    addressCity: string | null;
    addressState: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    email: string | null;
    phone: string | null;
    notes: string | null;
    isActive: boolean;
  } {
    const { fieldConflicts } = this.buildFieldDiffs(target, source, accountConflict);
    const defaultsMap = new Map(fieldConflicts.map((c) => [c.field, c.defaultChoice]));

    const pickSide = (
      field: PersonMergeConflictField,
      override: PersonMergeSide | undefined,
    ): PersonMergeSide => {
      if (override) {
        return override;
      }
      const def = defaultsMap.get(field);
      return def === PersonMergeNotesChoice.SOURCE
        ? PersonMergeSide.SOURCE
        : PersonMergeSide.TARGET;
    };

    const pickNullable = <T>(
      field: PersonMergeConflictField,
      tVal: T | null,
      sVal: T | null,
      override: PersonMergeSide | undefined,
    ): T | null => {
      if (tVal === null && sVal !== null) return sVal;
      if (tVal !== null && sVal === null) return tVal;
      if (tVal === null && sVal === null) return null;
      return pickSide(field, override) === PersonMergeSide.SOURCE ? sVal : tVal;
    };

    const fullName =
      pickSide(PersonMergeConflictField.FULL_NAME, choices.fullName) === PersonMergeSide.SOURCE
        ? source.fullName
        : target.fullName;

    const displayName = pickNullable(
      PersonMergeConflictField.DISPLAY_NAME,
      target.displayName,
      source.displayName,
      choices.displayName,
    );

    const gender = pickNullable(
      PersonMergeConflictField.GENDER,
      target.gender,
      source.gender,
      choices.gender,
    );

    const birthDate = pickNullable(
      PersonMergeConflictField.BIRTH_DATE,
      target.birthDate,
      source.birthDate,
      choices.birthDate,
    );
    const birthDateIso = this.formatUtcDateToIso(birthDate);
    const birthMonth = extractBirthMonth(birthDateIso);

    const targetStatus = this.toSharedMembershipStatus(target.affiliation, target.membershipStatus);
    const sourceStatus = this.toSharedMembershipStatus(source.affiliation, source.membershipStatus);
    const chosenStatus =
      targetStatus === sourceStatus
        ? targetStatus
        : pickSide(PersonMergeConflictField.MEMBERSHIP_STATUS, choices.membershipStatus) ===
            PersonMergeSide.SOURCE
          ? sourceStatus
          : targetStatus;

    const membershipStatus = PrismaPersonMembershipStatus[chosenStatus];
    const affiliation =
      chosenStatus === PersonMembershipStatus.VISITOR
        ? PrismaPersonAffiliation.VISITOR
        : PrismaPersonAffiliation.CHURCH;

    const maritalStatus = pickNullable(
      PersonMergeConflictField.MARITAL_STATUS,
      target.maritalStatus,
      source.maritalStatus,
      choices.maritalStatus,
    );

    // Baptism block
    const targetHasBaptism = target.isBaptized !== null || target.baptismDate !== null;
    const sourceHasBaptism = source.isBaptized !== null || source.baptismDate !== null;
    const useSourceBaptism =
      (!targetHasBaptism && sourceHasBaptism) ||
      (targetHasBaptism &&
        sourceHasBaptism &&
        pickSide(PersonMergeConflictField.BAPTISM, choices.baptism) === PersonMergeSide.SOURCE);
    const isBaptized = useSourceBaptism ? source.isBaptized : target.isBaptized;
    const baptismDate =
      isBaptized === false ? null : useSourceBaptism ? source.baptismDate : target.baptismDate;

    const joinedChurchAt = pickNullable(
      PersonMergeConflictField.JOINED_CHURCH_AT,
      target.joinedChurchAt,
      source.joinedChurchAt,
      choices.joinedChurchAt,
    );

    // Address block
    const targetHasAddress = this.countAddressFields(target) > 0;
    const sourceHasAddress = this.countAddressFields(source) > 0;
    const useSourceAddress =
      (!targetHasAddress && sourceHasAddress) ||
      (targetHasAddress &&
        sourceHasAddress &&
        pickSide(PersonMergeConflictField.ADDRESS, choices.address) === PersonMergeSide.SOURCE);
    const addrSource = useSourceAddress ? source : target;

    // Emergency contact block
    const targetHasEmergency = this.emergencyKey(target) !== null;
    const sourceHasEmergency = this.emergencyKey(source) !== null;
    const useSourceEmergency =
      (!targetHasEmergency && sourceHasEmergency) ||
      (targetHasEmergency &&
        sourceHasEmergency &&
        pickSide(PersonMergeConflictField.EMERGENCY_CONTACT, choices.emergencyContact) ===
          PersonMergeSide.SOURCE);
    const emergencySource = useSourceEmergency ? source : target;

    const email = pickNullable(
      PersonMergeConflictField.EMAIL,
      target.email,
      source.email,
      choices.email,
    );

    const phone = pickNullable(
      PersonMergeConflictField.PHONE,
      target.phone,
      source.phone,
      choices.phone,
    );

    // Notes (supports COMBINE)
    const targetNotes = target.notes?.trim() ? target.notes.trim() : null;
    const sourceNotes = source.notes?.trim() ? source.notes.trim() : null;
    let notes: string | null = null;
    if (targetNotes && !sourceNotes) {
      notes = targetNotes;
    } else if (!targetNotes && sourceNotes) {
      notes = sourceNotes;
    } else if (targetNotes && sourceNotes) {
      if (targetNotes === sourceNotes) {
        notes = targetNotes;
      } else {
        const notesChoice =
          choices.notes ??
          defaultsMap.get(PersonMergeConflictField.NOTES) ??
          PersonMergeNotesChoice.COMBINE;
        if (notesChoice === PersonMergeNotesChoice.TARGET) {
          notes = targetNotes;
        } else if (notesChoice === PersonMergeNotesChoice.SOURCE) {
          notes = sourceNotes;
        } else {
          notes = this.combineText(targetNotes, sourceNotes, 1000);
        }
      }
    }

    const isActive =
      target.isActive === source.isActive
        ? target.isActive
        : pickSide(PersonMergeConflictField.IS_ACTIVE, choices.isActive) === PersonMergeSide.SOURCE
          ? source.isActive
          : target.isActive;

    return {
      fullName,
      displayName,
      gender,
      birthDate,
      birthMonth,
      affiliation,
      membershipStatus,
      maritalStatus,
      isBaptized,
      baptismDate,
      joinedChurchAt,
      addressZipCode: addrSource.addressZipCode,
      addressStreet: addrSource.addressStreet,
      addressNumber: addrSource.addressNumber,
      addressComplement: addrSource.addressComplement,
      addressNeighborhood: addrSource.addressNeighborhood,
      addressCity: addrSource.addressCity,
      addressState: addrSource.addressState,
      emergencyContactName: emergencySource.emergencyContactName,
      emergencyContactPhone: emergencySource.emergencyContactPhone,
      email,
      phone,
      notes,
      isActive,
    };
  }

  private async mergeFamilyMembershipTx(
    tx: TxClient,
    target: PersonForMerge,
    source: PersonForMerge,
    familyDecision: PersonMergeSide | null,
  ): Promise<void> {
    const targetFm = target.familyMembership;
    const sourceFm = source.familyMembership;

    if (!sourceFm) {
      return;
    }

    if (!targetFm) {
      await tx.familyMember.update({
        where: { id: sourceFm.id },
        data: { personId: target.id },
      });
      return;
    }

    // Both in same family
    if (targetFm.familyId === sourceFm.familyId) {
      await tx.familyMember.delete({ where: { id: sourceFm.id } });
      if (FAMILY_ROLE_PRIORITY[sourceFm.role] > FAMILY_ROLE_PRIORITY[targetFm.role]) {
        await tx.familyMember.update({
          where: { id: targetFm.id },
          data: { role: sourceFm.role },
        });
      }
      return;
    }

    // Different families
    if (familyDecision === PersonMergeSide.SOURCE) {
      await tx.familyMember.delete({ where: { id: targetFm.id } });
      await tx.familyMember.update({
        where: { id: sourceFm.id },
        data: { personId: target.id },
      });
    } else {
      await tx.familyMember.delete({ where: { id: sourceFm.id } });
    }
  }

  private async mergeGuardianLinksTx(
    tx: TxClient,
    churchId: string,
    targetId: string,
    sourceId: string,
  ): Promise<void> {
    // Delete any direct link between target and source (would become a self-link)
    await tx.personGuardian.deleteMany({
      where: {
        churchId,
        OR: [
          { dependentPersonId: sourceId, guardianPersonId: targetId },
          { dependentPersonId: targetId, guardianPersonId: sourceId },
        ],
      },
    });

    // 1. Links where source is dependent
    const asDependent = await tx.personGuardian.findMany({
      where: { churchId, dependentPersonId: sourceId },
    });
    for (const link of asDependent) {
      const existing = await tx.personGuardian.findUnique({
        where: {
          dependentPersonId_guardianPersonId: {
            dependentPersonId: targetId,
            guardianPersonId: link.guardianPersonId,
          },
        },
      });
      if (existing) {
        await tx.personGuardian.update({
          where: { id: existing.id },
          data: {
            isPrimary: existing.isPrimary || link.isPrimary,
            canPickup: existing.canPickup || link.canPickup,
            notes: this.combineText(existing.notes, link.notes, 240),
          },
        });
        await tx.personGuardian.delete({ where: { id: link.id } });
      } else {
        await tx.personGuardian.update({
          where: { id: link.id },
          data: { dependentPersonId: targetId },
        });
      }
    }

    // 2. Links where source is guardian
    const asGuardian = await tx.personGuardian.findMany({
      where: { churchId, guardianPersonId: sourceId },
    });
    for (const link of asGuardian) {
      const existing = await tx.personGuardian.findUnique({
        where: {
          dependentPersonId_guardianPersonId: {
            dependentPersonId: link.dependentPersonId,
            guardianPersonId: targetId,
          },
        },
      });
      if (existing) {
        await tx.personGuardian.update({
          where: { id: existing.id },
          data: {
            isPrimary: existing.isPrimary || link.isPrimary,
            canPickup: existing.canPickup || link.canPickup,
            notes: this.combineText(existing.notes, link.notes, 240),
          },
        });
        await tx.personGuardian.delete({ where: { id: link.id } });
      } else {
        await tx.personGuardian.update({
          where: { id: link.id },
          data: { guardianPersonId: targetId },
        });
      }
    }
  }

  private async mergeRelationshipsTx(
    tx: TxClient,
    churchId: string,
    targetId: string,
    sourceId: string,
  ): Promise<void> {
    // Delete any direct relationship between target and source (would become a self-link)
    await tx.personRelationship.deleteMany({
      where: {
        churchId,
        OR: [
          { sourcePersonId: sourceId, targetPersonId: targetId },
          { sourcePersonId: targetId, targetPersonId: sourceId },
        ],
      },
    });

    const sourceRels = await tx.personRelationship.findMany({
      where: {
        churchId,
        OR: [{ sourcePersonId: sourceId }, { targetPersonId: sourceId }],
      },
    });

    for (const rel of sourceRels) {
      const otherPersonId =
        rel.sourcePersonId === sourceId ? rel.targetPersonId : rel.sourcePersonId;

      const existing = await tx.personRelationship.findFirst({
        where: {
          churchId,
          OR: [
            { sourcePersonId: targetId, targetPersonId: otherPersonId },
            { sourcePersonId: otherPersonId, targetPersonId: targetId },
          ],
        },
      });

      if (existing) {
        await tx.personRelationship.delete({ where: { id: rel.id } });
        continue;
      }

      let nextSourceId = rel.sourcePersonId === sourceId ? targetId : rel.sourcePersonId;
      let nextTargetId = rel.targetPersonId === sourceId ? targetId : rel.targetPersonId;

      if (SYMMETRIC_RELATIONSHIP_TYPES.has(rel.type) && nextSourceId > nextTargetId) {
        [nextSourceId, nextTargetId] = [nextTargetId, nextSourceId];
      }

      await tx.personRelationship.update({
        where: { id: rel.id },
        data: {
          sourcePersonId: nextSourceId,
          targetPersonId: nextTargetId,
        },
      });
    }
  }

  private async mergeFamilyInvitationsTx(
    tx: TxClient,
    churchId: string,
    targetId: string,
    sourceId: string,
  ): Promise<void> {
    // Delete invitations between source and target (would become self-invitations)
    await tx.familyInvitation.deleteMany({
      where: {
        churchId,
        OR: [
          { inviterPersonId: sourceId, inviteePersonId: targetId },
          { inviterPersonId: targetId, inviteePersonId: sourceId },
        ],
      },
    });

    await Promise.all([
      tx.familyInvitation.updateMany({
        where: { churchId, inviterPersonId: sourceId },
        data: { inviterPersonId: targetId },
      }),
      tx.familyInvitation.updateMany({
        where: { churchId, inviteePersonId: sourceId },
        data: { inviteePersonId: targetId },
      }),
      tx.familyInvitation.updateMany({
        where: { churchId, acceptedByPersonId: sourceId },
        data: { acceptedByPersonId: targetId },
      }),
      tx.familyInvitation.updateMany({
        where: { churchId, dependentPersonId: sourceId },
        data: { dependentPersonId: targetId },
      }),
    ]);
  }

  private async mergeDependentLinkRequestsTx(
    tx: TxClient,
    churchId: string,
    targetId: string,
    sourceId: string,
  ): Promise<void> {
    await tx.dependentLinkRequest.deleteMany({
      where: {
        churchId,
        OR: [
          { dependentPersonId: sourceId, requesterPersonId: targetId },
          { dependentPersonId: targetId, requesterPersonId: sourceId },
        ],
      },
    });

    await Promise.all([
      tx.dependentLinkRequest.updateMany({
        where: { churchId, dependentPersonId: sourceId },
        data: { dependentPersonId: targetId },
      }),
      tx.dependentLinkRequest.updateMany({
        where: { churchId, requesterPersonId: sourceId },
        data: { requesterPersonId: targetId },
      }),
      tx.dependentLinkRequest.updateMany({
        where: { churchId, resolvedByPersonId: sourceId },
        data: { resolvedByPersonId: targetId },
      }),
    ]);
  }

  private async mergeWorshipTeamTx(
    tx: TxClient,
    churchId: string,
    target: PersonForMerge,
    source: PersonForMerge,
  ): Promise<void> {
    const targetWtm = target.worshipTeamMembers[0] ?? null;
    const sourceWtm = source.worshipTeamMembers[0] ?? null;

    if (!sourceWtm) {
      return;
    }

    if (!targetWtm) {
      await tx.worshipTeamMember.update({
        where: { id: sourceWtm.id },
        data: { personId: target.id },
      });
      return;
    }

    // Both are worship team members: unify into targetWtm
    const mergedRole =
      WORSHIP_ROLE_PRIORITY[sourceWtm.role] > WORSHIP_ROLE_PRIORITY[targetWtm.role]
        ? sourceWtm.role
        : targetWtm.role;

    await tx.worshipTeamMember.update({
      where: { id: targetWtm.id },
      data: {
        role: mergedRole,
        isActive: targetWtm.isActive || sourceWtm.isActive,
        notes: this.combineText(targetWtm.notes, sourceWtm.notes, 2000),
      },
    });

    // Skills
    const sourceSkills = await tx.worshipMemberSkill.findMany({
      where: { churchId, teamMemberId: sourceWtm.id },
    });
    for (const skill of sourceSkills) {
      const existing = await tx.worshipMemberSkill.findUnique({
        where: {
          teamMemberId_functionId: {
            teamMemberId: targetWtm.id,
            functionId: skill.functionId,
          },
        },
      });
      if (existing) {
        if (
          existing.priority !== PrismaWorshipSkillPriority.PRIMARY &&
          skill.priority === PrismaWorshipSkillPriority.PRIMARY
        ) {
          await tx.worshipMemberSkill.update({
            where: { id: existing.id },
            data: { priority: PrismaWorshipSkillPriority.PRIMARY },
          });
        }
        await tx.worshipMemberSkill.delete({ where: { id: skill.id } });
      } else {
        await tx.worshipMemberSkill.update({
          where: { id: skill.id },
          data: { teamMemberId: targetWtm.id },
        });
      }
    }

    // Allowed combinations
    const sourceCombos = await tx.worshipMemberAllowedCombination.findMany({
      where: { churchId, teamMemberId: sourceWtm.id },
    });
    for (const combo of sourceCombos) {
      const existing = await tx.worshipMemberAllowedCombination.findUnique({
        where: {
          teamMemberId_functionAId_functionBId: {
            teamMemberId: targetWtm.id,
            functionAId: combo.functionAId,
            functionBId: combo.functionBId,
          },
        },
      });
      if (existing) {
        await tx.worshipMemberAllowedCombination.delete({ where: { id: combo.id } });
      } else {
        await tx.worshipMemberAllowedCombination.update({
          where: { id: combo.id },
          data: { teamMemberId: targetWtm.id },
        });
      }
    }

    // Schedule constraints (remove self-pairs between targetWtm & sourceWtm)
    await tx.worshipScheduleConstraint.deleteMany({
      where: {
        churchId,
        type: PrismaWorshipConstraintType.PAIR_WITH_MEMBER,
        OR: [
          { teamMemberId: sourceWtm.id, targetTeamMemberId: targetWtm.id },
          { teamMemberId: targetWtm.id, targetTeamMemberId: sourceWtm.id },
        ],
      },
    });
    await tx.worshipScheduleConstraint.updateMany({
      where: { churchId, teamMemberId: sourceWtm.id },
      data: { teamMemberId: targetWtm.id },
    });
    await tx.worshipScheduleConstraint.updateMany({
      where: { churchId, targetTeamMemberId: sourceWtm.id },
      data: { targetTeamMemberId: targetWtm.id },
    });

    // Service assignments
    const sourceAssignments = await tx.worshipServiceAssignment.findMany({
      where: { churchId, teamMemberId: sourceWtm.id },
    });
    for (const assignment of sourceAssignments) {
      const existing = await tx.worshipServiceAssignment.findUnique({
        where: {
          serviceId_functionId_teamMemberId: {
            serviceId: assignment.serviceId,
            functionId: assignment.functionId,
            teamMemberId: targetWtm.id,
          },
        },
      });
      if (existing) {
        await tx.worshipServiceAssignment.delete({ where: { id: assignment.id } });
      } else {
        await tx.worshipServiceAssignment.update({
          where: { id: assignment.id },
          data: { teamMemberId: targetWtm.id },
        });
      }
    }

    // Song minister keys
    const sourceKeys = await tx.worshipSongMinisterKey.findMany({
      where: { churchId, ministerTeamMemberId: sourceWtm.id },
    });
    for (const key of sourceKeys) {
      const existing = await tx.worshipSongMinisterKey.findUnique({
        where: {
          songId_ministerTeamMemberId: {
            songId: key.songId,
            ministerTeamMemberId: targetWtm.id,
          },
        },
      });
      if (existing) {
        if (key.lastUsedServiceDate > existing.lastUsedServiceDate) {
          await tx.worshipSongMinisterKey.update({
            where: { id: existing.id },
            data: {
              preferredKey: key.preferredKey,
              lastUsedServiceDate: key.lastUsedServiceDate,
            },
          });
        }
        await tx.worshipSongMinisterKey.delete({ where: { id: key.id } });
      } else {
        await tx.worshipSongMinisterKey.update({
          where: { id: key.id },
          data: { ministerTeamMemberId: targetWtm.id },
        });
      }
    }

    // Repertoire items
    await tx.worshipServiceRepertoireItem.updateMany({
      where: { churchId, ministerTeamMemberId: sourceWtm.id },
      data: { ministerTeamMemberId: targetWtm.id },
    });

    await tx.worshipTeamMember.delete({ where: { id: sourceWtm.id } });
  }

  private async mergeKidsTeamTx(
    tx: TxClient,
    churchId: string,
    target: PersonForMerge,
    source: PersonForMerge,
  ): Promise<void> {
    const targetKtm = target.kidsTeamMembers[0] ?? null;
    const sourceKtm = source.kidsTeamMembers[0] ?? null;

    if (!sourceKtm) {
      return;
    }

    if (!targetKtm) {
      await tx.kidsTeamMember.update({
        where: { id: sourceKtm.id },
        data: { personId: target.id },
      });
      return;
    }

    const mergedRole =
      KIDS_ROLE_PRIORITY[sourceKtm.role] > KIDS_ROLE_PRIORITY[targetKtm.role]
        ? sourceKtm.role
        : targetKtm.role;

    await tx.kidsTeamMember.update({
      where: { id: targetKtm.id },
      data: {
        role: mergedRole,
        isActive: targetKtm.isActive || sourceKtm.isActive,
        notes: this.combineText(targetKtm.notes, sourceKtm.notes, 2000),
      },
    });

    const sourceRotations = await tx.kidsRotationTeamMember.findMany({
      where: { churchId, kidsTeamMemberId: sourceKtm.id },
    });
    for (const rotation of sourceRotations) {
      const existing = await tx.kidsRotationTeamMember.findUnique({
        where: {
          teamId_roomId_kidsTeamMemberId: {
            teamId: rotation.teamId,
            roomId: rotation.roomId,
            kidsTeamMemberId: targetKtm.id,
          },
        },
      });
      if (existing) {
        await tx.kidsRotationTeamMember.delete({ where: { id: rotation.id } });
      } else {
        await tx.kidsRotationTeamMember.update({
          where: { id: rotation.id },
          data: { kidsTeamMemberId: targetKtm.id },
        });
      }
    }

    await tx.kidsTeamMember.delete({ where: { id: sourceKtm.id } });
  }

  private async mergeKidsChildProfileTx(
    tx: TxClient,
    target: PersonForMerge,
    source: PersonForMerge,
  ): Promise<void> {
    const targetProfile = target.kidsChildProfiles[0] ?? null;
    const sourceProfile = source.kidsChildProfiles[0] ?? null;

    if (!sourceProfile) {
      return;
    }

    if (!targetProfile) {
      await tx.kidsChildProfile.update({
        where: { id: sourceProfile.id },
        data: { childPersonId: target.id },
      });
      return;
    }

    await tx.kidsChildProfile.update({
      where: { id: targetProfile.id },
      data: {
        allergies: this.combineText(targetProfile.allergies, sourceProfile.allergies, 400),
        medicalNotes: this.combineText(targetProfile.medicalNotes, sourceProfile.medicalNotes, 400),
        specialNeeds: this.combineText(targetProfile.specialNeeds, sourceProfile.specialNeeds, 400),
        defaultRoomId: targetProfile.defaultRoomId ?? sourceProfile.defaultRoomId,
        internalNotes: this.combineText(
          targetProfile.internalNotes,
          sourceProfile.internalNotes,
          2000,
        ),
      },
    });

    await tx.kidsChildProfile.delete({ where: { id: sourceProfile.id } });
  }

  private async mergeKidsCheckinsTx(
    tx: TxClient,
    churchId: string,
    targetId: string,
    sourceId: string,
  ): Promise<void> {
    await Promise.all([
      tx.kidsCheckin.updateMany({
        where: { churchId, childPersonId: sourceId },
        data: { childPersonId: targetId },
      }),
      tx.kidsCheckin.updateMany({
        where: { churchId, droppedOffByPersonId: sourceId },
        data: { droppedOffByPersonId: targetId },
      }),
      tx.kidsCheckin.updateMany({
        where: { churchId, checkedOutByPersonId: sourceId },
        data: { checkedOutByPersonId: targetId },
      }),
    ]);
  }

  private combineText(a: string | null, b: string | null, maxLen: number): string | null {
    const cleanA = a?.trim() ?? '';
    const cleanB = b?.trim() ?? '';
    if (!cleanA && !cleanB) return null;
    if (!cleanA) return cleanB.slice(0, maxLen);
    if (!cleanB) return cleanA.slice(0, maxLen);
    if (cleanA === cleanB) return cleanA.slice(0, maxLen);
    return `${cleanA}\n\n${cleanB}`.slice(0, maxLen);
  }

  private baptismKey(person: Person): string | null {
    if (person.isBaptized === null && person.baptismDate === null) {
      return null;
    }
    return `${String(person.isBaptized)}|${this.formatUtcDateToIso(person.baptismDate) ?? ''}`;
  }

  private formatBaptismLabel(person: Person): string | null {
    if (person.isBaptized === null && person.baptismDate === null) {
      return null;
    }
    if (person.isBaptized === false) {
      return 'Não batizado(a)';
    }
    const dateIso = this.formatUtcDateToIso(person.baptismDate);
    return dateIso ? `Batizado(a) em ${this.formatIsoDatePtBr(dateIso)}` : 'Batizado(a)';
  }

  private countAddressFields(person: Person): number {
    return [
      person.addressZipCode,
      person.addressStreet,
      person.addressNumber,
      person.addressComplement,
      person.addressNeighborhood,
      person.addressCity,
      person.addressState?.trim() || null,
    ].filter((value) => Boolean(value && value.trim().length > 0)).length;
  }

  private addressKey(person: Person): string | null {
    if (this.countAddressFields(person) === 0) {
      return null;
    }
    return [
      person.addressZipCode?.trim() ?? '',
      person.addressStreet?.trim() ?? '',
      person.addressNumber?.trim() ?? '',
      person.addressComplement?.trim() ?? '',
      person.addressNeighborhood?.trim() ?? '',
      person.addressCity?.trim() ?? '',
      person.addressState?.trim() ?? '',
    ].join('|');
  }

  private formatAddressLabel(person: Person): string | null {
    const streetLine = [
      person.addressStreet?.trim() || null,
      person.addressNumber?.trim() ? `nº ${person.addressNumber.trim()}` : null,
      person.addressComplement?.trim() || null,
    ]
      .filter((part): part is string => Boolean(part))
      .join(', ');
    const cityState = [person.addressCity?.trim() || null, person.addressState?.trim() || null]
      .filter(Boolean)
      .join('/');
    const zip = person.addressZipCode?.trim() ? `CEP ${person.addressZipCode.trim()}` : null;
    const parts = [streetLine, person.addressNeighborhood?.trim() || null, cityState, zip].filter(
      (part): part is string => Boolean(part && part.length > 0),
    );
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  private emergencyKey(person: Person): string | null {
    const name = person.emergencyContactName?.trim() ?? '';
    const phone = person.emergencyContactPhone?.trim() ?? '';
    if (!name && !phone) {
      return null;
    }
    return `${name}|${phone}`;
  }

  private formatEmergencyLabel(person: Person): string | null {
    const parts = [
      person.emergencyContactName?.trim() || null,
      person.emergencyContactPhone?.trim() || null,
    ].filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  private resolveActorSnapshot(actor: AuthenticatedContext): { name: string; email: string } {
    const fallbackName = actor.email.split('@')[0]?.trim() || 'Administrador';
    return {
      name: (actor.userProfile?.name?.trim() || fallbackName).slice(0, 120),
      email: actor.email,
    };
  }

  private formatUtcDateToIso(date: Date | null): string | null {
    if (!date) {
      return null;
    }
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private formatIsoDatePtBr(isoDate: string): string {
    const [year, month, day] = isoDate.split('-');
    if (!year || !month || !day) {
      return isoDate;
    }
    return `${day}/${month}/${year}`;
  }

  private toSharedChurchRole(role: PrismaChurchRole): ChurchRole {
    return role === PrismaChurchRole.ADMIN ? ChurchRole.ADMIN : ChurchRole.MEMBER;
  }

  private toSharedFamilyRole(role: PrismaFamilyMemberRole): FamilyMemberRole {
    switch (role) {
      case PrismaFamilyMemberRole.SPOUSE:
        return FamilyMemberRole.SPOUSE;
      case PrismaFamilyMemberRole.RESPONSIBLE:
        return FamilyMemberRole.RESPONSIBLE;
      case PrismaFamilyMemberRole.CHILD:
        return FamilyMemberRole.CHILD;
      case PrismaFamilyMemberRole.OTHER:
        return FamilyMemberRole.OTHER;
    }
  }

  private toSharedGender(gender: PrismaPersonGender | null): PersonGender | null {
    if (gender === PrismaPersonGender.MALE) return PersonGender.MALE;
    if (gender === PrismaPersonGender.FEMALE) return PersonGender.FEMALE;
    return null;
  }

  private toSharedAffiliation(affiliation: PrismaPersonAffiliation): PersonAffiliation {
    return affiliation === PrismaPersonAffiliation.VISITOR
      ? PersonAffiliation.VISITOR
      : PersonAffiliation.CHURCH;
  }

  private toSharedMembershipStatus(
    affiliation: PrismaPersonAffiliation,
    membershipStatus: PrismaPersonMembershipStatus | null | undefined,
  ): PersonMembershipStatus {
    if (membershipStatus === PrismaPersonMembershipStatus.MEMBER) {
      return PersonMembershipStatus.MEMBER;
    }
    if (membershipStatus === PrismaPersonMembershipStatus.VISITOR) {
      return PersonMembershipStatus.VISITOR;
    }
    if (membershipStatus === PrismaPersonMembershipStatus.ATTENDEE) {
      return PersonMembershipStatus.ATTENDEE;
    }
    return affiliation === PrismaPersonAffiliation.VISITOR
      ? PersonMembershipStatus.VISITOR
      : PersonMembershipStatus.ATTENDEE;
  }

  private toSharedMaritalStatus(
    status: PrismaPersonMaritalStatus | null | undefined,
  ): PersonMaritalStatus | null {
    switch (status) {
      case PrismaPersonMaritalStatus.SINGLE:
        return PersonMaritalStatus.SINGLE;
      case PrismaPersonMaritalStatus.MARRIED:
        return PersonMaritalStatus.MARRIED;
      case PrismaPersonMaritalStatus.WIDOWED:
        return PersonMaritalStatus.WIDOWED;
      case PrismaPersonMaritalStatus.DIVORCED:
        return PersonMaritalStatus.DIVORCED;
      default:
        return null;
    }
  }

  private toPersonFamilySummary(
    familyMembership: (FamilyMember & { family: Family }) | null | undefined,
  ): PersonFamilySummaryDto | null {
    if (!familyMembership) {
      return null;
    }
    return {
      id: familyMembership.family.id,
      name: familyMembership.family.name,
      role: this.toSharedFamilyRole(familyMembership.role),
    };
  }

  private toPersonDto(
    person: Person & {
      user: User | null;
      familyMembership?: (FamilyMember & { family: Family }) | null;
    },
  ): PersonDto {
    return {
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      affiliation: this.toSharedAffiliation(person.affiliation),
      membershipStatus: this.toSharedMembershipStatus(person.affiliation, person.membershipStatus),
      maritalStatus: this.toSharedMaritalStatus(person.maritalStatus),
      isBaptized: person.isBaptized ?? null,
      baptismDate: this.formatUtcDateToIso(person.baptismDate),
      joinedChurchAt: this.formatUtcDateToIso(person.joinedChurchAt),
      addressZipCode: person.addressZipCode ?? null,
      addressStreet: person.addressStreet ?? null,
      addressNumber: person.addressNumber ?? null,
      addressComplement: person.addressComplement ?? null,
      addressNeighborhood: person.addressNeighborhood ?? null,
      addressCity: person.addressCity ?? null,
      addressState: (person.addressState?.trim() || null) as PersonDto['addressState'],
      emergencyContactName: person.emergencyContactName ?? null,
      emergencyContactPhone: person.emergencyContactPhone ?? null,
      email: person.email,
      phone: person.phone,
      notes: person.notes,
      isActive: person.isActive,
      linkedUser: person.user
        ? {
            id: person.user.id,
            email: person.user.email,
            name: person.user.name,
            avatarUrl: person.user.avatarUrl,
            isActive: person.user.isActive,
          }
        : null,
      family: this.toPersonFamilySummary(person.familyMembership),
      createdAt: person.createdAt.toISOString(),
      updatedAt: person.updatedAt.toISOString(),
    };
  }
}
