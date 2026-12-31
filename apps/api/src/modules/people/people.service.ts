import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  FamilyMemberRole,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
  extractBirthMonth,
  isBirthDateNotInFuture,
  isLikelySamePersonName,
  normalizeEmail,
  normalizeRelationshipPair,
  resolveRelationshipPerspective,
  type AcceptFamilyInvitationResponseDto,
  type AddFamilyMemberInput,
  type ApproveDependentLinkRequestResponseDto,
  type ApproveMyDependentLinkRequestInput,
  type CreateDependentLinkRequestResponseDto,
  type CreateFamilyInput,
  type CreateFamilyInvitationInput,
  type CreateMyDependentInput,
  type CreateMyDependentLinkRequestInput,
  type CreateMyFamilyInput,
  type CreateMyPersonProfileInput,
  type CreatePersonGuardianInput,
  type CreatePersonInput,
  type CreatePersonRelationshipInput,
  type FamilyDto,
  type FamilyInvitationCodePreviewDto,
  type FamilyInvitationDto,
  type FamilyInviteCandidatesQuery,
  type FamilyMemberDto,
  type GuardianLinkPersonSummaryDto,
  type LinkableUserDto,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListFamiliesQuery,
  type ListPeopleQuery,
  type MyDependentDto,
  type MyDependentGuardianDto,
  type MyDependentsResponseDto,
  type MyFamilyHubResponseDto,
  type MyFamilySummaryDto,
  type MyFamilyWithRoleDto,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedResponse,
  type PendingDependentLinkRequestsResponseDto,
  type PeopleOverviewCountsDto,
  type PersonDto,
  type PersonFamilyDetailResponseDto,
  type PersonFamilySummaryDto,
  type PersonGuardianDto,
  type PersonGuardianSummary,
  type PersonGuardiansResponseDto,
  type PersonRelationshipDto,
  type PersonRelationshipsResponseDto,
  type PersonSummary,
  type RelationshipCandidatesQuery,
  type RelationshipCandidatesResponseDto,
  type UpdateFamilyInput,
  type UpdateFamilyMemberInput,
  type UpdateMyDependentInput,
  type UpdateMyFamilyInput,
  type UpdateMyPersonProfileInput,
  type UpdatePersonBasicInput,
  type UpdatePersonGuardianInput,
  type UpdatePersonInput,
} from '@comuniva/shared';
import {
  FamilyMemberRole as PrismaFamilyMemberRole,
  GuardianRelationship as PrismaGuardianRelationship,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  PersonMaritalStatus as PrismaPersonMaritalStatus,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
  PersonRelationshipType as PrismaPersonRelationshipType,
  Prisma,
  type ChurchRole as PrismaChurchRole,
  type Family,
  type FamilyMember,
  type Person,
  type PersonGuardian,
  type PersonRelationship,
  type User,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleFamilySelfService } from './people-family-self.service';

type PersonWithRelations = Person & {
  user: User | null;
  familyMembership?: (FamilyMember & { family: Family }) | null;
};
type PersonWithFamilyMembership = Person & {
  familyMembership?:
    | (FamilyMember & {
        family: Family & { members?: Array<FamilyMember & { person: Person }> };
      })
    | null;
};
type FamilyMemberWithPerson = FamilyMember & { person: Person };
type FamilyWithMembers = Family & { members: FamilyMemberWithPerson[] };
type GuardianLinkWithPeople = PersonGuardian & {
  dependentPerson: Person;
  guardianPerson: Person;
};
type GuardianLinkWithGuardian = PersonGuardian & {
  guardianPerson: Person;
};

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const MAX_SPOUSES_PER_FAMILY = 2;

const FAMILY_ROLE_ORDER: Record<FamilyMemberRole, number> = {
  [FamilyMemberRole.SPOUSE]: 0,
  [FamilyMemberRole.RESPONSIBLE]: 1,
  [FamilyMemberRole.CHILD]: 2,
  [FamilyMemberRole.OTHER]: 3,
};

@Injectable()
export class PeopleService {
  private readonly familySelfService: PeopleFamilySelfService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() familySelfService?: PeopleFamilySelfService,
  ) {
    this.familySelfService = familySelfService ?? new PeopleFamilySelfService(this.prisma);
  }

  async list(churchId: string, query: ListPeopleQuery): Promise<PaginatedResponse<PersonDto>> {
    return this.listPeopleWithScope(churchId, query);
  }

  async getById(churchId: string, id: string): Promise<PersonDto> {
    const person = await this.prisma.person.findFirst({
      where: { id, churchId },
      include: {
        user: true,
        familyMembership: { include: { family: true } },
      },
    });

    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    return this.toPersonDto(person);
  }

  async create(churchId: string, input: CreatePersonInput): Promise<PersonDto> {
    const created = await this.createPersonRecord(churchId, input);
    return this.toPersonDto(created);
  }

  async update(churchId: string, id: string, input: UpdatePersonInput): Promise<PersonDto> {
    const existing = await this.prisma.person.findFirst({
      where: { id, churchId },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    await this.assertMembershipDatesNotInFuture(churchId, {
      birthDate: input.birthDate,
      baptismDate: input.baptismDate,
      joinedChurchAt: input.joinedChurchAt,
    });

    const existingMembershipStatus =
      existing.membershipStatus ??
      (existing.affiliation === PrismaPersonAffiliation.VISITOR
        ? PrismaPersonMembershipStatus.VISITOR
        : PrismaPersonMembershipStatus.ATTENDEE);

    const { affiliation: nextAffiliation, membershipStatus: nextMembershipStatus } =
      this.resolveAffiliationAndMembershipStatus(
        existing.affiliation,
        existingMembershipStatus,
        input.affiliation,
        input.membershipStatus,
      );

    const { isBaptized: nextIsBaptized, baptismDate: nextBaptismDate } = this.resolveBaptismFields(
      existing.isBaptized ?? null,
      this.formatUtcDateToIso(existing.baptismDate),
      input.isBaptized,
      input.baptismDate,
    );

    let nextUserId: string | null | undefined;
    if (input.userId === null) {
      nextUserId = null;
    } else if (input.userId !== undefined) {
      await this.validateManualUserLink(churchId, input.userId, existing.id);
      nextUserId = input.userId;
    } else if (
      existing.userId === null &&
      input.email !== undefined &&
      input.email !== null &&
      input.email !== existing.email
    ) {
      nextUserId = await this.resolveAutoLinkUserId(churchId, input.email);
    }

    const shouldUpdateAffiliation =
      input.affiliation !== undefined || input.membershipStatus !== undefined;
    const shouldUpdateBaptism = input.isBaptized !== undefined || input.baptismDate !== undefined;

    try {
      const updated = await this.prisma.person.update({
        where: { id: existing.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.gender !== undefined
            ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
            : {}),
          ...(input.birthDate !== undefined
            ? {
                birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
                birthMonth: extractBirthMonth(input.birthDate),
              }
            : {}),
          ...(shouldUpdateAffiliation
            ? {
                affiliation: nextAffiliation,
                membershipStatus: nextMembershipStatus,
              }
            : {}),
          ...(input.maritalStatus !== undefined
            ? {
                maritalStatus: input.maritalStatus
                  ? PrismaPersonMaritalStatus[input.maritalStatus]
                  : null,
              }
            : {}),
          ...(shouldUpdateBaptism
            ? {
                isBaptized: nextIsBaptized,
                baptismDate: nextBaptismDate ? this.parseDateOnlyToUtc(nextBaptismDate) : null,
              }
            : {}),
          ...(input.joinedChurchAt !== undefined
            ? {
                joinedChurchAt: input.joinedChurchAt
                  ? this.parseDateOnlyToUtc(input.joinedChurchAt)
                  : null,
              }
            : {}),
          ...(input.addressZipCode !== undefined ? { addressZipCode: input.addressZipCode } : {}),
          ...(input.addressStreet !== undefined ? { addressStreet: input.addressStreet } : {}),
          ...(input.addressNumber !== undefined ? { addressNumber: input.addressNumber } : {}),
          ...(input.addressComplement !== undefined
            ? { addressComplement: input.addressComplement }
            : {}),
          ...(input.addressNeighborhood !== undefined
            ? { addressNeighborhood: input.addressNeighborhood }
            : {}),
          ...(input.addressCity !== undefined ? { addressCity: input.addressCity } : {}),
          ...(input.addressState !== undefined ? { addressState: input.addressState } : {}),
          ...(input.emergencyContactName !== undefined
            ? { emergencyContactName: input.emergencyContactName }
            : {}),
          ...(input.emergencyContactPhone !== undefined
            ? { emergencyContactPhone: input.emergencyContactPhone }
            : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(nextUserId !== undefined ? { userId: nextUserId } : {}),
        },
        include: {
          user: true,
          familyMembership: { include: { family: true } },
        },
      });

      const syncedUserName = await this.syncLinkedUserName(
        updated.userId,
        updated.fullName,
        updated.isActive,
        updated.user?.name,
      );
      if (syncedUserName && updated.user) {
        updated.user = { ...updated.user, name: syncedUserName };
      }

      return this.toPersonDto(updated);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async listLinkableUsers(
    churchId: string,
    query: LinkableUsersQuery,
  ): Promise<LinkableUsersResponseDto> {
    const search = query.search;

    const [memberships, linkedPeople] = await Promise.all([
      this.prisma.churchMembership.findMany({
        where: {
          churchId,
          user: {
            isActive: true,
            ...(search !== undefined
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
        },
        include: { user: true },
        orderBy: { user: { name: 'asc' } },
      }),
      this.prisma.person.findMany({
        where: {
          churchId,
          userId: { not: null },
        },
        select: { userId: true },
      }),
    ]);

    const linkedUserIds = new Set(
      linkedPeople.map((person) => person.userId).filter((uid): uid is string => uid !== null),
    );

    const data: LinkableUserDto[] = memberships
      .filter(
        (membership) =>
          !linkedUserIds.has(membership.userId) || membership.userId === query.includeUserId,
      )
      .map((membership) => ({
        id: membership.user.id,
        email: membership.user.email,
        name: membership.user.name,
        avatarUrl: membership.user.avatarUrl,
        role: this.toSharedRole(membership.role),
      }));

    return { data };
  }

  async getMyProfile(actor: AuthenticatedContext): Promise<MyPersonResponseDto> {
    const person = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!person) {
      return { person: null };
    }

    const family = await this.loadMyFamilySummary(actor.churchId, person.id);
    return {
      person: this.toMyPersonProfileDto(person, family),
    };
  }

  async createMyProfile(
    actor: AuthenticatedContext,
    input: CreateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    await this.assertMembershipDatesNotInFuture(actor.churchId, {
      birthDate: input.birthDate,
      baptismDate: input.baptismDate,
    });

    const existingByUser = await this.prisma.person.findUnique({
      where: {
        churchId_userId: {
          churchId: actor.churchId,
          userId: actor.userId,
        },
      },
    });

    if (existingByUser) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Você já possui um cadastro vinculado nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    const normalizedEmail = normalizeEmail(actor.email);
    const existingByEmail = await this.prisma.person.findUnique({
      where: {
        churchId_email: {
          churchId: actor.churchId,
          email: normalizedEmail,
        },
      },
    });

    if (existingByEmail) {
      if (!existingByEmail.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe um cadastro inativo com este e-mail. Procure a liderança para reativá-lo.',
          HttpStatus.CONFLICT,
        );
      }

      if (existingByEmail.userId !== null) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Este e-mail já está vinculado a outra conta nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }

      const claimed = await this.claimUnlinkedPersonAndUpdate(
        existingByEmail.id,
        actor.churchId,
        actor.userId,
        existingByEmail,
        input,
      );

      if (!claimed) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Não foi possível concluir seu cadastro. Tente novamente.',
          HttpStatus.CONFLICT,
        );
      }

      await this.syncLinkedUserName(actor.userId, claimed.fullName, claimed.isActive);

      const family = await this.loadMyFamilySummary(actor.churchId, claimed.id);
      return this.toMyPersonProfileDto(claimed, family);
    }

    const { isBaptized: nextIsBaptized, baptismDate: nextBaptismDate } = this.resolveBaptismFields(
      null,
      null,
      input.isBaptized,
      input.baptismDate,
    );

    try {
      const created = await this.prisma.person.create({
        data: {
          churchId: actor.churchId,
          userId: actor.userId,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          phone: input.phone ?? null,
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
          birthMonth: extractBirthMonth(input.birthDate ?? null),
          affiliation: PrismaPersonAffiliation.CHURCH,
          membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
          maritalStatus: input.maritalStatus
            ? PrismaPersonMaritalStatus[input.maritalStatus]
            : null,
          isBaptized: nextIsBaptized,
          baptismDate: nextBaptismDate ? this.parseDateOnlyToUtc(nextBaptismDate) : null,
          addressZipCode: input.addressZipCode ?? null,
          addressStreet: input.addressStreet ?? null,
          addressNumber: input.addressNumber ?? null,
          addressComplement: input.addressComplement ?? null,
          addressNeighborhood: input.addressNeighborhood ?? null,
          addressCity: input.addressCity ?? null,
          addressState: input.addressState ?? null,
          emergencyContactName: input.emergencyContactName ?? null,
          emergencyContactPhone: input.emergencyContactPhone ?? null,
          email: normalizedEmail,
          isActive: true,
        },
      });

      await this.syncLinkedUserName(actor.userId, created.fullName, created.isActive);

      return this.toMyPersonProfileDto(created, null);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async updateMyProfile(
    actor: AuthenticatedContext,
    input: UpdateMyPersonProfileInput,
  ): Promise<MyPersonProfileDto> {
    const person = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!person) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Cadastro de pessoa não encontrado para esta conta.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!person.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.assertMembershipDatesNotInFuture(actor.churchId, {
      birthDate: input.birthDate,
      baptismDate: input.baptismDate,
    });

    const { isBaptized: nextIsBaptized, baptismDate: nextBaptismDate } = this.resolveBaptismFields(
      person.isBaptized ?? null,
      this.formatUtcDateToIso(person.baptismDate),
      input.isBaptized,
      input.baptismDate,
    );
    const shouldUpdateBaptism = input.isBaptized !== undefined || input.baptismDate !== undefined;

    const updated = await this.prisma.person.update({
      where: { id: person.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.gender !== undefined
          ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
          : {}),
        ...(input.birthDate !== undefined
          ? {
              birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
              birthMonth: extractBirthMonth(input.birthDate),
            }
          : {}),
        ...(input.maritalStatus !== undefined
          ? {
              maritalStatus: input.maritalStatus
                ? PrismaPersonMaritalStatus[input.maritalStatus]
                : null,
            }
          : {}),
        ...(shouldUpdateBaptism
          ? {
              isBaptized: nextIsBaptized,
              baptismDate: nextBaptismDate ? this.parseDateOnlyToUtc(nextBaptismDate) : null,
            }
          : {}),
        ...(input.addressZipCode !== undefined ? { addressZipCode: input.addressZipCode } : {}),
        ...(input.addressStreet !== undefined ? { addressStreet: input.addressStreet } : {}),
        ...(input.addressNumber !== undefined ? { addressNumber: input.addressNumber } : {}),
        ...(input.addressComplement !== undefined
          ? { addressComplement: input.addressComplement }
          : {}),
        ...(input.addressNeighborhood !== undefined
          ? { addressNeighborhood: input.addressNeighborhood }
          : {}),
        ...(input.addressCity !== undefined ? { addressCity: input.addressCity } : {}),
        ...(input.addressState !== undefined ? { addressState: input.addressState } : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: input.emergencyContactPhone }
          : {}),
      },
    });

    if (input.fullName !== undefined) {
      await this.syncLinkedUserName(actor.userId, updated.fullName, updated.isActive);
    }

    const family = await this.loadMyFamilySummary(actor.churchId, updated.id);
    return this.toMyPersonProfileDto(updated, family);
  }

  // --- Self-service dependents (/me/dependents) ---

  async listMyDependents(actor: AuthenticatedContext): Promise<MyDependentsResponseDto> {
    const actorPerson = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!actorPerson) {
      return { data: [] };
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const links = await this.prisma.personGuardian.findMany({
      where: {
        churchId: actor.churchId,
        guardianPersonId: actorPerson.id,
      },
      include: {
        dependentPerson: {
          include: {
            guardianLinks: {
              where: { churchId: actor.churchId },
              include: { guardianPerson: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
      orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }],
    });

    return {
      data: links.map((link) => {
        const coGuardians = link.dependentPerson.guardianLinks.filter(
          (candidate) => candidate.guardianPersonId !== actorPerson.id,
        );
        return this.toMyDependentDto(link, link.dependentPerson, coGuardians);
      }),
    };
  }

  async createMyDependent(
    actor: AuthenticatedContext,
    input: CreateMyDependentInput,
  ): Promise<MyDependentDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    await this.assertBirthDateNotInFuture(actor.churchId, input.birthDate);

    const parsedBirthDate = this.parseDateOnlyToUtc(input.birthDate);

    const candidates = await this.prisma.person.findMany({
      where: {
        churchId: actor.churchId,
        isActive: true,
        birthDate: parsedBirthDate,
      },
      include: {
        guardianLinks: {
          where: {
            churchId: actor.churchId,
            guardianPersonId: actorPerson.id,
          },
          select: { id: true },
        },
      },
    });

    const matches = candidates.filter((candidate) =>
      isLikelySamePersonName(candidate.fullName, input.fullName),
    );

    if (matches.some((candidate) => candidate.guardianLinks.length > 0)) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este dependente já está vinculado ao seu perfil.',
        HttpStatus.CONFLICT,
        { reason: 'ALREADY_LINKED_DEPENDENT' },
      );
    }

    if (matches.length > 0 && input.confirmNotDuplicate !== true) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Encontramos um cadastro com a mesma data de nascimento e nome semelhante nesta igreja. Se for a mesma criança (ex.: cadastrada pelo outro responsável), peça à equipe do infantil ou liderança para vincular sua conta como 2º responsável. Caso seja outra criança, confirme para cadastrar mesmo assim.',
        HttpStatus.CONFLICT,
        { reason: 'POSSIBLE_DUPLICATE_DEPENDENT' },
      );
    }

    const relationship = input.relationship
      ? PrismaGuardianRelationship[input.relationship]
      : PrismaGuardianRelationship.PARENT;

    const { child, link } = await this.prisma.$transaction(async (tx) => {
      const createdChild = await tx.person.create({
        data: {
          churchId: actor.churchId,
          userId: null,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          birthDate: parsedBirthDate,
          birthMonth: extractBirthMonth(input.birthDate),
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          affiliation: PrismaPersonAffiliation.CHURCH,
          membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
          isActive: true,
        },
      });

      const createdLink = await tx.personGuardian.create({
        data: {
          churchId: actor.churchId,
          dependentPersonId: createdChild.id,
          guardianPersonId: actorPerson.id,
          relationship,
          isPrimary: true,
          canPickup: true,
          notes: null,
        },
      });

      const { familyId } = await this.familySelfService.ensureFamilyForPersonTx(
        tx,
        actor.churchId,
        actorPerson,
        PrismaFamilyMemberRole.RESPONSIBLE,
      );

      await tx.familyMember.createMany({
        data: [
          {
            churchId: actor.churchId,
            familyId,
            personId: createdChild.id,
            role: PrismaFamilyMemberRole.CHILD,
          },
        ],
        skipDuplicates: true,
      });

      await this.familySelfService.syncFamilyGuardiansTx(tx, actor.churchId, familyId);

      return { child: createdChild, link: createdLink };
    });

    const coGuardians = await this.prisma.personGuardian.findMany({
      where: {
        churchId: actor.churchId,
        dependentPersonId: child.id,
        guardianPersonId: { not: actorPerson.id },
      },
      include: { guardianPerson: true },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return this.toMyDependentDto(link, child, coGuardians);
  }

  async updateMyDependent(
    actor: AuthenticatedContext,
    dependentId: string,
    input: UpdateMyDependentInput,
  ): Promise<MyDependentDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);

    const existingLink = await this.prisma.personGuardian.findFirst({
      where: {
        churchId: actor.churchId,
        dependentPersonId: dependentId,
        guardianPersonId: actorPerson.id,
      },
      include: {
        dependentPerson: true,
      },
    });

    if (!existingLink) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Dependente não encontrado no seu perfil.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!existingLink.dependentPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'O cadastro deste dependente está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(actor.churchId, input.birthDate);
    }

    const hasPersonChanges =
      input.fullName !== undefined ||
      input.displayName !== undefined ||
      input.birthDate !== undefined ||
      input.gender !== undefined;

    const { updatedChild, updatedLink } = await this.prisma.$transaction(async (tx) => {
      const nextChild = hasPersonChanges
        ? await tx.person.update({
            where: { id: existingLink.dependentPersonId },
            data: {
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
              ...(input.birthDate !== undefined
                ? {
                    birthDate: this.parseDateOnlyToUtc(input.birthDate),
                    birthMonth: extractBirthMonth(input.birthDate),
                  }
                : {}),
              ...(input.gender !== undefined
                ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
                : {}),
            },
          })
        : existingLink.dependentPerson;

      const nextLink =
        input.relationship !== undefined
          ? await tx.personGuardian.update({
              where: { id: existingLink.id },
              data: {
                relationship: PrismaGuardianRelationship[input.relationship],
              },
            })
          : existingLink;

      return { updatedChild: nextChild, updatedLink: nextLink };
    });

    const coGuardians = await this.prisma.personGuardian.findMany({
      where: {
        churchId: actor.churchId,
        dependentPersonId: dependentId,
        guardianPersonId: { not: actorPerson.id },
      },
      include: { guardianPerson: true },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return this.toMyDependentDto(updatedLink, updatedChild, coGuardians);
  }

  // --- Self-service family hub, invitations & dependent link requests (BL-014) ---

  async getMyFamilyHub(actor: AuthenticatedContext): Promise<MyFamilyHubResponseDto> {
    const actorPerson = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );
    return this.familySelfService.getMyFamilyHub(actor, actorPerson);
  }

  async createMyFamily(
    actor: AuthenticatedContext,
    input: CreateMyFamilyInput,
  ): Promise<MyFamilyWithRoleDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.createMyFamily(actor, actorPerson, input);
  }

  async updateMyFamily(
    actor: AuthenticatedContext,
    input: UpdateMyFamilyInput,
  ): Promise<MyFamilyWithRoleDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.updateMyFamily(actor, actorPerson, input);
  }

  async leaveMyFamily(actor: AuthenticatedContext): Promise<void> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.leaveMyFamily(actor, actorPerson);
  }

  async searchFamilyInviteCandidates(
    actor: AuthenticatedContext,
    query: FamilyInviteCandidatesQuery,
  ): Promise<RelationshipCandidatesResponseDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.searchInviteCandidates(actor, actorPerson, query);
  }

  async createFamilyInvitation(
    actor: AuthenticatedContext,
    input: CreateFamilyInvitationInput,
  ): Promise<FamilyInvitationDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.createInvitation(actor, actorPerson, input);
  }

  async previewFamilyInvitationByCode(
    actor: AuthenticatedContext,
    code: string,
  ): Promise<FamilyInvitationCodePreviewDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.previewInvitationByCode(actor, actorPerson, code);
  }

  async acceptFamilyInvitationById(
    actor: AuthenticatedContext,
    invitationId: string,
  ): Promise<AcceptFamilyInvitationResponseDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.acceptInvitationById(actor, actorPerson, invitationId);
  }

  async acceptFamilyInvitationByCode(
    actor: AuthenticatedContext,
    code: string,
  ): Promise<AcceptFamilyInvitationResponseDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.acceptInvitationByCode(actor, actorPerson, code);
  }

  async declineFamilyInvitation(actor: AuthenticatedContext, invitationId: string): Promise<void> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.declineInvitation(actor, actorPerson, invitationId);
  }

  async cancelFamilyInvitation(actor: AuthenticatedContext, invitationId: string): Promise<void> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.cancelInvitation(actor, actorPerson, invitationId);
  }

  async revokeMyDependentExternalGuardian(
    actor: AuthenticatedContext,
    dependentId: string,
    linkId: string,
  ): Promise<void> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.revokeMyDependentExternalGuardian(
      actor,
      actorPerson,
      dependentId,
      linkId,
    );
  }

  async createMyDependentLinkRequest(
    actor: AuthenticatedContext,
    input: CreateMyDependentLinkRequestInput,
  ): Promise<CreateDependentLinkRequestResponseDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.createMyDependentLinkRequest(actor, actorPerson, input);
  }

  async approveMyDependentLinkRequest(
    actor: AuthenticatedContext,
    requestId: string,
    input: ApproveMyDependentLinkRequestInput,
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.approveMyDependentLinkRequest(
      actor,
      actorPerson,
      requestId,
      input,
    );
  }

  async rejectMyDependentLinkRequest(
    actor: AuthenticatedContext,
    requestId: string,
  ): Promise<void> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.rejectMyDependentLinkRequest(actor, actorPerson, requestId);
  }

  async cancelMyDependentLinkRequest(
    actor: AuthenticatedContext,
    requestId: string,
  ): Promise<void> {
    const actorPerson = await this.requireActiveActorPerson(actor);
    return this.familySelfService.cancelMyDependentLinkRequest(actor, actorPerson, requestId);
  }

  // --- Staff dependent link request facade (ADMIN & Kids Leader) ---

  async listPendingDependentLinkRequestsInChurch(
    churchId: string,
  ): Promise<PendingDependentLinkRequestsResponseDto> {
    return this.familySelfService.listChurchPendingDependentLinkRequests(churchId);
  }

  async approveDependentLinkRequestInChurch(
    churchId: string,
    staffUserId: string,
    requestId: string,
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    return this.familySelfService.approveDependentLinkRequestByStaff(
      churchId,
      staffUserId,
      requestId,
    );
  }

  async rejectDependentLinkRequestInChurch(
    churchId: string,
    staffUserId: string,
    requestId: string,
  ): Promise<void> {
    return this.familySelfService.rejectDependentLinkRequestByStaff(
      churchId,
      staffUserId,
      requestId,
    );
  }

  // --- Leadership guardian management (/:id/guardians) ---

  async listPersonGuardians(
    churchId: string,
    personId: string,
  ): Promise<PersonGuardiansResponseDto> {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
      select: { id: true },
    });

    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    const [guardianLinks, dependentLinks] = await Promise.all([
      this.prisma.personGuardian.findMany({
        where: { churchId, dependentPersonId: personId },
        include: { dependentPerson: true, guardianPerson: true },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.personGuardian.findMany({
        where: { churchId, guardianPersonId: personId },
        include: { dependentPerson: true, guardianPerson: true },
        orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
    ]);

    return {
      guardians: guardianLinks.map((link) => this.toPersonGuardianDto(link)),
      dependents: dependentLinks.map((link) => this.toPersonGuardianDto(link)),
    };
  }

  async linkGuardian(
    churchId: string,
    dependentPersonId: string,
    input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    if (dependentPersonId === input.guardianPersonId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Uma pessoa não pode ser responsável por si mesma.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const [dependent, guardian] = await Promise.all([
      this.prisma.person.findFirst({
        where: { id: dependentPersonId, churchId },
        select: { id: true },
      }),
      this.prisma.person.findFirst({
        where: { id: input.guardianPersonId, churchId },
        select: { id: true },
      }),
    ]);

    if (!dependent || !guardian) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Pessoa dependente ou responsável não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    try {
      const created = await this.prisma.personGuardian.create({
        data: {
          churchId,
          dependentPersonId,
          guardianPersonId: input.guardianPersonId,
          relationship: input.relationship
            ? PrismaGuardianRelationship[input.relationship]
            : PrismaGuardianRelationship.PARENT,
          isPrimary: input.isPrimary ?? false,
          canPickup: input.canPickup ?? true,
          notes: input.notes ?? null,
        },
        include: { dependentPerson: true, guardianPerson: true },
      });

      return this.toPersonGuardianDto(created);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Este responsável já está vinculado a esta pessoa.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateGuardianLink(
    churchId: string,
    dependentPersonId: string,
    linkId: string,
    input: UpdatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    const existing = await this.prisma.personGuardian.findFirst({
      where: {
        id: linkId,
        churchId,
        dependentPersonId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Vínculo familiar não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const updated = await this.prisma.personGuardian.update({
      where: { id: existing.id },
      data: {
        ...(input.relationship !== undefined
          ? { relationship: PrismaGuardianRelationship[input.relationship] }
          : {}),
        ...(input.isPrimary !== undefined ? { isPrimary: input.isPrimary } : {}),
        ...(input.canPickup !== undefined ? { canPickup: input.canPickup } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: { dependentPerson: true, guardianPerson: true },
    });

    return this.toPersonGuardianDto(updated);
  }

  async unlinkGuardian(churchId: string, dependentPersonId: string, linkId: string): Promise<void> {
    const deleted = await this.prisma.personGuardian.deleteMany({
      where: {
        id: linkId,
        churchId,
        dependentPersonId,
      },
    });

    if (deleted.count === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Vínculo familiar não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  // --- Downstream facade methods for dependent modules (e.g. worship-team, kids-checkin) ---

  async findSummaryByIdInChurch(churchId: string, personId: string): Promise<PersonSummary | null> {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
    });
    return person ? this.toPersonSummary(person) : null;
  }

  async findSummariesByIdsInChurch(
    churchId: string,
    personIds: string[],
  ): Promise<PersonSummary[]> {
    if (personIds.length === 0) {
      return [];
    }

    const people = await this.prisma.person.findMany({
      where: {
        churchId,
        id: { in: personIds },
      },
    });

    return people.map((person) => this.toPersonSummary(person));
  }

  async listActiveSummariesInChurch(
    churchId: string,
    search?: string,
    affiliation?: PersonAffiliation,
  ): Promise<PersonSummary[]> {
    const trimmedSearch = search?.trim();
    const people = await this.prisma.person.findMany({
      where: {
        churchId,
        isActive: true,
        ...(affiliation !== undefined ? { affiliation: PrismaPersonAffiliation[affiliation] } : {}),
        ...(trimmedSearch
          ? {
              OR: [
                { fullName: { contains: trimmedSearch, mode: 'insensitive' } },
                { displayName: { contains: trimmedSearch, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });

    return people.map((person) => this.toPersonSummary(person));
  }

  async resolvePersonForUser(
    churchId: string,
    userId: string,
    email: string,
  ): Promise<PersonSummary | null> {
    const person = await this.findOrAutoLinkPersonForUser(churchId, userId, email);
    return person ? this.toPersonSummary(person) : null;
  }

  async createPersonForModule(churchId: string, input: CreatePersonInput): Promise<PersonSummary> {
    const created = await this.createPersonRecord(churchId, input);
    return this.toPersonSummary(created);
  }

  async updatePersonBasicForModule(
    churchId: string,
    personId: string,
    input: UpdatePersonBasicInput,
  ): Promise<PersonSummary> {
    const existing = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (input.birthDate !== undefined) {
      await this.assertBirthDateNotInFuture(churchId, input.birthDate);
    }

    const existingMembershipStatus =
      existing.membershipStatus ??
      (existing.affiliation === PrismaPersonAffiliation.VISITOR
        ? PrismaPersonMembershipStatus.VISITOR
        : PrismaPersonMembershipStatus.ATTENDEE);

    const { affiliation: nextAffiliation, membershipStatus: nextMembershipStatus } =
      this.resolveAffiliationAndMembershipStatus(
        existing.affiliation,
        existingMembershipStatus,
        input.affiliation,
        undefined,
      );

    try {
      const updated = await this.prisma.person.update({
        where: { id: existing.id },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.gender !== undefined
            ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
            : {}),
          ...(input.birthDate !== undefined
            ? {
                birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
                birthMonth: extractBirthMonth(input.birthDate),
              }
            : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.affiliation !== undefined
            ? { affiliation: nextAffiliation, membershipStatus: nextMembershipStatus }
            : {}),
        },
      });

      if (input.fullName !== undefined && updated.userId && updated.isActive) {
        await this.syncLinkedUserName(updated.userId, updated.fullName, updated.isActive);
      }

      return this.toPersonSummary(updated);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  // --- Families & complete household view (V3 people-members) ---

  async getPersonFamily(
    churchId: string,
    personId: string,
  ): Promise<PersonFamilyDetailResponseDto> {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, churchId },
      include: { familyMembership: true },
    });

    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    const [family, guardianLinks, dependentLinks, relationships] = await Promise.all([
      person.familyMembership
        ? this.prisma.family.findFirst({
            where: { id: person.familyMembership.familyId, churchId },
            include: { members: { include: { person: true } } },
          })
        : Promise.resolve(null),
      this.prisma.personGuardian.findMany({
        where: { churchId, dependentPersonId: personId },
        include: { dependentPerson: true, guardianPerson: true },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.personGuardian.findMany({
        where: { churchId, guardianPersonId: personId },
        include: { dependentPerson: true, guardianPerson: true },
        orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.listRelationshipsForPerson(churchId, personId),
    ]);

    return {
      family: family ? this.toFamilyDto(family) : null,
      guardians: guardianLinks.map((link) => this.toPersonGuardianDto(link)),
      dependents: dependentLinks.map((link) => this.toPersonGuardianDto(link)),
      relationships,
    };
  }

  // --- Extended kinship relationships (V3 delta) ---

  async listMyRelationships(actor: AuthenticatedContext): Promise<PersonRelationshipsResponseDto> {
    const actorPerson = await this.resolvePersonForUser(actor.churchId, actor.userId, actor.email);

    if (!actorPerson) {
      return { data: [] };
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const data = await this.listRelationshipsForPerson(actor.churchId, actorPerson.id);
    return { data };
  }

  async searchMyRelationshipCandidates(
    actor: AuthenticatedContext,
    query: RelationshipCandidatesQuery,
  ): Promise<RelationshipCandidatesResponseDto> {
    const actorPerson = await this.resolvePersonForUser(actor.churchId, actor.userId, actor.email);

    if (!actorPerson) {
      return { data: [] };
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const existingRows = await this.prisma.personRelationship.findMany({
      where: {
        churchId: actor.churchId,
        OR: [{ sourcePersonId: actorPerson.id }, { targetPersonId: actorPerson.id }],
      },
      select: { sourcePersonId: true, targetPersonId: true },
    });

    const excludedIds = new Set<string>([actorPerson.id]);
    for (const row of existingRows) {
      excludedIds.add(row.sourcePersonId);
      excludedIds.add(row.targetPersonId);
    }

    const candidates = await this.prisma.person.findMany({
      where: {
        churchId: actor.churchId,
        isActive: true,
        id: { notIn: Array.from(excludedIds) },
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' } },
          { displayName: { contains: query.search, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        fullName: true,
        displayName: true,
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 15,
    });

    return {
      data: candidates.map((person) => ({
        id: person.id,
        fullName: person.fullName,
        displayName: person.displayName,
      })),
    };
  }

  async createMyRelationship(
    actor: AuthenticatedContext,
    input: CreatePersonRelationshipInput,
  ): Promise<PersonRelationshipDto> {
    const actorPerson = await this.resolvePersonForUser(actor.churchId, actor.userId, actor.email);

    if (!actorPerson) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Complete seu cadastro em Meu Perfil antes de adicionar parentescos.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    return this.createRelationshipInChurch(actor.churchId, actorPerson.id, input, {
      requireActiveTarget: true,
    });
  }

  async deleteMyRelationship(actor: AuthenticatedContext, relationshipId: string): Promise<void> {
    const actorPerson = await this.resolvePersonForUser(actor.churchId, actor.userId, actor.email);

    if (!actorPerson) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Cadastro de pessoa não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    return this.deleteRelationshipInChurch(actor.churchId, actorPerson.id, relationshipId);
  }

  async createPersonRelationship(
    churchId: string,
    personId: string,
    input: CreatePersonRelationshipInput,
  ): Promise<PersonRelationshipDto> {
    return this.createRelationshipInChurch(churchId, personId, input, {
      requireActiveTarget: false,
    });
  }

  async deletePersonRelationship(
    churchId: string,
    personId: string,
    relationshipId: string,
  ): Promise<void> {
    return this.deleteRelationshipInChurch(churchId, personId, relationshipId);
  }

  private async listRelationshipsForPerson(
    churchId: string,
    personId: string,
  ): Promise<PersonRelationshipDto[]> {
    const rows = await this.prisma.personRelationship.findMany({
      where: {
        churchId,
        OR: [{ sourcePersonId: personId }, { targetPersonId: personId }],
      },
      include: {
        sourcePerson: true,
        targetPerson: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return rows.map((row) => this.toPersonRelationshipDto(personId, row));
  }

  private async createRelationshipInChurch(
    churchId: string,
    actorPersonId: string,
    input: CreatePersonRelationshipInput,
    options: { requireActiveTarget: boolean },
  ): Promise<PersonRelationshipDto> {
    if (actorPersonId === input.relatedPersonId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Não é possível vincular uma pessoa a ela mesma.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const [actorPerson, relatedPerson, existing] = await Promise.all([
      this.prisma.person.findFirst({
        where: { id: actorPersonId, churchId },
        select: { id: true },
      }),
      this.prisma.person.findFirst({
        where: {
          id: input.relatedPersonId,
          churchId,
          ...(options.requireActiveTarget ? { isActive: true } : {}),
        },
        select: { id: true },
      }),
      this.prisma.personRelationship.findFirst({
        where: {
          churchId,
          OR: [
            { sourcePersonId: actorPersonId, targetPersonId: input.relatedPersonId },
            { sourcePersonId: input.relatedPersonId, targetPersonId: actorPersonId },
          ],
        },
        select: { id: true },
      }),
    ]);

    if (!actorPerson || !relatedPerson) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Pessoa não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Já existe um vínculo de parentesco entre estas duas pessoas.',
        HttpStatus.CONFLICT,
      );
    }

    const normalized = normalizeRelationshipPair(
      actorPersonId,
      input.relatedPersonId,
      input.relation,
    );

    try {
      const created = await this.prisma.personRelationship.create({
        data: {
          churchId,
          sourcePersonId: normalized.sourcePersonId,
          targetPersonId: normalized.targetPersonId,
          type: PrismaPersonRelationshipType[normalized.type],
        },
        include: {
          sourcePerson: true,
          targetPerson: true,
        },
      });

      return this.toPersonRelationshipDto(actorPersonId, created);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  private async deleteRelationshipInChurch(
    churchId: string,
    personId: string,
    relationshipId: string,
  ): Promise<void> {
    const existing = await this.prisma.personRelationship.findFirst({
      where: {
        id: relationshipId,
        churchId,
        OR: [{ sourcePersonId: personId }, { targetPersonId: personId }],
      },
      select: { id: true },
    });

    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Vínculo de parentesco não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.personRelationship.delete({
      where: { id: existing.id },
    });
  }

  private toPersonRelationshipDto(
    viewerPersonId: string,
    row: PersonRelationship & { sourcePerson: Person; targetPerson: Person },
  ): PersonRelationshipDto {
    const otherPerson = row.sourcePersonId === viewerPersonId ? row.targetPerson : row.sourcePerson;
    return {
      id: row.id,
      churchId: row.churchId,
      relatedPerson: {
        id: otherPerson.id,
        fullName: otherPerson.fullName,
        displayName: otherPerson.displayName,
        gender: this.toSharedGender(otherPerson.gender),
        isActive: otherPerson.isActive,
      },
      relation: resolveRelationshipPerspective(viewerPersonId, {
        sourcePersonId: row.sourcePersonId,
        targetPersonId: row.targetPersonId,
        type: row.type,
      }),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listFamilies(
    churchId: string,
    query: ListFamiliesQuery,
  ): Promise<PaginatedResponse<FamilyDto>> {
    const { page, pageSize, search } = query;

    const where: Prisma.FamilyWhereInput = {
      churchId,
      ...(search !== undefined
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              {
                members: {
                  some: {
                    person: {
                      OR: [
                        { fullName: { contains: search, mode: 'insensitive' } },
                        { displayName: { contains: search, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [families, totalItems] = await Promise.all([
      this.prisma.family.findMany({
        where,
        include: { members: { include: { person: true } } },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.family.count({ where }),
    ]);

    return {
      data: families.map((family) => this.toFamilyDto(family)),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
      },
    };
  }

  async getFamilyById(churchId: string, familyId: string): Promise<FamilyDto> {
    const family = await this.prisma.family.findFirst({
      where: { id: familyId, churchId },
      include: { members: { include: { person: true } } },
    });

    if (!family) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Família não encontrada.', HttpStatus.NOT_FOUND);
    }

    return this.toFamilyDto(family);
  }

  async createFamily(churchId: string, input: CreateFamilyInput): Promise<FamilyDto> {
    const requestedMembers = input.members ?? [];
    const seenPersonIds = new Set<string>();
    const normalizedMembers: Array<{ personId: string; role: PrismaFamilyMemberRole }> = [];

    for (const member of requestedMembers) {
      if (seenPersonIds.has(member.personId)) {
        continue;
      }
      seenPersonIds.add(member.personId);
      normalizedMembers.push({
        personId: member.personId,
        role: member.role ? PrismaFamilyMemberRole[member.role] : PrismaFamilyMemberRole.OTHER,
      });
    }

    const spouseCount = normalizedMembers.filter(
      (member) => member.role === PrismaFamilyMemberRole.SPOUSE,
    ).length;
    if (spouseCount > MAX_SPOUSES_PER_FAMILY) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Uma família pode ter no máximo 2 integrantes com papel de cônjuge.',
        HttpStatus.CONFLICT,
      );
    }

    if (normalizedMembers.length > 0) {
      const personIds = normalizedMembers.map((member) => member.personId);
      const [people, existingLinks] = await Promise.all([
        this.prisma.person.findMany({
          where: { churchId, id: { in: personIds } },
          select: { id: true },
        }),
        this.prisma.familyMember.findMany({
          where: { churchId, personId: { in: personIds } },
          select: { personId: true },
        }),
      ]);

      if (people.length !== personIds.length) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Uma ou mais pessoas não foram encontradas nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (existingLinks.length > 0) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Uma ou mais pessoas já pertencem a outra família nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const family = await tx.family.create({
          data: {
            churchId,
            name: input.name,
            notes: input.notes ?? null,
          },
        });

        if (normalizedMembers.length > 0) {
          await tx.familyMember.createMany({
            data: normalizedMembers.map((member) => ({
              churchId,
              familyId: family.id,
              personId: member.personId,
              role: member.role,
            })),
          });
        }

        return tx.family.findFirstOrThrow({
          where: { id: family.id, churchId },
          include: { members: { include: { person: true } } },
        });
      });

      return this.toFamilyDto(created);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  async updateFamily(
    churchId: string,
    familyId: string,
    input: UpdateFamilyInput,
  ): Promise<FamilyDto> {
    const existing = await this.prisma.family.findFirst({
      where: { id: familyId, churchId },
      select: { id: true },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Família não encontrada.', HttpStatus.NOT_FOUND);
    }

    const updated = await this.prisma.family.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: { members: { include: { person: true } } },
    });

    return this.toFamilyDto(updated);
  }

  async deleteFamily(churchId: string, familyId: string): Promise<void> {
    const existing = await this.prisma.family.findFirst({
      where: { id: familyId, churchId },
      select: { id: true },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Família não encontrada.', HttpStatus.NOT_FOUND);
    }

    await this.prisma.family.delete({
      where: { id: existing.id },
    });
  }

  async addFamilyMember(
    churchId: string,
    familyId: string,
    input: AddFamilyMemberInput,
  ): Promise<FamilyDto> {
    const role = input.role ? PrismaFamilyMemberRole[input.role] : PrismaFamilyMemberRole.OTHER;

    const [family, person, existingMembership] = await Promise.all([
      this.prisma.family.findFirst({
        where: { id: familyId, churchId },
        include: { members: true },
      }),
      this.prisma.person.findFirst({
        where: { id: input.personId, churchId },
        select: { id: true },
      }),
      this.prisma.familyMember.findFirst({
        where: { churchId, personId: input.personId },
        select: { id: true, familyId: true },
      }),
    ]);

    if (!family) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Família não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (!person) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND);
    }

    if (existingMembership) {
      throw new AppException(
        ErrorCode.CONFLICT,
        existingMembership.familyId === familyId
          ? 'Esta pessoa já faz parte desta família.'
          : 'Esta pessoa já pertence a outra família nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    if (role === PrismaFamilyMemberRole.SPOUSE) {
      const spouseCount = family.members.filter(
        (member) => member.role === PrismaFamilyMemberRole.SPOUSE,
      ).length;
      if (spouseCount >= MAX_SPOUSES_PER_FAMILY) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Uma família pode ter no máximo 2 integrantes com papel de cônjuge.',
          HttpStatus.CONFLICT,
        );
      }
    }

    try {
      await this.prisma.familyMember.create({
        data: {
          churchId,
          familyId: family.id,
          personId: person.id,
          role,
        },
      });
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }

    return this.getFamilyById(churchId, familyId);
  }

  async updateFamilyMember(
    churchId: string,
    familyId: string,
    personId: string,
    input: UpdateFamilyMemberInput,
  ): Promise<FamilyDto> {
    const family = await this.prisma.family.findFirst({
      where: { id: familyId, churchId },
      include: { members: true },
    });

    if (!family) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Família não encontrada.', HttpStatus.NOT_FOUND);
    }

    const member = family.members.find((item) => item.personId === personId);
    if (!member) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Integrante não encontrado nesta família.',
        HttpStatus.NOT_FOUND,
      );
    }

    const nextRole = PrismaFamilyMemberRole[input.role];
    if (
      nextRole === PrismaFamilyMemberRole.SPOUSE &&
      member.role !== PrismaFamilyMemberRole.SPOUSE
    ) {
      const spouseCount = family.members.filter(
        (item) => item.role === PrismaFamilyMemberRole.SPOUSE && item.personId !== personId,
      ).length;
      if (spouseCount >= MAX_SPOUSES_PER_FAMILY) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Uma família pode ter no máximo 2 integrantes com papel de cônjuge.',
          HttpStatus.CONFLICT,
        );
      }
    }

    await this.prisma.familyMember.update({
      where: { id: member.id },
      data: { role: nextRole },
    });

    return this.getFamilyById(churchId, familyId);
  }

  async removeFamilyMember(churchId: string, familyId: string, personId: string): Promise<void> {
    const member = await this.prisma.familyMember.findFirst({
      where: { churchId, familyId, personId },
      select: { id: true },
    });

    if (!member) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Integrante não encontrado nesta família.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.familyMember.delete({
      where: { id: member.id },
    });
  }

  // --- Read-only facade for members-overview (V3) ---

  async listPeopleForOverview(
    churchId: string,
    query: ListPeopleQuery & { personIds?: string[]; excludePersonIds?: string[] },
  ): Promise<PaginatedResponse<PersonDto>> {
    return this.listPeopleWithScope(churchId, query);
  }

  async getPersonFullDetailForOverview(
    churchId: string,
    personId: string,
  ): Promise<{
    person: PersonDto;
    family: FamilyDto | null;
    guardians: PersonGuardianDto[];
    dependents: PersonGuardianDto[];
    relationships: PersonRelationshipDto[];
  }> {
    const [person, familyDetail] = await Promise.all([
      this.getById(churchId, personId),
      this.getPersonFamily(churchId, personId),
    ]);

    return {
      person,
      family: familyDetail.family,
      guardians: familyDetail.guardians,
      dependents: familyDetail.dependents,
      relationships: familyDetail.relationships,
    };
  }

  async getMembershipCountsForOverview(
    churchId: string,
    referenceMonth: number,
  ): Promise<PeopleOverviewCountsDto> {
    const monthFilter =
      Number.isInteger(referenceMonth) && referenceMonth >= 1 && referenceMonth <= 12
        ? referenceMonth
        : new Date().getUTCMonth() + 1;

    const [
      totalActive,
      members,
      attendees,
      visitors,
      baptized,
      familiesWithActiveMembers,
      birthdaysThisMonth,
    ] = await Promise.all([
      this.prisma.person.count({ where: { churchId, isActive: true } }),
      this.prisma.person.count({
        where: { churchId, isActive: true, membershipStatus: PrismaPersonMembershipStatus.MEMBER },
      }),
      this.prisma.person.count({
        where: {
          churchId,
          isActive: true,
          membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
        },
      }),
      this.prisma.person.count({
        where: { churchId, isActive: true, membershipStatus: PrismaPersonMembershipStatus.VISITOR },
      }),
      this.prisma.person.count({ where: { churchId, isActive: true, isBaptized: true } }),
      this.prisma.family.count({
        where: { churchId, members: { some: { person: { isActive: true } } } },
      }),
      this.prisma.person.count({
        where: { churchId, isActive: true, birthMonth: monthFilter },
      }),
    ]);

    return {
      totalActive,
      members,
      attendees,
      visitors,
      baptized,
      familiesWithActiveMembers,
      birthdaysThisMonth,
    };
  }

  async listGuardiansForDependentsInChurch(
    churchId: string,
    dependentPersonIds: string[],
  ): Promise<PersonGuardianSummary[]> {
    if (dependentPersonIds.length === 0) {
      return [];
    }

    const links = await this.prisma.personGuardian.findMany({
      where: {
        churchId,
        dependentPersonId: { in: dependentPersonIds },
      },
      include: { dependentPerson: true, guardianPerson: true },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return links.map((link) => this.toPersonGuardianSummary(link));
  }

  async listDependentsForGuardianInChurch(
    churchId: string,
    guardianPersonId: string,
  ): Promise<PersonGuardianSummary[]> {
    const links = await this.prisma.personGuardian.findMany({
      where: {
        churchId,
        guardianPersonId,
      },
      include: { dependentPerson: true, guardianPerson: true },
      orderBy: [{ dependentPerson: { fullName: 'asc' } }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return links.map((link) => this.toPersonGuardianSummary(link));
  }

  async linkGuardianInChurch(
    churchId: string,
    dependentPersonId: string,
    input: CreatePersonGuardianInput,
  ): Promise<PersonGuardianDto> {
    return this.linkGuardian(churchId, dependentPersonId, input);
  }

  async unlinkGuardianInChurch(
    churchId: string,
    dependentPersonId: string,
    linkId: string,
  ): Promise<void> {
    return this.unlinkGuardian(churchId, dependentPersonId, linkId);
  }

  // --- Internal helpers ---

  private async listPeopleWithScope(
    churchId: string,
    query: ListPeopleQuery & { personIds?: string[]; excludePersonIds?: string[] },
  ): Promise<PaginatedResponse<PersonDto>> {
    const {
      page,
      pageSize,
      search,
      gender,
      affiliation,
      membershipStatus,
      maritalStatus,
      isBaptized,
      birthMonth,
      hasFamily,
      isActive,
      hasUser,
      personIds,
      excludePersonIds,
    } = query;

    if (personIds !== undefined && personIds.length === 0) {
      return {
        data: [],
        pagination: { page, pageSize, totalItems: 0, totalPages: 0 },
      };
    }

    const andFilters: Prisma.PersonWhereInput[] = [];
    if (personIds !== undefined) {
      andFilters.push({ id: { in: personIds } });
    }
    if (excludePersonIds !== undefined && excludePersonIds.length > 0) {
      andFilters.push({ id: { notIn: excludePersonIds } });
    }

    const where: Prisma.PersonWhereInput = {
      churchId,
      ...(gender !== undefined ? { gender: PrismaPersonGender[gender] } : {}),
      ...(affiliation !== undefined ? { affiliation: PrismaPersonAffiliation[affiliation] } : {}),
      ...(membershipStatus !== undefined
        ? { membershipStatus: PrismaPersonMembershipStatus[membershipStatus] }
        : {}),
      ...(maritalStatus !== undefined
        ? { maritalStatus: PrismaPersonMaritalStatus[maritalStatus] }
        : {}),
      ...(isBaptized !== undefined ? { isBaptized } : {}),
      ...(birthMonth !== undefined ? { birthMonth } : {}),
      ...(hasFamily !== undefined
        ? { familyMembership: hasFamily ? { isNot: null } : { is: null } }
        : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(hasUser !== undefined ? { userId: hasUser ? { not: null } : null } : {}),
      ...(search !== undefined
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { displayName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(andFilters.length > 0 ? { AND: andFilters } : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.person.findMany({
        where,
        include: {
          user: true,
          familyMembership: { include: { family: true } },
        },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.person.count({ where }),
    ]);

    return {
      data: items.map((person) => this.toPersonDto(person)),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
      },
    };
  }

  private resolveAffiliationAndMembershipStatus(
    currentAffiliation: PrismaPersonAffiliation | null,
    currentStatus: PrismaPersonMembershipStatus | null,
    nextAffiliation: PersonAffiliation | undefined,
    nextStatus: PersonMembershipStatus | undefined,
  ): {
    affiliation: PrismaPersonAffiliation;
    membershipStatus: PrismaPersonMembershipStatus;
  } {
    const resolvedCurrentAff = currentAffiliation ?? PrismaPersonAffiliation.CHURCH;
    const resolvedCurrentStatus =
      currentStatus ??
      (resolvedCurrentAff === PrismaPersonAffiliation.VISITOR
        ? PrismaPersonMembershipStatus.VISITOR
        : PrismaPersonMembershipStatus.ATTENDEE);

    if (nextAffiliation !== undefined && nextStatus !== undefined) {
      const isConsistent =
        (nextAffiliation === PersonAffiliation.VISITOR &&
          nextStatus === PersonMembershipStatus.VISITOR) ||
        (nextAffiliation === PersonAffiliation.CHURCH &&
          nextStatus !== PersonMembershipStatus.VISITOR);
      if (!isConsistent) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Situação na igreja incompatível com o vínculo informado.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      return {
        affiliation: PrismaPersonAffiliation[nextAffiliation],
        membershipStatus: PrismaPersonMembershipStatus[nextStatus],
      };
    }

    if (nextStatus !== undefined) {
      return {
        affiliation:
          nextStatus === PersonMembershipStatus.VISITOR
            ? PrismaPersonAffiliation.VISITOR
            : PrismaPersonAffiliation.CHURCH,
        membershipStatus: PrismaPersonMembershipStatus[nextStatus],
      };
    }

    if (nextAffiliation !== undefined) {
      if (nextAffiliation === PersonAffiliation.VISITOR) {
        return {
          affiliation: PrismaPersonAffiliation.VISITOR,
          membershipStatus: PrismaPersonMembershipStatus.VISITOR,
        };
      }
      return {
        affiliation: PrismaPersonAffiliation.CHURCH,
        membershipStatus:
          resolvedCurrentStatus === PrismaPersonMembershipStatus.VISITOR
            ? PrismaPersonMembershipStatus.ATTENDEE
            : resolvedCurrentStatus,
      };
    }

    return {
      affiliation: resolvedCurrentAff,
      membershipStatus: resolvedCurrentStatus,
    };
  }

  private resolveBaptismFields(
    currentIsBaptized: boolean | null,
    currentBaptismDate: string | null,
    nextIsBaptized: boolean | null | undefined,
    nextBaptismDate: string | null | undefined,
  ): { isBaptized: boolean | null; baptismDate: string | null } {
    const effectiveBaptismDate =
      nextBaptismDate !== undefined ? nextBaptismDate : currentBaptismDate;
    let effectiveIsBaptized = nextIsBaptized !== undefined ? nextIsBaptized : currentIsBaptized;

    if (nextIsBaptized === false && nextBaptismDate !== undefined && nextBaptismDate !== null) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A data de batismo deve estar vazia quando a pessoa não é batizada.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (nextIsBaptized === false) {
      return { isBaptized: false, baptismDate: null };
    }

    if (nextBaptismDate !== undefined && nextBaptismDate !== null) {
      effectiveIsBaptized = true;
    } else if (effectiveIsBaptized === null && effectiveBaptismDate !== null) {
      effectiveIsBaptized = true;
    }

    return { isBaptized: effectiveIsBaptized, baptismDate: effectiveBaptismDate };
  }

  private async createPersonRecord(
    churchId: string,
    input: CreatePersonInput,
  ): Promise<PersonWithRelations> {
    await this.assertMembershipDatesNotInFuture(churchId, {
      birthDate: input.birthDate,
      baptismDate: input.baptismDate,
      joinedChurchAt: input.joinedChurchAt,
    });

    const { affiliation, membershipStatus } = this.resolveAffiliationAndMembershipStatus(
      null,
      null,
      input.affiliation,
      input.membershipStatus,
    );
    const { isBaptized, baptismDate } = this.resolveBaptismFields(
      null,
      null,
      input.isBaptized,
      input.baptismDate,
    );

    const email = input.email ?? null;
    let resolvedUserId: string | null = null;

    if (input.userId === undefined) {
      resolvedUserId = await this.resolveAutoLinkUserId(churchId, email);
    } else if (input.userId !== null) {
      await this.validateManualUserLink(churchId, input.userId);
      resolvedUserId = input.userId;
    }

    try {
      const created = await this.prisma.person.create({
        data: {
          churchId,
          userId: resolvedUserId,
          fullName: input.fullName,
          displayName: input.displayName ?? null,
          gender: input.gender ? PrismaPersonGender[input.gender] : null,
          birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
          birthMonth: extractBirthMonth(input.birthDate ?? null),
          affiliation,
          membershipStatus,
          maritalStatus: input.maritalStatus
            ? PrismaPersonMaritalStatus[input.maritalStatus]
            : null,
          isBaptized,
          baptismDate: baptismDate ? this.parseDateOnlyToUtc(baptismDate) : null,
          joinedChurchAt: input.joinedChurchAt
            ? this.parseDateOnlyToUtc(input.joinedChurchAt)
            : null,
          addressZipCode: input.addressZipCode ?? null,
          addressStreet: input.addressStreet ?? null,
          addressNumber: input.addressNumber ?? null,
          addressComplement: input.addressComplement ?? null,
          addressNeighborhood: input.addressNeighborhood ?? null,
          addressCity: input.addressCity ?? null,
          addressState: input.addressState ?? null,
          emergencyContactName: input.emergencyContactName ?? null,
          emergencyContactPhone: input.emergencyContactPhone ?? null,
          email,
          phone: input.phone ?? null,
          notes: input.notes ?? null,
          isActive: true,
        },
        include: {
          user: true,
          familyMembership: { include: { family: true } },
        },
      });

      if (created.userId && created.isActive) {
        const syncedUserName = await this.syncLinkedUserName(
          created.userId,
          created.fullName,
          created.isActive,
          created.user?.name,
        );
        if (syncedUserName && created.user) {
          return {
            ...created,
            user: { ...created.user, name: syncedUserName },
          };
        }
      }

      return created;
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(error);
      throw error;
    }
  }

  private async requireActiveActorPerson(actor: AuthenticatedContext): Promise<Person> {
    const actorPerson = await this.findOrAutoLinkPersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!actorPerson) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Complete seu cadastro em Meu Perfil antes de gerenciar dependentes.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    return actorPerson;
  }

  private async assertBirthDateNotInFuture(
    churchId: string,
    birthDate: string | null | undefined,
  ): Promise<void> {
    await this.assertMembershipDatesNotInFuture(churchId, { birthDate });
  }

  private async assertMembershipDatesNotInFuture(
    churchId: string,
    dates: {
      birthDate?: string | null | undefined;
      baptismDate?: string | null | undefined;
      joinedChurchAt?: string | null | undefined;
    },
  ): Promise<void> {
    const entries: Array<{ value: string | null | undefined; message: string }> = [
      { value: dates.birthDate, message: 'A data de nascimento não pode estar no futuro.' },
      { value: dates.baptismDate, message: 'A data de batismo não pode estar no futuro.' },
      {
        value: dates.joinedChurchAt,
        message: 'A data de entrada na igreja não pode estar no futuro.',
      },
    ].filter((entry) => Boolean(entry.value));

    if (entries.length === 0) {
      return;
    }

    const church = await this.prisma.church?.findUnique({
      where: { id: churchId },
      select: { timezone: true },
    });

    const todayIso = this.formatDateInTimezone(new Date(), church?.timezone ?? DEFAULT_TIMEZONE);
    for (const entry of entries) {
      if (entry.value && !isBirthDateNotInFuture(entry.value, todayIso)) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          entry.message,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }
  }

  private async loadMyFamilySummary(
    churchId: string,
    personId: string,
  ): Promise<MyFamilySummaryDto | null> {
    if (!this.prisma.familyMember?.findFirst) {
      return null;
    }

    const membership = await this.prisma.familyMember.findFirst({
      where: { churchId, personId },
      include: {
        family: {
          include: {
            members: { include: { person: true } },
          },
        },
      },
    });

    if (!membership) {
      return null;
    }

    const members = [...membership.family.members]
      .sort((a, b) => {
        const roleDiff =
          FAMILY_ROLE_ORDER[this.toSharedFamilyRole(a.role)] -
          FAMILY_ROLE_ORDER[this.toSharedFamilyRole(b.role)];
        if (roleDiff !== 0) {
          return roleDiff;
        }
        return a.person.fullName.localeCompare(b.person.fullName, 'pt-BR');
      })
      .map((item) => ({
        personId: item.personId,
        fullName: item.person.fullName,
        displayName: item.person.displayName,
        role: this.toSharedFamilyRole(item.role),
      }));

    return {
      id: membership.family.id,
      name: membership.family.name,
      myRole: this.toSharedFamilyRole(membership.role),
      members,
    };
  }

  private formatDateInTimezone(date: Date, timeZone: string): string {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    } catch {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: DEFAULT_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    }
  }

  private parseDateOnlyToUtc(dateStr: string): Date {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(year ?? 1900, (month ?? 1) - 1, day ?? 1));
  }

  private formatUtcDateToIso(date: Date | null | undefined): string | null {
    if (!date) {
      return null;
    }
    return date.toISOString().slice(0, 10);
  }

  private async findOrAutoLinkPersonForUser(
    churchId: string,
    userId: string,
    email: string,
  ): Promise<Person | null> {
    const existingByUser = await this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });

    if (existingByUser) {
      return existingByUser;
    }

    const normalizedEmail = normalizeEmail(email);
    const candidateByEmail = await this.prisma.person.findUnique({
      where: {
        churchId_email: { churchId, email: normalizedEmail },
      },
    });

    if (!candidateByEmail || !candidateByEmail.isActive || candidateByEmail.userId !== null) {
      return null;
    }

    try {
      const linkResult = await this.prisma.person.updateMany({
        where: {
          id: candidateByEmail.id,
          churchId,
          userId: null,
          isActive: true,
        },
        data: { userId },
      });

      if (linkResult.count > 0) {
        await this.syncLinkedUserName(
          userId,
          candidateByEmail.fullName,
          candidateByEmail.isActive,
        );
      }
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      // Concurrent request already linked this user/person; re-fetch below.
    }

    return this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });
  }

  private async claimUnlinkedPersonAndUpdate(
    personId: string,
    churchId: string,
    userId: string,
    existingPerson: Person,
    input: CreateMyPersonProfileInput,
  ): Promise<Person | null> {
    const { isBaptized: nextIsBaptized, baptismDate: nextBaptismDate } = this.resolveBaptismFields(
      existingPerson.isBaptized ?? null,
      this.formatUtcDateToIso(existingPerson.baptismDate),
      input.isBaptized,
      input.baptismDate,
    );
    const shouldUpdateBaptism = input.isBaptized !== undefined || input.baptismDate !== undefined;

    try {
      const result = await this.prisma.person.updateMany({
        where: {
          id: personId,
          churchId,
          userId: null,
          isActive: true,
        },
        data: {
          userId,
          fullName: input.fullName,
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.gender !== undefined
            ? { gender: input.gender ? PrismaPersonGender[input.gender] : null }
            : {}),
          ...(input.birthDate !== undefined
            ? {
                birthDate: input.birthDate ? this.parseDateOnlyToUtc(input.birthDate) : null,
                birthMonth: extractBirthMonth(input.birthDate),
              }
            : {}),
          ...(input.maritalStatus !== undefined
            ? {
                maritalStatus: input.maritalStatus
                  ? PrismaPersonMaritalStatus[input.maritalStatus]
                  : null,
              }
            : {}),
          ...(shouldUpdateBaptism
            ? {
                isBaptized: nextIsBaptized,
                baptismDate: nextBaptismDate ? this.parseDateOnlyToUtc(nextBaptismDate) : null,
              }
            : {}),
          ...(input.addressZipCode !== undefined ? { addressZipCode: input.addressZipCode } : {}),
          ...(input.addressStreet !== undefined ? { addressStreet: input.addressStreet } : {}),
          ...(input.addressNumber !== undefined ? { addressNumber: input.addressNumber } : {}),
          ...(input.addressComplement !== undefined
            ? { addressComplement: input.addressComplement }
            : {}),
          ...(input.addressNeighborhood !== undefined
            ? { addressNeighborhood: input.addressNeighborhood }
            : {}),
          ...(input.addressCity !== undefined ? { addressCity: input.addressCity } : {}),
          ...(input.addressState !== undefined ? { addressState: input.addressState } : {}),
          ...(input.emergencyContactName !== undefined
            ? { emergencyContactName: input.emergencyContactName }
            : {}),
          ...(input.emergencyContactPhone !== undefined
            ? { emergencyContactPhone: input.emergencyContactPhone }
            : {}),
        },
      });

      if (result.count === 0) {
        return null;
      }
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      return null;
    }

    return this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });
  }

  private async syncLinkedUserName(
    userId: string | null | undefined,
    fullName: string,
    personIsActive = true,
    currentUserName?: string | null,
  ): Promise<string | null> {
    if (!userId || !personIsActive || typeof this.prisma.user?.update !== 'function') {
      return null;
    }

    const normalizedName = fullName.trim().slice(0, 120);
    if (!normalizedName || currentUserName === normalizedName) {
      return normalizedName || null;
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { name: normalizedName },
    });

    return normalizedName;
  }

  private async resolveAutoLinkUserId(
    churchId: string,
    email: string | null,
  ): Promise<string | null> {
    if (!email) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });

    if (!user || !user.isActive) {
      return null;
    }

    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: { churchId, userId: user.id },
      },
    });

    if (!membership) {
      return null;
    }

    const alreadyLinked = await this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId: user.id },
      },
    });

    return alreadyLinked ? null : user.id;
  }

  private async validateManualUserLink(
    churchId: string,
    userId: string,
    excludePersonId?: string,
  ): Promise<void> {
    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
      include: { user: true },
    });

    if (!membership || !membership.user.isActive) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Conta de usuário não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const existingPerson = await this.prisma.person.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
    });

    if (existingPerson && existingPerson.id !== excludePersonId) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta conta de usuário já está vinculada a outra pessoa nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }
  }

  private rethrowConflictIfUniqueViolation(error: unknown): void {
    if (!this.isUniqueConstraintError(error)) {
      return;
    }

    const targets = Array.isArray(error.meta?.target)
      ? error.meta.target.map((item) => String(item))
      : typeof error.meta?.target === 'string'
        ? [error.meta.target]
        : [];

    if (targets.some((target) => target.includes('email'))) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Já existe uma pessoa cadastrada com este e-mail nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    if (targets.some((target) => target.includes('user_id') || target.includes('userId'))) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta conta de usuário já está vinculada a outra pessoa nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    throw new AppException(
      ErrorCode.CONFLICT,
      'Já existe um cadastro conflitante nesta igreja.',
      HttpStatus.CONFLICT,
    );
  }

  private isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private toSharedGender(gender: PrismaPersonGender | null): PersonGender | null {
    return gender ? PersonGender[gender] : null;
  }

  private toSharedAffiliation(affiliation: PrismaPersonAffiliation): PersonAffiliation {
    return PersonAffiliation[affiliation];
  }

  private toSharedRelationship(relationship: PrismaGuardianRelationship): GuardianRelationship {
    return GuardianRelationship[relationship];
  }

  private toSharedMembershipStatus(
    affiliation: PrismaPersonAffiliation,
    status: PrismaPersonMembershipStatus | null | undefined,
  ): PersonMembershipStatus {
    if (status) {
      return PersonMembershipStatus[status];
    }
    return affiliation === PrismaPersonAffiliation.VISITOR
      ? PersonMembershipStatus.VISITOR
      : PersonMembershipStatus.ATTENDEE;
  }

  private toSharedMaritalStatus(
    status: PrismaPersonMaritalStatus | null | undefined,
  ): PersonMaritalStatus | null {
    return status ? PersonMaritalStatus[status] : null;
  }

  private toSharedFamilyRole(role: PrismaFamilyMemberRole): FamilyMemberRole {
    return FamilyMemberRole[role];
  }

  private toSharedRole(role: PrismaChurchRole): ChurchRole {
    return ChurchRole[role];
  }

  private toPersonFamilySummary(
    membership: PersonWithRelations['familyMembership'],
  ): PersonFamilySummaryDto | null {
    if (!membership?.family) {
      return null;
    }
    return {
      id: membership.family.id,
      name: membership.family.name,
      role: this.toSharedFamilyRole(membership.role),
    };
  }

  private toFamilyMemberDto(member: FamilyMemberWithPerson): FamilyMemberDto {
    return {
      id: member.id,
      familyId: member.familyId,
      personId: member.personId,
      role: this.toSharedFamilyRole(member.role),
      person: this.toGuardianLinkPersonSummary(member.person),
      createdAt: member.createdAt.toISOString(),
      updatedAt: member.updatedAt.toISOString(),
    };
  }

  private toFamilyDto(family: FamilyWithMembers): FamilyDto {
    const sortedMembers = [...family.members]
      .sort((a, b) => {
        const roleDiff =
          FAMILY_ROLE_ORDER[this.toSharedFamilyRole(a.role)] -
          FAMILY_ROLE_ORDER[this.toSharedFamilyRole(b.role)];
        if (roleDiff !== 0) {
          return roleDiff;
        }
        return a.person.fullName.localeCompare(b.person.fullName, 'pt-BR');
      })
      .map((member) => this.toFamilyMemberDto(member));

    return {
      id: family.id,
      churchId: family.churchId,
      name: family.name,
      notes: family.notes ?? null,
      members: sortedMembers,
      createdAt: family.createdAt.toISOString(),
      updatedAt: family.updatedAt.toISOString(),
    };
  }

  private toPersonDto(person: PersonWithRelations): PersonDto {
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

  private toMyPersonProfileDto(
    person: PersonWithFamilyMembership,
    family: MyFamilySummaryDto | null,
  ): MyPersonProfileDto {
    if (!person.userId) {
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        'Pessoa sem vínculo de usuário para perfil próprio.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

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
      addressState: (person.addressState?.trim() || null) as MyPersonProfileDto['addressState'],
      emergencyContactName: person.emergencyContactName ?? null,
      emergencyContactPhone: person.emergencyContactPhone ?? null,
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
      family,
    };
  }

  private toPersonSummary(person: Person): PersonSummary {
    return {
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      affiliation: this.toSharedAffiliation(person.affiliation),
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
    };
  }

  private toGuardianLinkPersonSummary(person: Person): GuardianLinkPersonSummaryDto {
    return {
      id: person.id,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: this.toSharedGender(person.gender),
      birthDate: this.formatUtcDateToIso(person.birthDate),
      phone: person.phone,
      affiliation: this.toSharedAffiliation(person.affiliation),
      isActive: person.isActive,
    };
  }

  private toPersonGuardianDto(link: GuardianLinkWithPeople): PersonGuardianDto {
    return {
      id: link.id,
      churchId: link.churchId,
      dependentPersonId: link.dependentPersonId,
      guardianPersonId: link.guardianPersonId,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      notes: link.notes,
      dependent: this.toGuardianLinkPersonSummary(link.dependentPerson),
      guardian: this.toGuardianLinkPersonSummary(link.guardianPerson),
      createdAt: link.createdAt.toISOString(),
      updatedAt: link.updatedAt.toISOString(),
    };
  }

  private toPersonGuardianSummary(link: GuardianLinkWithPeople): PersonGuardianSummary {
    return {
      id: link.id,
      churchId: link.churchId,
      dependentPersonId: link.dependentPersonId,
      guardianPersonId: link.guardianPersonId,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      dependent: this.toGuardianLinkPersonSummary(link.dependentPerson),
      guardian: this.toGuardianLinkPersonSummary(link.guardianPerson),
    };
  }

  private toMyDependentGuardianDto(link: GuardianLinkWithGuardian): MyDependentGuardianDto {
    return {
      linkId: link.id,
      guardianPersonId: link.guardianPersonId,
      fullName: link.guardianPerson.fullName,
      displayName: link.guardianPerson.displayName,
      phone: link.guardianPerson.phone,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
    };
  }

  private toMyDependentDto(
    link: PersonGuardian,
    dependent: Person,
    coGuardians: GuardianLinkWithGuardian[],
  ): MyDependentDto {
    return {
      linkId: link.id,
      dependentPersonId: dependent.id,
      fullName: dependent.fullName,
      displayName: dependent.displayName,
      birthDate: this.formatUtcDateToIso(dependent.birthDate),
      gender: this.toSharedGender(dependent.gender),
      affiliation: this.toSharedAffiliation(dependent.affiliation),
      isActive: dependent.isActive,
      relationship: this.toSharedRelationship(link.relationship),
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      coGuardians: coGuardians.map((item) => this.toMyDependentGuardianDto(item)),
    };
  }
}
