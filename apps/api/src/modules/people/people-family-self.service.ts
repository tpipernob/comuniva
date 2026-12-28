import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  FamilyInvitationKind,
  FamilyInvitationStatus,
  FamilyMemberRole,
  GuardianRelationship,
  DependentLinkRequestStatus,
  buildDefaultFamilyName,
  isLikelySamePersonName,
  normalizeFamilyInviteCode,
  type AcceptFamilyInvitationResponseDto,
  type ApproveDependentLinkRequestResponseDto,
  type ApproveMyDependentLinkRequestInput,
  type CreateDependentLinkRequestResponseDto,
  type CreateFamilyInvitationInput,
  type CreateMyDependentLinkRequestInput,
  type CreateMyFamilyInput,
  type DependentLinkRequestDto,
  type FamilyInvitationCodePreviewDto,
  type FamilyInvitationDto,
  type FamilyInviteCandidatesQuery,
  type MyFamilyHubResponseDto,
  type MyFamilyWithRoleDto,
  type MySentDependentLinkRequestDto,
  type PendingDependentLinkRequestsResponseDto,
  type PersonGender,
  type PersonGuardianDto,
  type RelationshipCandidatesResponseDto,
  type UpdateMyFamilyInput,
} from '@comuniva/shared';
import {
  DependentLinkRequestStatus as PrismaDependentLinkRequestStatus,
  FamilyInvitationKind as PrismaFamilyInvitationKind,
  FamilyInvitationStatus as PrismaFamilyInvitationStatus,
  FamilyMemberRole as PrismaFamilyMemberRole,
  GuardianRelationship as PrismaGuardianRelationship,
  Prisma,
  type DependentLinkRequest,
  type Family,
  type FamilyInvitation,
  type FamilyMember,
  type Person,
  type PersonGuardian,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';

const MAX_SPOUSES_PER_FAMILY = 2;
const INVITE_TTL_DAYS = 7;
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 8;

const FAMILY_ROLE_ORDER: Record<FamilyMemberRole, number> = {
  [FamilyMemberRole.SPOUSE]: 0,
  [FamilyMemberRole.RESPONSIBLE]: 1,
  [FamilyMemberRole.CHILD]: 2,
  [FamilyMemberRole.OTHER]: 3,
};

type TxClient = Prisma.TransactionClient;

type InvitationWithRelations = FamilyInvitation & {
  family: Family | null;
  dependentPerson: Person | null;
  inviterPerson: Person;
  inviteePerson: Person | null;
};

type LinkRequestWithRelations = DependentLinkRequest & {
  dependentPerson: Person & {
    guardianLinks: Array<{ guardianPerson: { userId: string | null; isActive: boolean } }>;
  };
  requesterPerson: Person;
};

type GuardianLinkWithPeople = PersonGuardian & {
  dependentPerson: Person;
  guardianPerson: Person;
};

type FamilyWithMembers = Family & {
  members: Array<FamilyMember & { person: Person }>;
};

@Injectable()
export class PeopleFamilySelfService {
  constructor(private readonly prisma: PrismaService) {}

  // --- Pure transactional helpers shared with PeopleService.createMyDependent ---

  async syncFamilyGuardiansTx(tx: TxClient, churchId: string, familyId: string): Promise<void> {
    const members = await tx.familyMember.findMany({
      where: { churchId, familyId },
      select: { personId: true, role: true },
    });

    const adults = members.filter(
      (m) =>
        m.role === PrismaFamilyMemberRole.SPOUSE || m.role === PrismaFamilyMemberRole.RESPONSIBLE,
    );
    const children = members.filter((m) => m.role === PrismaFamilyMemberRole.CHILD);

    if (adults.length === 0 || children.length === 0) {
      return;
    }

    const data: Prisma.PersonGuardianCreateManyInput[] = [];
    for (const child of children) {
      for (const adult of adults) {
        if (child.personId === adult.personId) {
          continue;
        }
        data.push({
          churchId,
          dependentPersonId: child.personId,
          guardianPersonId: adult.personId,
          relationship: PrismaGuardianRelationship.PARENT,
          isPrimary: true,
          canPickup: true,
          notes: null,
        });
      }
    }

    if (data.length > 0) {
      await tx.personGuardian.createMany({
        data,
        skipDuplicates: true,
      });
    }
  }

  async attachUngroupedDependentsToFamilyTx(
    tx: TxClient,
    churchId: string,
    familyId: string,
    guardianPersonId: string,
  ): Promise<void> {
    const ungroupedLinks = await tx.personGuardian.findMany({
      where: {
        churchId,
        guardianPersonId,
        dependentPerson: {
          isActive: true,
          familyMembership: { is: null },
        },
      },
      select: { dependentPersonId: true },
    });

    if (ungroupedLinks.length === 0) {
      return;
    }

    await tx.familyMember.createMany({
      data: ungroupedLinks.map((link) => ({
        churchId,
        familyId,
        personId: link.dependentPersonId,
        role: PrismaFamilyMemberRole.CHILD,
      })),
      skipDuplicates: true,
    });
  }

  async ensureFamilyForPersonTx(
    tx: TxClient,
    churchId: string,
    actorPerson: Pick<Person, 'id' | 'fullName'>,
    preferredRole: PrismaFamilyMemberRole = PrismaFamilyMemberRole.RESPONSIBLE,
  ): Promise<{ familyId: string; role: PrismaFamilyMemberRole; created: boolean }> {
    const existing = await tx.familyMember.findFirst({
      where: { churchId, personId: actorPerson.id },
      select: { familyId: true, role: true },
    });

    if (existing) {
      return { familyId: existing.familyId, role: existing.role, created: false };
    }

    const family = await tx.family.create({
      data: {
        churchId,
        name: buildDefaultFamilyName(actorPerson.fullName),
        notes: null,
      },
    });

    await tx.familyMember.create({
      data: {
        churchId,
        familyId: family.id,
        personId: actorPerson.id,
        role: preferredRole,
      },
    });

    await this.attachUngroupedDependentsToFamilyTx(tx, churchId, family.id, actorPerson.id);

    return { familyId: family.id, role: preferredRole, created: true };
  }

  async joinOrMergeIntoFamilyTx(
    tx: TxClient,
    churchId: string,
    joiningPerson: Pick<Person, 'id'>,
    targetFamilyId: string,
    targetRole: PrismaFamilyMemberRole,
  ): Promise<{ mergedFromPreviousFamily: boolean }> {
    const existingMembership = await tx.familyMember.findFirst({
      where: { churchId, personId: joiningPerson.id },
      select: { id: true, familyId: true },
    });

    if (existingMembership?.familyId === targetFamilyId) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Você já faz parte desta família.',
        HttpStatus.CONFLICT,
      );
    }

    const targetMembers = await tx.familyMember.findMany({
      where: { churchId, familyId: targetFamilyId },
      select: { personId: true, role: true },
    });

    if (targetRole === PrismaFamilyMemberRole.SPOUSE) {
      const spouseCount = targetMembers.filter(
        (m) => m.role === PrismaFamilyMemberRole.SPOUSE,
      ).length;
      if (spouseCount >= MAX_SPOUSES_PER_FAMILY) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Esta família já possui 2 integrantes com papel de cônjuge.',
          HttpStatus.CONFLICT,
        );
      }
    }

    let mergedFromPreviousFamily = false;
    let oldChildrenIds: string[] = [];

    if (existingMembership) {
      const oldMembers = await tx.familyMember.findMany({
        where: { churchId, familyId: existingMembership.familyId },
        select: { personId: true, role: true },
      });

      const otherAdults = oldMembers.filter(
        (m) => m.personId !== joiningPerson.id && m.role !== PrismaFamilyMemberRole.CHILD,
      );

      if (otherAdults.length > 0) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Você já pertence a outra família com outros adultos. Saia da família anterior antes de entrar nesta.',
          HttpStatus.CONFLICT,
        );
      }

      oldChildrenIds = oldMembers
        .filter((m) => m.personId !== joiningPerson.id && m.role === PrismaFamilyMemberRole.CHILD)
        .map((m) => m.personId);

      await tx.familyInvitation.updateMany({
        where: {
          churchId,
          familyId: existingMembership.familyId,
          status: PrismaFamilyInvitationStatus.PENDING,
        },
        data: { status: PrismaFamilyInvitationStatus.CANCELLED },
      });

      await tx.family.delete({
        where: { id: existingMembership.familyId },
      });

      mergedFromPreviousFamily = true;
    }

    await tx.familyMember.create({
      data: {
        churchId,
        familyId: targetFamilyId,
        personId: joiningPerson.id,
        role: targetRole,
      },
    });

    if (oldChildrenIds.length > 0) {
      await tx.familyMember.createMany({
        data: oldChildrenIds.map((childPersonId) => ({
          churchId,
          familyId: targetFamilyId,
          personId: childPersonId,
          role: PrismaFamilyMemberRole.CHILD,
        })),
        skipDuplicates: true,
      });
    }

    await this.attachUngroupedDependentsToFamilyTx(tx, churchId, targetFamilyId, joiningPerson.id);

    if (
      targetRole === PrismaFamilyMemberRole.SPOUSE ||
      targetRole === PrismaFamilyMemberRole.RESPONSIBLE
    ) {
      await this.syncFamilyGuardiansTx(tx, churchId, targetFamilyId);
    }

    return { mergedFromPreviousFamily };
  }

  // --- Self-service hub & family CRUD ---

  async getMyFamilyHub(
    actor: AuthenticatedContext,
    actorPerson: Person | null,
  ): Promise<MyFamilyHubResponseDto> {
    if (!actorPerson) {
      return {
        family: null,
        pendingInvitationsReceived: [],
        pendingInvitationsSent: [],
        pendingLinkRequestsReceived: [],
        pendingLinkRequestsSent: [],
      };
    }

    if (!actorPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Seu cadastro de pessoa está inativo. Procure a liderança.',
        HttpStatus.FORBIDDEN,
      );
    }

    const now = new Date();

    const [membership, receivedInvites, sentInvites, myPrimaryGuardianLinks, sentRequests] =
      await Promise.all([
        this.prisma.familyMember.findFirst({
          where: { churchId: actor.churchId, personId: actorPerson.id },
          include: {
            family: {
              include: { members: { include: { person: true } } },
            },
          },
        }),
        this.prisma.familyInvitation.findMany({
          where: {
            churchId: actor.churchId,
            inviteePersonId: actorPerson.id,
            status: PrismaFamilyInvitationStatus.PENDING,
            expiresAt: { gt: now },
          },
          include: {
            family: true,
            dependentPerson: true,
            inviterPerson: true,
            inviteePerson: true,
          },
          orderBy: [{ createdAt: 'desc' }],
        }),
        this.prisma.familyInvitation.findMany({
          where: {
            churchId: actor.churchId,
            inviterPersonId: actorPerson.id,
            status: PrismaFamilyInvitationStatus.PENDING,
            expiresAt: { gt: now },
          },
          include: {
            family: true,
            dependentPerson: true,
            inviterPerson: true,
            inviteePerson: true,
          },
          orderBy: [{ createdAt: 'desc' }],
        }),
        this.prisma.personGuardian.findMany({
          where: {
            churchId: actor.churchId,
            guardianPersonId: actorPerson.id,
            OR: [{ isPrimary: true }, { relationship: PrismaGuardianRelationship.PARENT }],
          },
          select: { dependentPersonId: true },
        }),
        this.prisma.dependentLinkRequest.findMany({
          where: {
            churchId: actor.churchId,
            requesterPersonId: actorPerson.id,
            status: PrismaDependentLinkRequestStatus.PENDING,
          },
          orderBy: [{ createdAt: 'desc' }],
        }),
      ]);

    const dependentIdsForApproval = myPrimaryGuardianLinks.map((l) => l.dependentPersonId);
    const receivedRequests =
      dependentIdsForApproval.length > 0
        ? await this.prisma.dependentLinkRequest.findMany({
            where: {
              churchId: actor.churchId,
              dependentPersonId: { in: dependentIdsForApproval },
              status: PrismaDependentLinkRequestStatus.PENDING,
            },
            include: {
              dependentPerson: {
                include: {
                  guardianLinks: {
                    where: { churchId: actor.churchId },
                    select: {
                      guardianPerson: { select: { userId: true, isActive: true } },
                    },
                  },
                },
              },
              requesterPerson: true,
            },
            orderBy: [{ createdAt: 'desc' }],
          })
        : [];

    const family: MyFamilyWithRoleDto | null = membership
      ? this.toMyFamilyWithRoleDto(membership.family, membership.role)
      : null;

    return {
      family,
      pendingInvitationsReceived: receivedInvites.map((inv) => this.toInvitationDto(inv)),
      pendingInvitationsSent: sentInvites.map((inv) => this.toInvitationDto(inv)),
      pendingLinkRequestsReceived: receivedRequests.map((req) => this.toLinkRequestDto(req)),
      pendingLinkRequestsSent: sentRequests.map((req) => this.toMySentLinkRequestDto(req)),
    };
  }

  async createMyFamily(
    actor: AuthenticatedContext,
    actorPerson: Person,
    input: CreateMyFamilyInput,
  ): Promise<MyFamilyWithRoleDto> {
    const existing = await this.prisma.familyMember.findFirst({
      where: { churchId: actor.churchId, personId: actorPerson.id },
      select: { id: true },
    });

    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Você já faz parte de uma família nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    const familyName = input.name?.trim() || buildDefaultFamilyName(actorPerson.fullName);
    const role = input.role
      ? PrismaFamilyMemberRole[input.role]
      : PrismaFamilyMemberRole.RESPONSIBLE;

    const createdFamily = await this.prisma.$transaction(async (tx) => {
      const family = await tx.family.create({
        data: {
          churchId: actor.churchId,
          name: familyName,
          notes: null,
        },
      });

      await tx.familyMember.create({
        data: {
          churchId: actor.churchId,
          familyId: family.id,
          personId: actorPerson.id,
          role,
        },
      });

      await this.attachUngroupedDependentsToFamilyTx(tx, actor.churchId, family.id, actorPerson.id);

      return tx.family.findFirstOrThrow({
        where: { id: family.id, churchId: actor.churchId },
        include: { members: { include: { person: true } } },
      });
    });

    return this.toMyFamilyWithRoleDto(createdFamily, role);
  }

  async updateMyFamily(
    actor: AuthenticatedContext,
    actorPerson: Person,
    input: UpdateMyFamilyInput,
  ): Promise<MyFamilyWithRoleDto> {
    const membership = await this.prisma.familyMember.findFirst({
      where: { churchId: actor.churchId, personId: actorPerson.id },
      select: { familyId: true, role: true },
    });

    if (!membership) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Você ainda não faz parte de uma família.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (
      membership.role !== PrismaFamilyMemberRole.SPOUSE &&
      membership.role !== PrismaFamilyMemberRole.RESPONSIBLE
    ) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas cônjuges ou responsáveis podem editar o nome da família.',
        HttpStatus.FORBIDDEN,
      );
    }

    const updated = await this.prisma.family.update({
      where: { id: membership.familyId },
      data: { name: input.name },
      include: { members: { include: { person: true } } },
    });

    return this.toMyFamilyWithRoleDto(updated, membership.role);
  }

  async leaveMyFamily(actor: AuthenticatedContext, actorPerson: Person): Promise<void> {
    const membership = await this.prisma.familyMember.findFirst({
      where: { churchId: actor.churchId, personId: actorPerson.id },
      select: { id: true, familyId: true },
    });

    if (!membership) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Você não faz parte de nenhuma família.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.familyInvitation.updateMany({
        where: {
          churchId: actor.churchId,
          familyId: membership.familyId,
          inviterPersonId: actorPerson.id,
          status: PrismaFamilyInvitationStatus.PENDING,
        },
        data: { status: PrismaFamilyInvitationStatus.CANCELLED },
      });

      await tx.familyMember.delete({ where: { id: membership.id } });

      const remaining = await tx.familyMember.count({
        where: { churchId: actor.churchId, familyId: membership.familyId },
      });

      if (remaining === 0) {
        await tx.family.delete({ where: { id: membership.familyId } });
      }
    });
  }

  // --- Invite candidates (minimal privacy-safe search) ---

  async searchInviteCandidates(
    actor: AuthenticatedContext,
    actorPerson: Person,
    query: FamilyInviteCandidatesQuery,
  ): Promise<RelationshipCandidatesResponseDto> {
    const excludedIds = new Set<string>([actorPerson.id]);

    if (query.scope === 'family') {
      const myMembership = await this.prisma.familyMember.findFirst({
        where: { churchId: actor.churchId, personId: actorPerson.id },
        select: { familyId: true },
      });

      if (myMembership) {
        const familyMembers = await this.prisma.familyMember.findMany({
          where: { churchId: actor.churchId, familyId: myMembership.familyId },
          select: { personId: true },
        });
        for (const m of familyMembers) {
          excludedIds.add(m.personId);
        }
      }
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
      select: { id: true, fullName: true, displayName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 15,
    });

    return { data: candidates };
  }

  // --- Invitations (in-app & 7-day single-use code/link) ---

  async createInvitation(
    actor: AuthenticatedContext,
    actorPerson: Person,
    input: CreateFamilyInvitationInput,
  ): Promise<FamilyInvitationDto> {
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
    const code = input.generateCode ? await this.generateUniqueCode() : null;

    if (input.inviteePersonId) {
      if (input.inviteePersonId === actorPerson.id) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Você não pode convidar a si mesmo.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      const invitee = await this.prisma.person.findFirst({
        where: { id: input.inviteePersonId, churchId: actor.churchId, isActive: true },
        select: { id: true },
      });

      if (!invitee) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Pessoa não encontrada nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }
    }

    if (input.kind === FamilyInvitationKind.FAMILY_MEMBER) {
      const targetRole = PrismaFamilyMemberRole[input.familyRole];
      const preferredOwnRole =
        targetRole === PrismaFamilyMemberRole.SPOUSE
          ? PrismaFamilyMemberRole.SPOUSE
          : PrismaFamilyMemberRole.RESPONSIBLE;

      try {
        const created = await this.prisma.$transaction(async (tx) => {
          const { familyId, role: inviterRole } = await this.ensureFamilyForPersonTx(
            tx,
            actor.churchId,
            actorPerson,
            preferredOwnRole,
          );

          if (
            inviterRole !== PrismaFamilyMemberRole.SPOUSE &&
            inviterRole !== PrismaFamilyMemberRole.RESPONSIBLE
          ) {
            throw new AppException(
              ErrorCode.FORBIDDEN,
              'Apenas cônjuges ou responsáveis podem convidar pessoas para a família.',
              HttpStatus.FORBIDDEN,
            );
          }

          if (targetRole === PrismaFamilyMemberRole.SPOUSE) {
            const spouseCount = await tx.familyMember.count({
              where: {
                churchId: actor.churchId,
                familyId,
                role: PrismaFamilyMemberRole.SPOUSE,
              },
            });
            if (spouseCount >= MAX_SPOUSES_PER_FAMILY) {
              throw new AppException(
                ErrorCode.CONFLICT,
                'Esta família já possui 2 integrantes com papel de cônjuge.',
                HttpStatus.CONFLICT,
              );
            }
          }

          if (input.inviteePersonId) {
            const alreadyMember = await tx.familyMember.findFirst({
              where: {
                churchId: actor.churchId,
                familyId,
                personId: input.inviteePersonId,
              },
              select: { id: true },
            });
            if (alreadyMember) {
              throw new AppException(
                ErrorCode.CONFLICT,
                'Esta pessoa já faz parte da sua família.',
                HttpStatus.CONFLICT,
              );
            }
          }

          return tx.familyInvitation.create({
            data: {
              churchId: actor.churchId,
              kind: PrismaFamilyInvitationKind.FAMILY_MEMBER,
              familyId,
              dependentPersonId: null,
              inviterPersonId: actorPerson.id,
              inviteePersonId: input.inviteePersonId ?? null,
              familyRole: targetRole,
              guardianRelationship: null,
              canPickup: true,
              code,
              status: PrismaFamilyInvitationStatus.PENDING,
              expiresAt,
            },
            include: {
              family: true,
              dependentPerson: true,
              inviterPerson: true,
              inviteePerson: true,
            },
          });
        });

        return this.toInvitationDto(created);
      } catch (error) {
        if (this.isUniqueConstraintError(error)) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Já existe um convite pendente para esta pessoa.',
            HttpStatus.CONFLICT,
          );
        }
        throw error;
      }
    }

    // EXTERNAL_GUARDIAN
    const primaryLink = await this.prisma.personGuardian.findFirst({
      where: {
        churchId: actor.churchId,
        dependentPersonId: input.dependentPersonId,
        guardianPersonId: actorPerson.id,
        isPrimary: true,
      },
      include: { dependentPerson: true },
    });

    if (!primaryLink || !primaryLink.dependentPerson.isActive) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas responsáveis principais podem autorizar outro responsável para esta criança.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (input.inviteePersonId) {
      const existingGuardian = await this.prisma.personGuardian.findFirst({
        where: {
          churchId: actor.churchId,
          dependentPersonId: input.dependentPersonId,
          guardianPersonId: input.inviteePersonId,
        },
        select: { id: true },
      });

      if (existingGuardian) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Esta pessoa já é responsável por esta criança.',
          HttpStatus.CONFLICT,
        );
      }
    }

    try {
      const created = await this.prisma.familyInvitation.create({
        data: {
          churchId: actor.churchId,
          kind: PrismaFamilyInvitationKind.EXTERNAL_GUARDIAN,
          familyId: null,
          dependentPersonId: input.dependentPersonId,
          inviterPersonId: actorPerson.id,
          inviteePersonId: input.inviteePersonId ?? null,
          familyRole: null,
          guardianRelationship: PrismaGuardianRelationship[input.guardianRelationship],
          canPickup: input.canPickup ?? true,
          code,
          status: PrismaFamilyInvitationStatus.PENDING,
          expiresAt,
        },
        include: {
          family: true,
          dependentPerson: true,
          inviterPerson: true,
          inviteePerson: true,
        },
      });

      return this.toInvitationDto(created);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe um convite pendente para esta pessoa.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async previewInvitationByCode(
    actor: AuthenticatedContext,
    actorPerson: Person,
    rawCode: string,
  ): Promise<FamilyInvitationCodePreviewDto> {
    const code = normalizeFamilyInviteCode(rawCode);
    const invitation = await this.prisma.familyInvitation.findFirst({
      where: {
        churchId: actor.churchId,
        code,
        status: PrismaFamilyInvitationStatus.PENDING,
      },
      include: {
        family: true,
        dependentPerson: true,
        inviterPerson: true,
        inviteePerson: true,
      },
    });

    if (!invitation || invitation.expiresAt <= new Date()) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Convite não encontrado, já utilizado ou expirado.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (invitation.inviterPersonId === actorPerson.id) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Você não pode aceitar um convite criado por você mesmo.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    let willMergeSoloFamily = false;
    let soloFamilyChildrenCount = 0;
    let blockedByExistingFamilyWithOtherAdult = false;

    if (invitation.kind === PrismaFamilyInvitationKind.FAMILY_MEMBER) {
      const myMembership = await this.prisma.familyMember.findFirst({
        where: { churchId: actor.churchId, personId: actorPerson.id },
        select: { familyId: true },
      });

      if (myMembership && myMembership.familyId !== invitation.familyId) {
        const oldMembers = await this.prisma.familyMember.findMany({
          where: { churchId: actor.churchId, familyId: myMembership.familyId },
          select: { personId: true, role: true },
        });
        const otherAdults = oldMembers.filter(
          (m) => m.personId !== actorPerson.id && m.role !== PrismaFamilyMemberRole.CHILD,
        );
        if (otherAdults.length > 0) {
          blockedByExistingFamilyWithOtherAdult = true;
        } else {
          willMergeSoloFamily = true;
          soloFamilyChildrenCount = oldMembers.filter(
            (m) => m.personId !== actorPerson.id && m.role === PrismaFamilyMemberRole.CHILD,
          ).length;
        }
      }
    }

    return {
      id: invitation.id,
      kind: FamilyInvitationKind[invitation.kind],
      familyName: invitation.family?.name ?? null,
      familyRole: invitation.familyRole ? FamilyMemberRole[invitation.familyRole] : null,
      dependentName: invitation.dependentPerson?.fullName ?? null,
      guardianRelationship: invitation.guardianRelationship
        ? GuardianRelationship[invitation.guardianRelationship]
        : null,
      canPickup: invitation.canPickup,
      inviterName: invitation.inviterPerson.fullName,
      expiresAt: invitation.expiresAt.toISOString(),
      willMergeSoloFamily,
      soloFamilyChildrenCount,
      blockedByExistingFamilyWithOtherAdult,
    };
  }

  async acceptInvitationById(
    actor: AuthenticatedContext,
    actorPerson: Person,
    invitationId: string,
  ): Promise<AcceptFamilyInvitationResponseDto> {
    const invitation = await this.prisma.familyInvitation.findFirst({
      where: {
        id: invitationId,
        churchId: actor.churchId,
        inviteePersonId: actorPerson.id,
      },
      include: {
        family: true,
        dependentPerson: true,
        inviterPerson: true,
        inviteePerson: true,
      },
    });

    if (!invitation) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Convite não encontrado.', HttpStatus.NOT_FOUND);
    }

    return this.executeAcceptInvitation(actor.churchId, actorPerson, invitation);
  }

  async acceptInvitationByCode(
    actor: AuthenticatedContext,
    actorPerson: Person,
    rawCode: string,
  ): Promise<AcceptFamilyInvitationResponseDto> {
    const code = normalizeFamilyInviteCode(rawCode);
    const invitation = await this.prisma.familyInvitation.findFirst({
      where: {
        churchId: actor.churchId,
        code,
      },
      include: {
        family: true,
        dependentPerson: true,
        inviterPerson: true,
        inviteePerson: true,
      },
    });

    if (!invitation) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Convite não encontrado.', HttpStatus.NOT_FOUND);
    }

    return this.executeAcceptInvitation(actor.churchId, actorPerson, invitation);
  }

  private async executeAcceptInvitation(
    churchId: string,
    actorPerson: Person,
    invitation: InvitationWithRelations,
  ): Promise<AcceptFamilyInvitationResponseDto> {
    if (
      invitation.status !== PrismaFamilyInvitationStatus.PENDING ||
      invitation.expiresAt <= new Date()
    ) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este convite já foi utilizado, cancelado ou expirou.',
        HttpStatus.CONFLICT,
      );
    }

    if (invitation.inviterPersonId === actorPerson.id) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Você não pode aceitar um convite criado por você mesmo.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      let mergedFromPreviousFamily = false;
      let familyDto: MyFamilyWithRoleDto | null = null;

      if (invitation.kind === PrismaFamilyInvitationKind.FAMILY_MEMBER) {
        if (!invitation.familyId || !invitation.familyRole) {
          throw new AppException(
            ErrorCode.INTERNAL_ERROR,
            'Convite de família inválido.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        const joinResult = await this.joinOrMergeIntoFamilyTx(
          tx,
          churchId,
          actorPerson,
          invitation.familyId,
          invitation.familyRole,
        );
        mergedFromPreviousFamily = joinResult.mergedFromPreviousFamily;

        const updatedFamily = await tx.family.findFirst({
          where: { id: invitation.familyId, churchId },
          include: { members: { include: { person: true } } },
        });
        if (updatedFamily) {
          familyDto = this.toMyFamilyWithRoleDto(updatedFamily, invitation.familyRole);
        }
      } else {
        if (!invitation.dependentPersonId || !invitation.guardianRelationship) {
          throw new AppException(
            ErrorCode.INTERNAL_ERROR,
            'Convite de responsável inválido.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        await tx.personGuardian.createMany({
          data: [
            {
              churchId,
              dependentPersonId: invitation.dependentPersonId,
              guardianPersonId: actorPerson.id,
              relationship: invitation.guardianRelationship,
              isPrimary: false,
              canPickup: invitation.canPickup,
              notes: null,
            },
          ],
          skipDuplicates: true,
        });
      }

      const updatedInvitation = await tx.familyInvitation.update({
        where: { id: invitation.id },
        data: {
          status: PrismaFamilyInvitationStatus.ACCEPTED,
          acceptedByPersonId: actorPerson.id,
          respondedAt: new Date(),
        },
        include: {
          family: true,
          dependentPerson: true,
          inviterPerson: true,
          inviteePerson: true,
        },
      });

      return { updatedInvitation, familyDto, mergedFromPreviousFamily };
    });

    return {
      invitation: this.toInvitationDto(result.updatedInvitation),
      family: result.familyDto,
      mergedFromPreviousFamily: result.mergedFromPreviousFamily,
    };
  }

  async declineInvitation(
    actor: AuthenticatedContext,
    actorPerson: Person,
    invitationId: string,
  ): Promise<void> {
    const updated = await this.prisma.familyInvitation.updateMany({
      where: {
        id: invitationId,
        churchId: actor.churchId,
        inviteePersonId: actorPerson.id,
        status: PrismaFamilyInvitationStatus.PENDING,
      },
      data: {
        status: PrismaFamilyInvitationStatus.DECLINED,
        respondedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Convite pendente não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  async cancelInvitation(
    actor: AuthenticatedContext,
    actorPerson: Person,
    invitationId: string,
  ): Promise<void> {
    const updated = await this.prisma.familyInvitation.updateMany({
      where: {
        id: invitationId,
        churchId: actor.churchId,
        inviterPersonId: actorPerson.id,
        status: PrismaFamilyInvitationStatus.PENDING,
      },
      data: {
        status: PrismaFamilyInvitationStatus.CANCELLED,
        respondedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Convite pendente não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  // --- Revoke external guardian (never another PARENT) ---

  async revokeMyDependentExternalGuardian(
    actor: AuthenticatedContext,
    actorPerson: Person,
    dependentId: string,
    linkId: string,
  ): Promise<void> {
    const [actorLink, targetLink] = await Promise.all([
      this.prisma.personGuardian.findFirst({
        where: {
          churchId: actor.churchId,
          dependentPersonId: dependentId,
          guardianPersonId: actorPerson.id,
          isPrimary: true,
        },
        select: { id: true },
      }),
      this.prisma.personGuardian.findFirst({
        where: {
          id: linkId,
          churchId: actor.churchId,
          dependentPersonId: dependentId,
        },
        select: { id: true, guardianPersonId: true, relationship: true },
      }),
    ]);

    if (!actorLink) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Apenas responsáveis principais podem revogar responsáveis externos.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (!targetLink) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Vínculo de responsável não encontrado.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (
      targetLink.guardianPersonId === actorPerson.id ||
      targetLink.relationship === PrismaGuardianRelationship.PARENT
    ) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Não é possível revogar o vínculo de outro pai/mãe por aqui. Procure a liderança da igreja.',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.personGuardian.delete({
      where: { id: targetLink.id },
    });
  }

  // --- Dependent link requests (duplicate child privacy-preserving flow) ---

  async createMyDependentLinkRequest(
    actor: AuthenticatedContext,
    actorPerson: Person,
    input: CreateMyDependentLinkRequestInput,
  ): Promise<CreateDependentLinkRequestResponseDto> {
    const parsedBirthDate = this.parseDateOnlyToUtc(input.birthDate);
    const relationship = input.relationship
      ? PrismaGuardianRelationship[input.relationship]
      : PrismaGuardianRelationship.PARENT;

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

    const matches = candidates.filter(
      (candidate) =>
        candidate.id !== actorPerson.id &&
        candidate.guardianLinks.length === 0 &&
        isLikelySamePersonName(candidate.fullName, input.fullName),
    );

    if (matches.length === 0) {
      return {
        createdCount: 0,
        message:
          'Solicitação registrada. Se houver um cadastro correspondente, o responsável ou a liderança fará a verificação.',
      };
    }

    let createdCount = 0;
    for (const match of matches) {
      try {
        await this.prisma.dependentLinkRequest.create({
          data: {
            churchId: actor.churchId,
            dependentPersonId: match.id,
            requesterPersonId: actorPerson.id,
            requestedChildName: input.fullName,
            relationship,
            status: PrismaDependentLinkRequestStatus.PENDING,
          },
        });
        createdCount += 1;
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
      }
    }

    return {
      createdCount,
      message:
        'Solicitação enviada! Assim que o outro responsável (ou a liderança) aprovar, a criança aparecerá na sua família.',
    };
  }

  async approveMyDependentLinkRequest(
    actor: AuthenticatedContext,
    actorPerson: Person,
    requestId: string,
    input: ApproveMyDependentLinkRequestInput,
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    const request = await this.prisma.dependentLinkRequest.findFirst({
      where: {
        id: requestId,
        churchId: actor.churchId,
        status: PrismaDependentLinkRequestStatus.PENDING,
      },
      include: {
        dependentPerson: {
          include: {
            guardianLinks: {
              where: { churchId: actor.churchId },
              select: {
                guardianPersonId: true,
                isPrimary: true,
                relationship: true,
                guardianPerson: { select: { userId: true, isActive: true } },
              },
            },
          },
        },
        requesterPerson: true,
      },
    });

    if (!request) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Solicitação de vínculo não encontrada ou já respondida.',
        HttpStatus.NOT_FOUND,
      );
    }

    const canApprove = request.dependentPerson.guardianLinks.some(
      (link) =>
        link.guardianPersonId === actorPerson.id &&
        (link.isPrimary || link.relationship === PrismaGuardianRelationship.PARENT),
    );

    if (!canApprove) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não tem permissão para aprovar esta solicitação.',
        HttpStatus.FORBIDDEN,
      );
    }

    return this.executeApproveLinkRequest(actor.churchId, request, {
      resolvedByPersonId: actorPerson.id,
      resolvedByUserId: actor.userId,
      alsoAddToMyFamily: Boolean(input.alsoAddToMyFamily),
      approverPerson: actorPerson,
      familyRole: input.familyRole
        ? PrismaFamilyMemberRole[input.familyRole]
        : PrismaFamilyMemberRole.SPOUSE,
    });
  }

  async rejectMyDependentLinkRequest(
    actor: AuthenticatedContext,
    actorPerson: Person,
    requestId: string,
  ): Promise<void> {
    const request = await this.prisma.dependentLinkRequest.findFirst({
      where: {
        id: requestId,
        churchId: actor.churchId,
        status: PrismaDependentLinkRequestStatus.PENDING,
      },
      include: {
        dependentPerson: {
          include: {
            guardianLinks: {
              where: {
                churchId: actor.churchId,
                guardianPersonId: actorPerson.id,
                OR: [{ isPrimary: true }, { relationship: PrismaGuardianRelationship.PARENT }],
              },
              select: { id: true },
            },
          },
        },
      },
    });

    if (!request) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Solicitação de vínculo não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (request.dependentPerson.guardianLinks.length === 0) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não tem permissão para recusar esta solicitação.',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.dependentLinkRequest.update({
      where: { id: request.id },
      data: {
        status: PrismaDependentLinkRequestStatus.REJECTED,
        resolvedByPersonId: actorPerson.id,
        resolvedByUserId: actor.userId,
        resolvedAt: new Date(),
      },
    });
  }

  async cancelMyDependentLinkRequest(
    actor: AuthenticatedContext,
    actorPerson: Person,
    requestId: string,
  ): Promise<void> {
    const updated = await this.prisma.dependentLinkRequest.updateMany({
      where: {
        id: requestId,
        churchId: actor.churchId,
        requesterPersonId: actorPerson.id,
        status: PrismaDependentLinkRequestStatus.PENDING,
      },
      data: {
        status: PrismaDependentLinkRequestStatus.CANCELLED,
        resolvedByPersonId: actorPerson.id,
        resolvedByUserId: actor.userId,
        resolvedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Solicitação pendente não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  // --- Staff queue (ADMIN in /people and ADMIN/LEADER in /kids) ---

  async listChurchPendingDependentLinkRequests(
    churchId: string,
  ): Promise<PendingDependentLinkRequestsResponseDto> {
    const requests = await this.prisma.dependentLinkRequest.findMany({
      where: {
        churchId,
        status: PrismaDependentLinkRequestStatus.PENDING,
      },
      include: {
        dependentPerson: {
          include: {
            guardianLinks: {
              where: { churchId },
              select: {
                guardianPerson: { select: { userId: true, isActive: true } },
              },
            },
          },
        },
        requesterPerson: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return {
      data: requests.map((req) => this.toLinkRequestDto(req)),
    };
  }

  async approveDependentLinkRequestByStaff(
    churchId: string,
    staffUserId: string,
    requestId: string,
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    const request = await this.prisma.dependentLinkRequest.findFirst({
      where: {
        id: requestId,
        churchId,
        status: PrismaDependentLinkRequestStatus.PENDING,
      },
      include: {
        dependentPerson: {
          include: {
            guardianLinks: {
              where: { churchId },
              select: {
                guardianPerson: { select: { userId: true, isActive: true } },
              },
            },
          },
        },
        requesterPerson: true,
      },
    });

    if (!request) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Solicitação de vínculo não encontrada ou já respondida.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.executeApproveLinkRequest(churchId, request, {
      resolvedByPersonId: null,
      resolvedByUserId: staffUserId,
      alsoAddToMyFamily: false,
      approverPerson: null,
      familyRole: PrismaFamilyMemberRole.RESPONSIBLE,
    });
  }

  async rejectDependentLinkRequestByStaff(
    churchId: string,
    staffUserId: string,
    requestId: string,
  ): Promise<void> {
    const updated = await this.prisma.dependentLinkRequest.updateMany({
      where: {
        id: requestId,
        churchId,
        status: PrismaDependentLinkRequestStatus.PENDING,
      },
      data: {
        status: PrismaDependentLinkRequestStatus.REJECTED,
        resolvedByUserId: staffUserId,
        resolvedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Solicitação de vínculo não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
  }

  private async executeApproveLinkRequest(
    churchId: string,
    request: LinkRequestWithRelations,
    options: {
      resolvedByPersonId: string | null;
      resolvedByUserId: string | null;
      alsoAddToMyFamily: boolean;
      approverPerson: Person | null;
      familyRole: PrismaFamilyMemberRole;
    },
  ): Promise<ApproveDependentLinkRequestResponseDto> {
    let addedToFamily = false;
    let familyMergeSkippedReason: string | null = null;

    const { updatedRequest, guardianLink } = await this.prisma.$transaction(async (tx) => {
      const existingLink = await tx.personGuardian.findUnique({
        where: {
          dependentPersonId_guardianPersonId: {
            dependentPersonId: request.dependentPersonId,
            guardianPersonId: request.requesterPersonId,
          },
        },
        include: { dependentPerson: true, guardianPerson: true },
      });

      const link =
        existingLink ??
        (await tx.personGuardian.create({
          data: {
            churchId,
            dependentPersonId: request.dependentPersonId,
            guardianPersonId: request.requesterPersonId,
            relationship: request.relationship,
            isPrimary: request.relationship === PrismaGuardianRelationship.PARENT,
            canPickup: true,
            notes: null,
          },
          include: { dependentPerson: true, guardianPerson: true },
        }));

      if (options.alsoAddToMyFamily && options.approverPerson) {
        const approverRole =
          options.familyRole === PrismaFamilyMemberRole.SPOUSE
            ? PrismaFamilyMemberRole.SPOUSE
            : PrismaFamilyMemberRole.RESPONSIBLE;

        const { familyId } = await this.ensureFamilyForPersonTx(
          tx,
          churchId,
          options.approverPerson,
          approverRole,
        );

        const reqMembership = await tx.familyMember.findFirst({
          where: { churchId, personId: request.requesterPersonId },
          select: { familyId: true },
        });

        if (reqMembership?.familyId === familyId) {
          addedToFamily = true;
        } else {
          try {
            await this.joinOrMergeIntoFamilyTx(
              tx,
              churchId,
              request.requesterPerson,
              familyId,
              options.familyRole,
            );
            addedToFamily = true;
          } catch (error) {
            if (error instanceof AppException && error.getStatus() === HttpStatus.CONFLICT) {
              familyMergeSkippedReason = error.message;
            } else {
              throw error;
            }
          }
        }
      }

      const nextRequest = await tx.dependentLinkRequest.update({
        where: { id: request.id },
        data: {
          status: PrismaDependentLinkRequestStatus.APPROVED,
          resolvedByPersonId: options.resolvedByPersonId,
          resolvedByUserId: options.resolvedByUserId,
          resolvedAt: new Date(),
        },
        include: {
          dependentPerson: {
            include: {
              guardianLinks: {
                where: { churchId },
                select: {
                  guardianPerson: { select: { userId: true, isActive: true } },
                },
              },
            },
          },
          requesterPerson: true,
        },
      });

      return { updatedRequest: nextRequest, guardianLink: link };
    });

    return {
      request: this.toLinkRequestDto(updatedRequest),
      guardianLink: this.toPersonGuardianDto(guardianLink),
      addedToFamily,
      familyMergeSkippedReason,
    };
  }

  // --- Helpers & mappers ---

  private async generateUniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const bytes = randomBytes(INVITE_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
        const byte = bytes[i] ?? 0;
        code += INVITE_CODE_ALPHABET[byte % INVITE_CODE_ALPHABET.length] ?? 'A';
      }
      const existing = await this.prisma.familyInvitation.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!existing) {
        return code;
      }
    }
    throw new AppException(
      ErrorCode.INTERNAL_ERROR,
      'Não foi possível gerar um código de convite único. Tente novamente.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  private toMyFamilyWithRoleDto(
    family: FamilyWithMembers,
    myRole: PrismaFamilyMemberRole,
  ): MyFamilyWithRoleDto {
    const sorted = [...family.members].sort((a, b) => {
      const roleDiff =
        FAMILY_ROLE_ORDER[FamilyMemberRole[a.role]] - FAMILY_ROLE_ORDER[FamilyMemberRole[b.role]];
      if (roleDiff !== 0) {
        return roleDiff;
      }
      return a.person.fullName.localeCompare(b.person.fullName, 'pt-BR');
    });

    return {
      id: family.id,
      name: family.name,
      myRole: FamilyMemberRole[myRole],
      members: sorted.map((m) => ({
        personId: m.personId,
        fullName: m.person.fullName,
        displayName: m.person.displayName,
        role: FamilyMemberRole[m.role],
      })),
    };
  }

  private toInvitationDto(inv: InvitationWithRelations): FamilyInvitationDto {
    return {
      id: inv.id,
      churchId: inv.churchId,
      kind: FamilyInvitationKind[inv.kind],
      status: FamilyInvitationStatus[inv.status],
      familyId: inv.familyId,
      familyName: inv.family?.name ?? null,
      familyRole: inv.familyRole ? FamilyMemberRole[inv.familyRole] : null,
      dependentPersonId: inv.dependentPersonId,
      dependentName: inv.dependentPerson?.fullName ?? null,
      guardianRelationship: inv.guardianRelationship
        ? GuardianRelationship[inv.guardianRelationship]
        : null,
      canPickup: inv.canPickup,
      code: inv.code,
      inviter: {
        id: inv.inviterPerson.id,
        fullName: inv.inviterPerson.fullName,
        displayName: inv.inviterPerson.displayName,
      },
      invitee: inv.inviteePerson
        ? {
            id: inv.inviteePerson.id,
            fullName: inv.inviteePerson.fullName,
            displayName: inv.inviteePerson.displayName,
          }
        : null,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
    };
  }

  private toLinkRequestDto(req: LinkRequestWithRelations): DependentLinkRequestDto {
    const hasAccountGuardian = req.dependentPerson.guardianLinks.some(
      (link) => link.guardianPerson.isActive && link.guardianPerson.userId !== null,
    );

    return {
      id: req.id,
      churchId: req.churchId,
      dependentPersonId: req.dependentPersonId,
      dependentFullName: req.dependentPerson.fullName,
      dependentDisplayName: req.dependentPerson.displayName,
      dependentBirthDate: req.dependentPerson.birthDate
        ? req.dependentPerson.birthDate.toISOString().slice(0, 10)
        : null,
      requesterPersonId: req.requesterPersonId,
      requesterFullName: req.requesterPerson.fullName,
      requesterDisplayName: req.requesterPerson.displayName,
      relationship: GuardianRelationship[req.relationship],
      status: DependentLinkRequestStatus[req.status],
      hasAccountGuardian,
      createdAt: req.createdAt.toISOString(),
    };
  }

  private toMySentLinkRequestDto(req: DependentLinkRequest): MySentDependentLinkRequestDto {
    return {
      id: req.id,
      requestedChildName: req.requestedChildName,
      relationship: GuardianRelationship[req.relationship],
      status: DependentLinkRequestStatus[req.status],
      createdAt: req.createdAt.toISOString(),
    };
  }

  private toPersonGuardianDto(link: GuardianLinkWithPeople): PersonGuardianDto {
    return {
      id: link.id,
      churchId: link.churchId,
      dependentPersonId: link.dependentPersonId,
      guardianPersonId: link.guardianPersonId,
      relationship: GuardianRelationship[link.relationship],
      isPrimary: link.isPrimary,
      canPickup: link.canPickup,
      notes: link.notes,
      dependent: {
        id: link.dependentPerson.id,
        fullName: link.dependentPerson.fullName,
        displayName: link.dependentPerson.displayName,
        gender: link.dependentPerson.gender ? (link.dependentPerson.gender as PersonGender) : null,
        birthDate: link.dependentPerson.birthDate
          ? link.dependentPerson.birthDate.toISOString().slice(0, 10)
          : null,
        affiliation: link.dependentPerson.affiliation,
        phone: link.dependentPerson.phone,
        isActive: link.dependentPerson.isActive,
      },
      guardian: {
        id: link.guardianPerson.id,
        fullName: link.guardianPerson.fullName,
        displayName: link.guardianPerson.displayName,
        gender: link.guardianPerson.gender ? (link.guardianPerson.gender as PersonGender) : null,
        birthDate: link.guardianPerson.birthDate
          ? link.guardianPerson.birthDate.toISOString().slice(0, 10)
          : null,
        affiliation: link.guardianPerson.affiliation,
        phone: link.guardianPerson.phone,
        isActive: link.guardianPerson.isActive,
      },
      createdAt: link.createdAt.toISOString(),
      updatedAt: link.updatedAt.toISOString(),
    };
  }

  private parseDateOnlyToUtc(dateIso: string): Date {
    const parts = dateIso.split('-').map(Number);
    const year = parts[0] ?? 1970;
    const month = parts[1] ?? 1;
    const day = parts[2] ?? 1;
    return new Date(Date.UTC(year, month - 1, day));
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }
}
