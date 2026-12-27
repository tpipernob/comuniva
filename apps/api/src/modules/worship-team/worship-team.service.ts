import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  MinistryCode,
  PersonGender,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipTeamRole,
  canonicalizeFunctionPair,
  slugifyWorshipFunctionName,
  type CreateWorshipFunctionInput,
  type CreateWorshipTeamMemberInput,
  type EligibleWorshipPeopleQuery,
  type EligibleWorshipPeopleResponseDto,
  type ListWorshipFunctionsQuery,
  type ListWorshipTeamMembersQuery,
  type MyWorshipTeamResponseDto,
  type SeedDefaultWorshipFunctionsResponseDto,
  type UpdateMyWorshipSkillsInput,
  type UpdateWorshipFunctionInput,
  type UpdateWorshipTeamMemberInput,
  type WorshipAllowedCombinationDto,
  type WorshipAllowedCombinationInput,
  type WorshipFunctionDto,
  type WorshipFunctionsResponseDto,
  type WorshipMemberSkillDto,
  type WorshipRosterMember,
  type WorshipTeamMemberDto,
  type WorshipTeamMemberPublicDto,
  type WorshipTeamMembersResponseDto,
  type WorshipTeamMembersPublicResponseDto,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  PersonGender as PrismaPersonGender,
  Prisma,
  WorshipFunctionCategory as PrismaWorshipFunctionCategory,
  WorshipSkillPriority as PrismaWorshipSkillPriority,
  WorshipTeamRole as PrismaWorshipTeamRole,
  type WorshipFunction,
  type WorshipMemberAllowedCombination,
  type WorshipMemberSkill,
  type WorshipTeamMember,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleService } from '../people/people.service';
import { DEFAULT_WORSHIP_FUNCTIONS } from './worship-team.presets';

export interface WorshipMinistryMembershipSummary {
  personId: string;
  role: WorshipTeamRole;
  skills: string[];
}

export interface WorshipActorAccess {
  personId: string | null;
  teamMemberId: string | null;
  teamRole: WorshipTeamRole | null;
  isTeamMemberActive: boolean;
  canManageWorshipTeam: boolean;
  canViewWorshipTeam: boolean;
}

type FullTeamMemberRecord = WorshipTeamMember & {
  person: {
    id: string;
    fullName: string;
    displayName: string | null;
    gender: PrismaPersonGender | null;
    isActive: boolean;
    userId: string | null;
    email?: string | null;
  };
  skills: Array<
    WorshipMemberSkill & {
      function: WorshipFunction;
    }
  >;
  allowedCombinations: Array<
    WorshipMemberAllowedCombination & {
      functionA: WorshipFunction;
      functionB: WorshipFunction;
    }
  >;
};

const MEMBER_INCLUDE = {
  person: {
    select: {
      id: true,
      fullName: true,
      displayName: true,
      gender: true,
      isActive: true,
      userId: true,
      email: true,
    },
  },
  skills: {
    include: {
      function: true,
    },
    orderBy: [
      { function: { displayOrder: 'asc' as const } },
      { function: { name: 'asc' as const } },
    ],
  },
  allowedCombinations: {
    include: {
      functionA: true,
      functionB: true,
    },
    orderBy: [
      { functionA: { displayOrder: 'asc' as const } },
      { functionB: { displayOrder: 'asc' as const } },
    ],
  },
};

@Injectable()
export class WorshipTeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly peopleService: PeopleService,
  ) {}

  async listActiveMinistryMembershipsInChurch(
    churchId: string,
    personIds?: string[],
  ): Promise<WorshipMinistryMembershipSummary[]> {
    if (personIds !== undefined && personIds.length === 0) {
      return [];
    }

    const members = await this.prisma.worshipTeamMember.findMany({
      where: {
        churchId,
        isActive: true,
        person: { isActive: true },
        ...(personIds !== undefined ? { personId: { in: personIds } } : {}),
      },
      select: {
        personId: true,
        role: true,
        skills: {
          where: { function: { isActive: true } },
          orderBy: [{ function: { displayOrder: 'asc' } }, { function: { name: 'asc' } }],
          select: {
            function: {
              select: { name: true },
            },
          },
        },
      },
    });

    return members.map((member) => ({
      personId: member.personId,
      role: this.toSharedTeamRole(member.role),
      skills: member.skills.map((skill) => skill.function.name),
    }));
  }

  async resolveActorAccess(
    actor: AuthenticatedContext,
    options: { includeTeamMember?: boolean } = {},
  ): Promise<WorshipActorAccess> {
    const includeTeamMember = options.includeTeamMember ?? true;
    const isGlobalManager = actor.role === ChurchRole.ADMIN;

    if (isGlobalManager && !includeTeamMember) {
      return {
        personId: null,
        teamMemberId: null,
        teamRole: null,
        isTeamMemberActive: false,
        canManageWorshipTeam: true,
        canViewWorshipTeam: true,
      };
    }

    const person = await this.peopleService.resolvePersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    const member = person
      ? await this.prisma.worshipTeamMember.findUnique({
          where: {
            churchId_personId: {
              churchId: actor.churchId,
              personId: person.id,
            },
          },
        })
      : null;

    const isTeamMemberActive = Boolean(person?.isActive && member?.isActive);
    const canManageWorshipTeam =
      isGlobalManager || (isTeamMemberActive && member?.role === PrismaWorshipTeamRole.LEADER);
    const canViewWorshipTeam = canManageWorshipTeam || isTeamMemberActive;

    return {
      personId: person?.id ?? null,
      teamMemberId: member?.id ?? null,
      teamRole: member ? this.toSharedTeamRole(member.role) : null,
      isTeamMemberActive,
      canManageWorshipTeam,
      canViewWorshipTeam,
    };
  }

  async getMyTeamStatus(actor: AuthenticatedContext): Promise<MyWorshipTeamResponseDto> {
    const isGlobalManager = actor.role === ChurchRole.ADMIN;
    const person = await this.peopleService.resolvePersonForUser(
      actor.churchId,
      actor.userId,
      actor.email,
    );

    if (!person || !person.isActive) {
      return {
        membership: null,
        canManage: isGlobalManager,
      };
    }

    const member = await this.prisma.worshipTeamMember.findFirst({
      where: {
        churchId: actor.churchId,
        personId: person.id,
        isActive: true,
        person: { isActive: true },
      },
      include: MEMBER_INCLUDE,
    });

    if (!member) {
      return {
        membership: null,
        canManage: isGlobalManager,
      };
    }

    const canManage = isGlobalManager || member.role === PrismaWorshipTeamRole.LEADER;
    return {
      membership: this.toPublicMemberDto(member, true),
      canManage,
    };
  }

  async updateMySkills(
    actor: AuthenticatedContext,
    input: UpdateMyWorshipSkillsInput,
  ): Promise<WorshipTeamMemberPublicDto> {
    const access = await this.resolveActorAccess(actor);

    if (!access.isTeamMemberActive || !access.teamMemberId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você precisa ser um membro ativo da equipe de louvor para atualizar suas habilidades.',
        HttpStatus.FORBIDDEN,
      );
    }

    const existing = await this.prisma.worshipTeamMember.findFirst({
      where: {
        id: access.teamMemberId,
        churchId: actor.churchId,
        isActive: true,
        person: { isActive: true },
      },
      include: {
        skills: true,
        allowedCombinations: true,
      },
    });

    if (!existing) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você precisa ser um membro ativo da equipe de louvor para atualizar suas habilidades.',
        HttpStatus.FORBIDDEN,
      );
    }

    const updated = await this.applyMemberUpdate(actor.churchId, existing, {
      skills: input.skills,
      allowedCombinations: input.allowedCombinations,
    });

    return this.toPublicMemberDto(updated, true);
  }

  async listFunctions(
    actor: AuthenticatedContext,
    query: ListWorshipFunctionsQuery,
  ): Promise<WorshipFunctionsResponseDto> {
    const access = await this.requireViewAccess(actor);
    const isActiveFilter = access.canManageWorshipTeam ? query.isActive : true;

    const functions = await this.prisma.worshipFunction.findMany({
      where: {
        churchId: actor.churchId,
        ...(isActiveFilter !== undefined ? { isActive: isActiveFilter } : {}),
      },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });

    return {
      data: functions.map((fn) => this.toFunctionDto(fn)),
    };
  }

  async createFunction(
    actor: AuthenticatedContext,
    input: CreateWorshipFunctionInput,
  ): Promise<WorshipFunctionDto> {
    await this.requireManageAccess(actor);

    const slug = slugifyWorshipFunctionName(input.name);
    if (slug.length === 0) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'O nome da função deve conter letras ou números.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    try {
      const created = await this.prisma.worshipFunction.create({
        data: {
          churchId: actor.churchId,
          name: input.name,
          slug,
          category: PrismaWorshipFunctionCategory[input.category],
          displayOrder: input.displayOrder ?? 0,
          isActive: true,
        },
      });

      return this.toFunctionDto(created);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(
        error,
        'Já existe uma função com este nome nesta igreja.',
      );
      throw error;
    }
  }

  async seedDefaultFunctions(
    actor: AuthenticatedContext,
  ): Promise<SeedDefaultWorshipFunctionsResponseDto> {
    await this.requireManageAccess(actor);

    const existing = await this.prisma.worshipFunction.findMany({
      where: { churchId: actor.churchId },
      select: { slug: true },
    });
    const existingSlugs = new Set(existing.map((item) => item.slug));

    const toCreate = DEFAULT_WORSHIP_FUNCTIONS.filter(
      (preset) => !existingSlugs.has(preset.slug),
    ).map((preset) => ({
      churchId: actor.churchId,
      name: preset.name,
      slug: preset.slug,
      category: PrismaWorshipFunctionCategory[preset.category],
      displayOrder: preset.displayOrder,
      isActive: true,
    }));

    let createdCount = 0;
    if (toCreate.length > 0) {
      const result = await this.prisma.worshipFunction.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      createdCount = result.count;
    }

    const allFunctions = await this.prisma.worshipFunction.findMany({
      where: { churchId: actor.churchId },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });

    return {
      createdCount,
      data: allFunctions.map((fn) => this.toFunctionDto(fn)),
    };
  }

  async updateFunction(
    actor: AuthenticatedContext,
    id: string,
    input: UpdateWorshipFunctionInput,
  ): Promise<WorshipFunctionDto> {
    await this.requireManageAccess(actor);

    const existing = await this.prisma.worshipFunction.findFirst({
      where: { id, churchId: actor.churchId },
    });

    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Função de louvor não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    let nextSlug: string | undefined;
    if (input.name !== undefined) {
      nextSlug = slugifyWorshipFunctionName(input.name);
      if (nextSlug.length === 0) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'O nome da função deve conter letras ou números.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }

    try {
      const updated = await this.prisma.worshipFunction.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(input.category !== undefined
            ? { category: PrismaWorshipFunctionCategory[input.category] }
            : {}),
          ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      return this.toFunctionDto(updated);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(
        error,
        'Já existe uma função com este nome nesta igreja.',
      );
      throw error;
    }
  }

  async listEligiblePeople(
    actor: AuthenticatedContext,
    query: EligibleWorshipPeopleQuery,
  ): Promise<EligibleWorshipPeopleResponseDto> {
    await this.requireManageAccess(actor);

    const [activePeople, existingMembers] = await Promise.all([
      this.peopleService.listActiveSummariesInChurch(actor.churchId, query.search),
      this.prisma.worshipTeamMember.findMany({
        where: { churchId: actor.churchId },
        select: { personId: true },
      }),
    ]);

    const linkedPersonIds = new Set(existingMembers.map((member) => member.personId));

    return {
      data: activePeople
        .filter((person) => !linkedPersonIds.has(person.id))
        .map((person) => ({
          id: person.id,
          fullName: person.fullName,
          displayName: person.displayName,
          gender: person.gender,
        })),
    };
  }

  async listMembers(
    actor: AuthenticatedContext,
    query: ListWorshipTeamMembersQuery,
  ): Promise<WorshipTeamMembersResponseDto | WorshipTeamMembersPublicResponseDto> {
    const access = await this.requireViewAccess(actor);
    const isManager = access.canManageWorshipTeam;

    const isActiveFilter = isManager ? query.isActive : true;
    const trimmedSearch = query.search?.trim();

    const members = await this.prisma.worshipTeamMember.findMany({
      where: {
        churchId: actor.churchId,
        ...(isActiveFilter !== undefined ? { isActive: isActiveFilter } : {}),
        ...(query.role !== undefined ? { role: PrismaWorshipTeamRole[query.role] } : {}),
        ...(query.functionId !== undefined
          ? {
              skills: {
                some: {
                  functionId: query.functionId,
                },
              },
            }
          : {}),
        person: {
          ...(!isManager ? { isActive: true } : {}),
          ...(trimmedSearch
            ? {
                OR: [
                  { fullName: { contains: trimmedSearch, mode: 'insensitive' } },
                  { displayName: { contains: trimmedSearch, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      },
      include: MEMBER_INCLUDE,
      orderBy: [{ person: { fullName: 'asc' } }, { id: 'asc' }],
    });

    if (isManager) {
      return {
        data: members.map((member) => this.toManagerMemberDto(member)),
      };
    }

    return {
      data: members.map((member) => this.toPublicMemberDto(member, true)),
    };
  }

  async getMemberById(actor: AuthenticatedContext, id: string): Promise<WorshipTeamMemberDto> {
    await this.requireManageAccess(actor);

    const member = await this.prisma.worshipTeamMember.findFirst({
      where: { id, churchId: actor.churchId },
      include: MEMBER_INCLUDE,
    });

    if (!member) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Membro da equipe de louvor não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toManagerMemberDto(member);
  }

  async createMember(
    actor: AuthenticatedContext,
    input: CreateWorshipTeamMemberInput,
  ): Promise<WorshipTeamMemberDto> {
    await this.requireManageAccess(actor);

    if (input.role === WorshipTeamRole.LEADER && actor.role !== ChurchRole.ADMIN) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Somente administradores podem definir líderes do ministério de louvor.',
        HttpStatus.FORBIDDEN,
      );
    }

    const person = await this.peopleService.findSummaryByIdInChurch(actor.churchId, input.personId);
    if (!person) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Pessoa não encontrada nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (!person.isActive) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Não é possível adicionar uma pessoa inativa à equipe de louvor.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const existingMember = await this.prisma.worshipTeamMember.findUnique({
      where: {
        churchId_personId: {
          churchId: actor.churchId,
          personId: input.personId,
        },
      },
    });

    if (existingMember) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Esta pessoa já faz parte da equipe de louvor nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    const skills = input.skills ?? [];
    const skillIds = this.validateAndExtractUniqueSkillIds(skills);
    await this.assertFunctionsValidForMember(actor.churchId, [...skillIds], new Set());

    const canonicalCombos = this.canonicalizeAndValidateCombinations(
      input.allowedCombinations ?? [],
      skillIds,
    );

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const member = await tx.worshipTeamMember.create({
          data: {
            churchId: actor.churchId,
            personId: input.personId,
            role: PrismaWorshipTeamRole[input.role],
            isActive: true,
            notes: input.notes ?? null,
          },
        });

        if (skills.length > 0) {
          await tx.worshipMemberSkill.createMany({
            data: skills.map((skill) => ({
              churchId: actor.churchId,
              teamMemberId: member.id,
              functionId: skill.functionId,
              priority: PrismaWorshipSkillPriority[skill.priority],
            })),
          });
        }

        if (canonicalCombos.length > 0) {
          await tx.worshipMemberAllowedCombination.createMany({
            data: canonicalCombos.map((combo) => ({
              churchId: actor.churchId,
              teamMemberId: member.id,
              functionAId: combo.functionAId,
              functionBId: combo.functionBId,
            })),
          });
        }

        const fullMember = await tx.worshipTeamMember.findFirst({
          where: { id: member.id, churchId: actor.churchId },
          include: MEMBER_INCLUDE,
        });

        if (!fullMember) {
          throw new AppException(
            ErrorCode.INTERNAL_ERROR,
            'Não foi possível carregar o membro recém-criado.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }

        if (typeof tx.churchAccessAuditLog?.create === 'function') {
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actor.userId,
              actorName: actor.userProfile?.name?.trim() || actor.email,
              actorEmail: actor.email,
              targetUserId: fullMember.person.userId,
              targetPersonId: fullMember.person.id,
              targetName: fullMember.person.fullName,
              targetEmail: fullMember.person.email ?? null,
              action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: null,
              newMinistryRole: member.role,
            },
          });
        }

        return fullMember;
      });

      return this.toManagerMemberDto(created);
    } catch (error) {
      this.rethrowConflictIfUniqueViolation(
        error,
        'Esta pessoa já faz parte da equipe de louvor nesta igreja.',
      );
      throw error;
    }
  }

  async updateMember(
    actor: AuthenticatedContext,
    id: string,
    input: UpdateWorshipTeamMemberInput,
  ): Promise<WorshipTeamMemberDto> {
    const access = await this.requireManageAccess(actor);

    const existing = await this.prisma.worshipTeamMember.findFirst({
      where: { id, churchId: actor.churchId },
      include: {
        skills: true,
        allowedCombinations: true,
      },
    });

    if (!existing) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Membro da equipe de louvor não encontrado nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (actor.role !== ChurchRole.ADMIN) {
      if (input.role === WorshipTeamRole.LEADER && existing.role !== PrismaWorshipTeamRole.LEADER) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          'Somente administradores podem promover alguém a líder do ministério de louvor.',
          HttpStatus.FORBIDDEN,
        );
      }

      if (existing.role === PrismaWorshipTeamRole.LEADER) {
        const isChangingLeaderStatus =
          (input.role !== undefined && input.role !== WorshipTeamRole.LEADER) ||
          (input.isActive !== undefined && input.isActive !== existing.isActive);
        const isEditingOtherLeader = existing.personId !== access.personId;

        if (isChangingLeaderStatus || isEditingOtherLeader) {
          throw new AppException(
            ErrorCode.FORBIDDEN,
            'Somente administradores podem alterar ou desativar líderes do ministério de louvor.',
            HttpStatus.FORBIDDEN,
          );
        }
      }
    }

    const updated = await this.applyMemberUpdate(actor.churchId, existing, input, actor);
    return this.toManagerMemberDto(updated);
  }

  private async applyMemberUpdate(
    churchId: string,
    existing: WorshipTeamMember & {
      skills: WorshipMemberSkill[];
      allowedCombinations: WorshipMemberAllowedCombination[];
    },
    input: UpdateWorshipTeamMemberInput,
    auditActor?: AuthenticatedContext,
  ): Promise<FullTeamMemberRecord> {
    const existingSkillIds = new Set(existing.skills.map((skill) => skill.functionId));

    let nextSkillIds = existingSkillIds;
    if (input.skills !== undefined) {
      nextSkillIds = this.validateAndExtractUniqueSkillIds(input.skills);
      await this.assertFunctionsValidForMember(churchId, [...nextSkillIds], existingSkillIds);
    }

    const canonicalCombos =
      input.allowedCombinations !== undefined
        ? this.canonicalizeAndValidateCombinations(input.allowedCombinations, nextSkillIds)
        : undefined;

    return this.prisma.$transaction(async (tx) => {
      if (input.role !== undefined || input.isActive !== undefined || input.notes !== undefined) {
        await tx.worshipTeamMember.update({
          where: { id: existing.id },
          data: {
            ...(input.role !== undefined ? { role: PrismaWorshipTeamRole[input.role] } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
          },
        });
      }

      if (input.skills !== undefined) {
        await tx.worshipMemberSkill.deleteMany({
          where: { teamMemberId: existing.id, churchId },
        });

        if (input.skills.length > 0) {
          await tx.worshipMemberSkill.createMany({
            data: input.skills.map((skill) => ({
              churchId,
              teamMemberId: existing.id,
              functionId: skill.functionId,
              priority: PrismaWorshipSkillPriority[skill.priority],
            })),
          });
        }
      }

      if (canonicalCombos !== undefined) {
        await tx.worshipMemberAllowedCombination.deleteMany({
          where: { teamMemberId: existing.id, churchId },
        });

        if (canonicalCombos.length > 0) {
          await tx.worshipMemberAllowedCombination.createMany({
            data: canonicalCombos.map((combo) => ({
              churchId,
              teamMemberId: existing.id,
              functionAId: combo.functionAId,
              functionBId: combo.functionBId,
            })),
          });
        }
      } else if (input.skills !== undefined) {
        const nextSkillArray = [...nextSkillIds];
        await tx.worshipMemberAllowedCombination.deleteMany({
          where: {
            teamMemberId: existing.id,
            churchId,
            ...(nextSkillArray.length > 0
              ? {
                  OR: [
                    { functionAId: { notIn: nextSkillArray } },
                    { functionBId: { notIn: nextSkillArray } },
                  ],
                }
              : {}),
          },
        });
      }

      const fullMember = await tx.worshipTeamMember.findFirst({
        where: { id: existing.id, churchId },
        include: MEMBER_INCLUDE,
      });

      if (!fullMember) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Membro da equipe de louvor não encontrado nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (auditActor && typeof tx.churchAccessAuditLog?.create === 'function') {
        const nextIsActive = input.isActive !== undefined ? input.isActive : existing.isActive;
        const nextRole =
          input.role !== undefined ? PrismaWorshipTeamRole[input.role] : existing.role;

        if (!existing.isActive && nextIsActive) {
          await tx.churchAccessAuditLog.create({
            data: {
              churchId,
              actorUserId: auditActor.userId,
              actorName: auditActor.userProfile?.name?.trim() || auditActor.email,
              actorEmail: auditActor.email,
              targetUserId: fullMember.person.userId,
              targetPersonId: fullMember.person.id,
              targetName: fullMember.person.fullName,
              targetEmail: fullMember.person.email ?? null,
              action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: null,
              newMinistryRole: nextRole,
            },
          });
        } else if (existing.isActive && !nextIsActive) {
          await tx.churchAccessAuditLog.create({
            data: {
              churchId,
              actorUserId: auditActor.userId,
              actorName: auditActor.userProfile?.name?.trim() || auditActor.email,
              actorEmail: auditActor.email,
              targetUserId: fullMember.person.userId,
              targetPersonId: fullMember.person.id,
              targetName: fullMember.person.fullName,
              targetEmail: fullMember.person.email ?? null,
              action: PrismaChurchAccessAuditAction.MINISTRY_REMOVED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: existing.role,
              newMinistryRole: null,
            },
          });
        } else if (existing.isActive && nextIsActive && nextRole !== existing.role) {
          await tx.churchAccessAuditLog.create({
            data: {
              churchId,
              actorUserId: auditActor.userId,
              actorName: auditActor.userProfile?.name?.trim() || auditActor.email,
              actorEmail: auditActor.email,
              targetUserId: fullMember.person.userId,
              targetPersonId: fullMember.person.id,
              targetName: fullMember.person.fullName,
              targetEmail: fullMember.person.email ?? null,
              action: PrismaChurchAccessAuditAction.MINISTRY_ROLE_CHANGED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: existing.role,
              newMinistryRole: nextRole,
            },
          });
        }
      }

      return fullMember;
    });
  }

  // --- Downstream facade methods for worship-scheduling and worship-repertoire ---

  async listActiveFunctionsInChurch(churchId: string): Promise<WorshipFunctionDto[]> {
    const functions = await this.prisma.worshipFunction.findMany({
      where: {
        churchId,
        isActive: true,
      },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });

    return functions.map((fn) => this.toFunctionDto(fn));
  }

  async listActiveRosterForScheduling(churchId: string): Promise<WorshipRosterMember[]> {
    const members = await this.prisma.worshipTeamMember.findMany({
      where: {
        churchId,
        isActive: true,
        person: { isActive: true },
      },
      include: MEMBER_INCLUDE,
      orderBy: [{ person: { fullName: 'asc' } }, { id: 'asc' }],
    });

    return members.map((member) => ({
      teamMemberId: member.id,
      personId: member.person.id,
      fullName: member.person.fullName,
      displayName: member.person.displayName,
      gender: this.toSharedGender(member.person.gender),
      role: this.toSharedTeamRole(member.role),
      skills: member.skills
        .filter((skill) => skill.function.isActive)
        .map((skill) => ({
          functionId: skill.functionId,
          functionName: skill.function.name,
          category: this.toSharedCategory(skill.function.category),
          priority: this.toSharedPriority(skill.priority),
        })),
      allowedCombinations: member.allowedCombinations
        .filter((combo) => combo.functionA.isActive && combo.functionB.isActive)
        .map((combo) => ({
          functionAId: combo.functionAId,
          functionBId: combo.functionBId,
        })),
    }));
  }

  // --- Internal helpers ---

  private async requireViewAccess(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.resolveActorAccess(actor, { includeTeamMember: false });
    if (!access.canViewWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não faz parte da equipe de louvor desta igreja.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private async requireManageAccess(actor: AuthenticatedContext): Promise<WorshipActorAccess> {
    const access = await this.resolveActorAccess(actor, { includeTeamMember: false });
    if (!access.canManageWorshipTeam) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não possui permissão para gerenciar a equipe de louvor.',
        HttpStatus.FORBIDDEN,
      );
    }
    return access;
  }

  private validateAndExtractUniqueSkillIds(
    skills: Array<{ functionId: string; priority: WorshipSkillPriority }>,
  ): Set<string> {
    const seen = new Set<string>();
    for (const skill of skills) {
      if (seen.has(skill.functionId)) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Não é permitido repetir a mesma função nas habilidades.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      seen.add(skill.functionId);
    }
    return seen;
  }

  private async assertFunctionsValidForMember(
    churchId: string,
    functionIds: string[],
    alreadyAssignedIds: Set<string>,
  ): Promise<void> {
    if (functionIds.length === 0) {
      return;
    }

    const functions = await this.prisma.worshipFunction.findMany({
      where: {
        churchId,
        id: { in: functionIds },
      },
    });

    if (functions.length !== functionIds.length) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Uma ou mais funções informadas não foram encontradas nesta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    const inactiveAdded = functions.find((fn) => !fn.isActive && !alreadyAssignedIds.has(fn.id));
    if (inactiveAdded) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `A função "${inactiveAdded.name}" está inativa e não pode ser adicionada.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  private canonicalizeAndValidateCombinations(
    combinations: WorshipAllowedCombinationInput[],
    skillIds: Set<string>,
  ): Array<{ functionAId: string; functionBId: string }> {
    const uniquePairs = new Map<string, { functionAId: string; functionBId: string }>();

    for (const combo of combinations) {
      if (combo.functionAId === combo.functionBId) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Não é possível combinar uma função com ela mesma.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      if (!skillIds.has(combo.functionAId) || !skillIds.has(combo.functionBId)) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Cada combinação simultânea deve usar apenas funções atribuídas ao membro.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      const canonical = canonicalizeFunctionPair(combo.functionAId, combo.functionBId);
      const key = `${canonical.functionAId}:${canonical.functionBId}`;
      uniquePairs.set(key, canonical);
    }

    return [...uniquePairs.values()];
  }

  private rethrowConflictIfUniqueViolation(error: unknown, message: string): void {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppException(ErrorCode.CONFLICT, message, HttpStatus.CONFLICT);
    }
  }

  private toSharedCategory(category: PrismaWorshipFunctionCategory): WorshipFunctionCategory {
    return WorshipFunctionCategory[category];
  }

  private toSharedTeamRole(role: PrismaWorshipTeamRole): WorshipTeamRole {
    return WorshipTeamRole[role];
  }

  private toSharedPriority(priority: PrismaWorshipSkillPriority): WorshipSkillPriority {
    return WorshipSkillPriority[priority];
  }

  private toSharedGender(gender: PrismaPersonGender | null): PersonGender | null {
    return gender ? PersonGender[gender] : null;
  }

  private toFunctionDto(fn: WorshipFunction): WorshipFunctionDto {
    return {
      id: fn.id,
      churchId: fn.churchId,
      name: fn.name,
      slug: fn.slug,
      category: this.toSharedCategory(fn.category),
      displayOrder: fn.displayOrder,
      isActive: fn.isActive,
      createdAt: fn.createdAt.toISOString(),
      updatedAt: fn.updatedAt.toISOString(),
    };
  }

  private toSkillDtos(
    skills: FullTeamMemberRecord['skills'],
    activeFunctionsOnly: boolean,
  ): WorshipMemberSkillDto[] {
    return skills
      .filter((skill) => !activeFunctionsOnly || skill.function.isActive)
      .map((skill) => ({
        id: skill.id,
        functionId: skill.functionId,
        functionName: skill.function.name,
        functionSlug: skill.function.slug,
        functionCategory: this.toSharedCategory(skill.function.category),
        priority: this.toSharedPriority(skill.priority),
      }));
  }

  private toCombinationDtos(
    combinations: FullTeamMemberRecord['allowedCombinations'],
    activeFunctionsOnly: boolean,
  ): WorshipAllowedCombinationDto[] {
    return combinations
      .filter(
        (combo) => !activeFunctionsOnly || (combo.functionA.isActive && combo.functionB.isActive),
      )
      .map((combo) => ({
        id: combo.id,
        functionAId: combo.functionAId,
        functionAName: combo.functionA.name,
        functionBId: combo.functionBId,
        functionBName: combo.functionB.name,
      }));
  }

  private toManagerMemberDto(member: FullTeamMemberRecord): WorshipTeamMemberDto {
    return {
      id: member.id,
      churchId: member.churchId,
      personId: member.personId,
      person: {
        id: member.person.id,
        fullName: member.person.fullName,
        displayName: member.person.displayName,
        gender: this.toSharedGender(member.person.gender),
        isActive: member.person.isActive,
        hasLinkedUser: member.person.userId !== null,
      },
      role: this.toSharedTeamRole(member.role),
      isActive: member.isActive,
      notes: member.notes,
      skills: this.toSkillDtos(member.skills, false),
      allowedCombinations: this.toCombinationDtos(member.allowedCombinations, false),
      createdAt: member.createdAt.toISOString(),
      updatedAt: member.updatedAt.toISOString(),
    };
  }

  private toPublicMemberDto(
    member: FullTeamMemberRecord,
    activeFunctionsOnly: boolean,
  ): WorshipTeamMemberPublicDto {
    return {
      id: member.id,
      churchId: member.churchId,
      personId: member.personId,
      person: {
        id: member.person.id,
        fullName: member.person.fullName,
        displayName: member.person.displayName,
        gender: this.toSharedGender(member.person.gender),
        isActive: member.person.isActive,
        hasLinkedUser: member.person.userId !== null,
      },
      role: this.toSharedTeamRole(member.role),
      isActive: member.isActive,
      skills: this.toSkillDtos(member.skills, activeFunctionsOnly),
      allowedCombinations: this.toCombinationDtos(member.allowedCombinations, activeFunctionsOnly),
      createdAt: member.createdAt.toISOString(),
      updatedAt: member.updatedAt.toISOString(),
    };
  }
}
