import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  ErrorCode,
  MinistryCode,
  UserMinistryFilter,
  normalizeEmail,
  type ChurchAccessAuditLogDto,
  type ChurchUserDto,
  type ChurchUsersSummaryDto,
  type KidsMinistryRole,
  type ListChurchAccessAuditLogsQuery,
  type ListChurchUsersQuery,
  type MemberAccountAccessSummaryDto,
  type PaginatedChurchAccessAuditLogsResponse,
  type PaginatedChurchUsersResponse,
  type PreRegisterChurchUserInput,
  type UpdateChurchUserRoleInput,
  type UpdateChurchUserStatusInput,
  type UpdateMinistriesAssignmentInput,
  type UserMinistrySummaryDto,
  type WorshipMinistryRole,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  ChurchRole as PrismaChurchRole,
  KidsTeamRole as PrismaKidsTeamRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
  Prisma,
  WorshipTeamRole as PrismaWorshipTeamRole,
  type ChurchAccessAuditLog,
  type ChurchMembership,
  type User,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';

type MembershipWithUser = ChurchMembership & {
  user: User;
};

interface UserMinistryInfo {
  personId: string | null;
  personFullName?: string | null;
  personDisplayName?: string | null;
  ministries: UserMinistrySummaryDto[];
}

interface AuditTargetSnapshot {
  personId: string;
  userId: string | null;
  name: string;
  email: string | null;
}

@Injectable()
export class UsersAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(
    churchId: string,
    query: ListChurchUsersQuery,
  ): Promise<PaginatedChurchUsersResponse> {
    const { page, pageSize, search, role, status, ministry } = query;
    const normalizedSearch = search?.toLowerCase();

    const allMemberships = await this.prisma.churchMembership.findMany({
      where: { churchId },
      include: { user: true },
      orderBy: [{ user: { isActive: 'desc' } }, { role: 'asc' }, { user: { name: 'asc' } }],
    });

    const ministryMap = await this.buildUserMinistryMap(churchId, allMemberships);
    const summary = this.computeSummary(allMemberships, ministryMap);

    const filtered = allMemberships.filter((membership) => {
      const user = membership.user;
      const hasLoggedIn = user.authUserId !== null;
      const userStatus: ChurchUserAccessStatus = !user.isActive
        ? ChurchUserAccessStatus.INACTIVE
        : hasLoggedIn
          ? ChurchUserAccessStatus.ACTIVE
          : ChurchUserAccessStatus.PENDING_FIRST_LOGIN;

      if (role !== undefined && membership.role !== PrismaChurchRole[role]) {
        return false;
      }

      if (status !== undefined && userStatus !== status) {
        return false;
      }

      if (normalizedSearch !== undefined) {
        const info = ministryMap.get(user.id);
        const matchesName = user.name.toLowerCase().includes(normalizedSearch);
        const matchesPersonFullName = Boolean(
          info?.personFullName?.toLowerCase().includes(normalizedSearch),
        );
        const matchesPersonDisplayName = Boolean(
          info?.personDisplayName?.toLowerCase().includes(normalizedSearch),
        );
        const matchesEmail = user.email.toLowerCase().includes(normalizedSearch);
        if (
          !matchesName &&
          !matchesPersonFullName &&
          !matchesPersonDisplayName &&
          !matchesEmail
        ) {
          return false;
        }
      }

      if (ministry !== undefined) {
        const info = ministryMap.get(user.id);
        const ministries = info?.ministries ?? [];
        if (ministry === UserMinistryFilter.WORSHIP) {
          if (!ministries.some((m) => m.ministry === MinistryCode.WORSHIP)) return false;
        } else if (ministry === UserMinistryFilter.KIDS) {
          if (!ministries.some((m) => m.ministry === MinistryCode.KIDS)) return false;
        } else if (ministry === UserMinistryFilter.MINISTRY_LEADER) {
          if (!ministries.some((m) => m.role === 'LEADER')) return false;
        } else if (ministry === UserMinistryFilter.ANY) {
          if (ministries.length === 0) return false;
        } else if (ministry === UserMinistryFilter.NONE) {
          if (ministries.length > 0) return false;
        }
      }

      return true;
    });

    const totalItems = filtered.length;
    const start = (page - 1) * pageSize;
    const paged = filtered.slice(start, start + pageSize);

    return {
      data: paged.map((membership) =>
        this.toChurchUserDto(membership, ministryMap.get(membership.user.id)),
      ),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
      },
      summary,
    };
  }

  async preRegisterUser(
    actor: AuthenticatedContext,
    input: PreRegisterChurchUserInput,
  ): Promise<ChurchUserDto> {
    const email = normalizeEmail(input.email);
    const prismaRole = PrismaChurchRole[input.role];
    const actorSnapshot = this.resolveActorSnapshot(actor);
    const requestedMinistries = input.ministries;
    const hasInitialMinistry = Boolean(
      requestedMinistries &&
        (requestedMinistries.worshipRole || requestedMinistries.kidsRole),
    );

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        let user = await tx.user.findUnique({ where: { email } });

        if (user) {
          const existingMembership = await tx.churchMembership.findUnique({
            where: {
              churchId_userId: {
                churchId: actor.churchId,
                userId: user.id,
              },
            },
          });

          if (existingMembership) {
            throw new AppException(
              ErrorCode.CONFLICT,
              'Já existe uma conta cadastrada com este e-mail nesta igreja.',
              HttpStatus.CONFLICT,
            );
          }

          if (!user.isActive) {
            throw new AppException(
              ErrorCode.CONFLICT,
              'Este e-mail pertence a uma conta desativada.',
              HttpStatus.CONFLICT,
            );
          }
        } else {
          user = await tx.user.create({
            data: {
              email,
              name: input.name,
              authUserId: null,
              avatarUrl: null,
              isActive: true,
            },
          });
        }

        const membership = await tx.churchMembership.create({
          data: {
            churchId: actor.churchId,
            userId: user.id,
            role: prismaRole,
          },
          include: { user: true },
        });

        await tx.churchAccessAuditLog.create({
          data: {
            churchId: actor.churchId,
            actorUserId: actorSnapshot.userId,
            actorName: actorSnapshot.name,
            actorEmail: actorSnapshot.email,
            targetUserId: user.id,
            targetName: user.name,
            targetEmail: user.email,
            action: PrismaChurchAccessAuditAction.PRE_REGISTERED,
            previousRole: null,
            newRole: prismaRole,
          },
        });

        let ministryInfo: UserMinistryInfo = { personId: null, ministries: [] };
        if (hasInitialMinistry && requestedMinistries) {
          const person = await this.ensureActivePersonForUserTx(tx, actor.churchId, user);
          await this.syncPersonMinistriesTx(
            tx,
            actor,
            {
              personId: person.id,
              userId: user.id,
              name: person.fullName,
              email: person.email ?? user.email,
            },
            requestedMinistries,
          );
          ministryInfo = await this.loadPersonMinistriesInfoTx(tx, actor.churchId, person.id);
        }

        return { membership, ministryInfo };
      });

      return this.toChurchUserDto(created.membership, created.ministryInfo);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Já existe uma conta cadastrada com este e-mail nesta igreja.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async updateUserRole(
    actor: AuthenticatedContext,
    targetUserId: string,
    input: UpdateChurchUserRoleInput,
  ): Promise<ChurchUserDto> {
    if (targetUserId === actor.userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não pode alterar o seu próprio papel. Peça a outro administrador.',
        HttpStatus.FORBIDDEN,
      );
    }

    const nextRole = PrismaChurchRole[input.role];
    const actorSnapshot = this.resolveActorSnapshot(actor);

    const updated = await this.prisma.$transaction(async (tx) => {
      const membership = await tx.churchMembership.findUnique({
        where: {
          churchId_userId: {
            churchId: actor.churchId,
            userId: targetUserId,
          },
        },
        include: { user: true },
      });

      if (!membership) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Conta de usuário não encontrada nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (!membership.user.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Não é possível alterar o papel de uma conta desativada. Reative a conta primeiro.',
          HttpStatus.CONFLICT,
        );
      }

      if (membership.role === nextRole) {
        return membership;
      }

      if (membership.role === PrismaChurchRole.ADMIN && nextRole !== PrismaChurchRole.ADMIN) {
        await this.ensureAnotherActiveAdminExists(tx, actor.churchId);
      }

      const saved = await tx.churchMembership.update({
        where: {
          churchId_userId: {
            churchId: actor.churchId,
            userId: targetUserId,
          },
        },
        data: { role: nextRole },
        include: { user: true },
      });

      await tx.churchAccessAuditLog.create({
        data: {
          churchId: actor.churchId,
          actorUserId: actorSnapshot.userId,
          actorName: actorSnapshot.name,
          actorEmail: actorSnapshot.email,
          targetUserId: saved.user.id,
          targetName: saved.user.name,
          targetEmail: saved.user.email,
          action: PrismaChurchAccessAuditAction.ROLE_CHANGED,
          previousRole: membership.role,
          newRole: nextRole,
        },
      });

      return saved;
    });

    const ministryMap = await this.buildUserMinistryMap(actor.churchId, [updated]);
    return this.toChurchUserDto(updated, ministryMap.get(updated.user.id));
  }

  async updateUserStatus(
    actor: AuthenticatedContext,
    targetUserId: string,
    input: UpdateChurchUserStatusInput,
  ): Promise<ChurchUserDto> {
    if (targetUserId === actor.userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não pode desativar ou alterar o status da sua própria conta.',
        HttpStatus.FORBIDDEN,
      );
    }

    const actorSnapshot = this.resolveActorSnapshot(actor);

    const updated = await this.prisma.$transaction(async (tx) => {
      const membership = await tx.churchMembership.findUnique({
        where: {
          churchId_userId: {
            churchId: actor.churchId,
            userId: targetUserId,
          },
        },
        include: { user: true },
      });

      if (!membership) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Conta de usuário não encontrada nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (membership.user.isActive === input.isActive) {
        return membership;
      }

      if (!input.isActive) {
        if (membership.role === PrismaChurchRole.ADMIN) {
          await this.ensureAnotherActiveAdminExists(tx, actor.churchId);
        }

        const updatedUser = await tx.user.update({
          where: { id: targetUserId },
          data: { isActive: false },
        });

        // Demote to MEMBER on deactivation so a future reactivation never restores ADMIN by accident.
        const savedMembership = await tx.churchMembership.update({
          where: {
            churchId_userId: {
              churchId: actor.churchId,
              userId: targetUserId,
            },
          },
          data: { role: PrismaChurchRole.MEMBER },
        });

        await tx.churchAccessAuditLog.create({
          data: {
            churchId: actor.churchId,
            actorUserId: actorSnapshot.userId,
            actorName: actorSnapshot.name,
            actorEmail: actorSnapshot.email,
            targetUserId: updatedUser.id,
            targetName: updatedUser.name,
            targetEmail: updatedUser.email,
            action: PrismaChurchAccessAuditAction.DEACTIVATED,
            previousRole: membership.role,
            newRole: PrismaChurchRole.MEMBER,
          },
        });

        return {
          ...savedMembership,
          user: updatedUser,
        };
      }

      const reactivatedUser = await tx.user.update({
        where: { id: targetUserId },
        data: { isActive: true },
      });

      await tx.churchAccessAuditLog.create({
        data: {
          churchId: actor.churchId,
          actorUserId: actorSnapshot.userId,
          actorName: actorSnapshot.name,
          actorEmail: actorSnapshot.email,
          targetUserId: reactivatedUser.id,
          targetName: reactivatedUser.name,
          targetEmail: reactivatedUser.email,
          action: PrismaChurchAccessAuditAction.REACTIVATED,
          previousRole: membership.role,
          newRole: membership.role,
        },
      });

      return {
        ...membership,
        user: reactivatedUser,
      };
    });

    const ministryMap = await this.buildUserMinistryMap(actor.churchId, [updated]);
    return this.toChurchUserDto(updated, ministryMap.get(updated.user.id));
  }

  async updateUserMinistries(
    actor: AuthenticatedContext,
    targetUserId: string,
    input: UpdateMinistriesAssignmentInput,
  ): Promise<ChurchUserDto> {
    const wantsAnyAssignment = Boolean(input.worshipRole || input.kidsRole);

    const result = await this.prisma.$transaction(async (tx) => {
      const membership = await tx.churchMembership.findUnique({
        where: {
          churchId_userId: {
            churchId: actor.churchId,
            userId: targetUserId,
          },
        },
        include: { user: true },
      });

      if (!membership) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Conta de usuário não encontrada nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (!membership.user.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Não é possível alterar ministérios de uma conta desativada. Reative a conta primeiro.',
          HttpStatus.CONFLICT,
        );
      }

      let person = await this.findExistingPersonForUserTx(tx, actor.churchId, membership.user);
      if (!person) {
        if (!wantsAnyAssignment) {
          return {
            membership,
            ministryInfo: { personId: null, ministries: [] } satisfies UserMinistryInfo,
          };
        }
        person = await this.ensureActivePersonForUserTx(tx, actor.churchId, membership.user);
      } else if (!person.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'O cadastro de pessoa está inativo. Reative a pessoa em Pessoas antes de vinculá-la a um ministério.',
          HttpStatus.CONFLICT,
        );
      } else if (person.userId === null) {
        person = await tx.person.update({
          where: { id: person.id },
          data: { userId: membership.user.id },
          select: { id: true, userId: true, fullName: true, email: true, isActive: true },
        });
        const normalizedFullName = person.fullName.trim().slice(0, 120);
        if (
          normalizedFullName &&
          membership.user.name !== normalizedFullName &&
          typeof tx.user?.update === 'function'
        ) {
          await tx.user.update({
            where: { id: membership.user.id },
            data: { name: normalizedFullName },
          });
        }
      }

      await this.syncPersonMinistriesTx(
        tx,
        actor,
        {
          personId: person.id,
          userId: membership.user.id,
          name: person.fullName,
          email: person.email ?? membership.user.email,
        },
        input,
      );

      const loadedMinistryInfo = await this.loadPersonMinistriesInfoTx(
        tx,
        actor.churchId,
        person.id,
      );
      const ministryInfo: UserMinistryInfo = {
        ...loadedMinistryInfo,
        personFullName: person.fullName,
      };
      return { membership, ministryInfo };
    });

    return this.toChurchUserDto(result.membership, result.ministryInfo);
  }

  async updatePersonMinistries(
    actor: AuthenticatedContext,
    personId: string,
    input: UpdateMinistriesAssignmentInput,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const person = await tx.person.findFirst({
        where: { id: personId, churchId: actor.churchId },
        select: { id: true, userId: true, fullName: true, email: true, isActive: true },
      });

      if (!person) {
        throw new AppException(
          ErrorCode.NOT_FOUND,
          'Pessoa não encontrada nesta igreja.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (!person.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Não é possível alterar ministérios de uma pessoa inativa.',
          HttpStatus.CONFLICT,
        );
      }

      await this.syncPersonMinistriesTx(
        tx,
        actor,
        {
          personId: person.id,
          userId: person.userId,
          name: person.fullName,
          email: person.email,
        },
        input,
      );
    });
  }

  async cancelPreRegistration(actor: AuthenticatedContext, targetUserId: string): Promise<void> {
    if (targetUserId === actor.userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não pode cancelar a sua própria conta.',
        HttpStatus.FORBIDDEN,
      );
    }

    const actorSnapshot = this.resolveActorSnapshot(actor);

    try {
      await this.prisma.$transaction(async (tx) => {
        const membership = await tx.churchMembership.findUnique({
          where: {
            churchId_userId: {
              churchId: actor.churchId,
              userId: targetUserId,
            },
          },
          include: { user: true },
        });

        if (!membership) {
          throw new AppException(
            ErrorCode.NOT_FOUND,
            'Conta de usuário não encontrada nesta igreja.',
            HttpStatus.NOT_FOUND,
          );
        }

        if (membership.user.authUserId !== null) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Apenas pré-cadastros que ainda não realizaram o primeiro acesso podem ser cancelados. Para contas já utilizadas, use a desativação.',
            HttpStatus.CONFLICT,
          );
        }

        if (membership.role === PrismaChurchRole.ADMIN && membership.user.isActive) {
          await this.ensureAnotherActiveAdminExists(tx, actor.churchId);
        }

        await tx.churchAccessAuditLog.create({
          data: {
            churchId: actor.churchId,
            actorUserId: actorSnapshot.userId,
            actorName: actorSnapshot.name,
            actorEmail: actorSnapshot.email,
            targetUserId: null,
            targetName: membership.user.name,
            targetEmail: membership.user.email,
            action: PrismaChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
            previousRole: membership.role,
            newRole: null,
          },
        });

        await tx.churchMembership.delete({
          where: {
            churchId_userId: {
              churchId: actor.churchId,
              userId: targetUserId,
            },
          },
        });

        const remainingMemberships = await tx.churchMembership.count({
          where: { userId: targetUserId },
        });

        if (remainingMemberships === 0) {
          await tx.user.delete({ where: { id: targetUserId } });
        }
      });
    } catch (error) {
      if (this.isForeignKeyConstraintError(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Não foi possível excluir este pré-cadastro porque ele possui registros vinculados.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  async listAuditLogs(
    churchId: string,
    query: ListChurchAccessAuditLogsQuery,
  ): Promise<PaginatedChurchAccessAuditLogsResponse> {
    const { page, pageSize, action, targetUserId } = query;
    const skip = (page - 1) * pageSize;

    const where: Prisma.ChurchAccessAuditLogWhereInput = {
      churchId,
      ...(action !== undefined ? { action: PrismaChurchAccessAuditAction[action] } : {}),
      ...(targetUserId !== undefined ? { targetUserId } : {}),
    };

    const [logs, totalItems] = await Promise.all([
      this.prisma.churchAccessAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.churchAccessAuditLog.count({ where }),
    ]);

    return {
      data: logs.map((log) => this.toAuditLogDto(log)),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize),
      },
    };
  }

  async getUserAccessSummaryInChurch(
    churchId: string,
    userId: string,
  ): Promise<MemberAccountAccessSummaryDto | null> {
    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: { churchId, userId },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            isActive: true,
            authUserId: true,
          },
        },
      },
    });

    if (!membership) {
      return null;
    }

    return {
      userId: membership.user.id,
      email: membership.user.email,
      role: ChurchRole[membership.role],
      isActive: membership.user.isActive,
      hasLoggedIn: membership.user.authUserId !== null,
    };
  }

  async getUserAccessSummaryByEmailInChurch(
    churchId: string,
    email: string,
  ): Promise<MemberAccountAccessSummaryDto | null> {
    const normalizedEmail = normalizeEmail(email);
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        isActive: true,
        authUserId: true,
      },
    });

    if (!user) {
      return null;
    }

    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: { churchId, userId: user.id },
      },
      select: {
        role: true,
      },
    });

    if (!membership) {
      return null;
    }

    return {
      userId: user.id,
      email: user.email,
      role: ChurchRole[membership.role],
      isActive: user.isActive,
      hasLoggedIn: user.authUserId !== null,
    };
  }

  // --- Internal helpers ---

  private async findExistingPersonForUserTx(
    tx: Prisma.TransactionClient,
    churchId: string,
    user: { id: string; email: string },
  ): Promise<{
    id: string;
    userId: string | null;
    fullName: string;
    email: string | null;
    isActive: boolean;
  } | null> {
    const byUserId = await tx.person.findFirst({
      where: { churchId, userId: user.id },
      select: { id: true, userId: true, fullName: true, email: true, isActive: true },
    });
    if (byUserId) {
      return byUserId;
    }

    const normalizedEmail = normalizeEmail(user.email);
    const byEmail = await tx.person.findFirst({
      where: { churchId, email: normalizedEmail },
      select: { id: true, userId: true, fullName: true, email: true, isActive: true },
    });

    if (byEmail && byEmail.userId && byEmail.userId !== user.id) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Já existe uma pessoa com este e-mail vinculada a outra conta nesta igreja.',
        HttpStatus.CONFLICT,
      );
    }

    return byEmail;
  }

  private async ensureActivePersonForUserTx(
    tx: Prisma.TransactionClient,
    churchId: string,
    user: { id: string; email: string; name: string },
  ): Promise<{
    id: string;
    userId: string | null;
    fullName: string;
    email: string | null;
    isActive: boolean;
  }> {
    const existing = await this.findExistingPersonForUserTx(tx, churchId, user);
    if (existing) {
      if (!existing.isActive) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'O cadastro de pessoa está inativo. Reative a pessoa em Pessoas antes de vinculá-la a um ministério.',
          HttpStatus.CONFLICT,
        );
      }
      if (existing.userId === null) {
        const linked = await tx.person.update({
          where: { id: existing.id },
          data: { userId: user.id },
          select: { id: true, userId: true, fullName: true, email: true, isActive: true },
        });
        const normalizedFullName = linked.fullName.trim().slice(0, 120);
        if (
          normalizedFullName &&
          user.name !== normalizedFullName &&
          typeof tx.user?.update === 'function'
        ) {
          await tx.user.update({
            where: { id: user.id },
            data: { name: normalizedFullName },
          });
        }
        return linked;
      }
      return existing;
    }

    return tx.person.create({
      data: {
        churchId,
        userId: user.id,
        fullName: user.name.trim().slice(0, 120),
        email: normalizeEmail(user.email),
        affiliation: PrismaPersonAffiliation.CHURCH,
        membershipStatus: PrismaPersonMembershipStatus.MEMBER,
        isActive: true,
      },
      select: { id: true, userId: true, fullName: true, email: true, isActive: true },
    });
  }

  private async syncPersonMinistriesTx(
    tx: Prisma.TransactionClient,
    actor: AuthenticatedContext,
    target: AuditTargetSnapshot,
    input: {
      worshipRole?: WorshipMinistryRole | null;
      kidsRole?: KidsMinistryRole | null;
    },
  ): Promise<void> {
    const actorSnapshot = this.resolveActorSnapshot(actor);

    if (input.worshipRole !== undefined) {
      const existing = await tx.worshipTeamMember.findUnique({
        where: {
          churchId_personId: {
            churchId: actor.churchId,
            personId: target.personId,
          },
        },
        select: { id: true, role: true, isActive: true },
      });

      if (input.worshipRole === null) {
        if (existing && existing.isActive) {
          await tx.worshipTeamMember.update({
            where: { id: existing.id },
            data: { isActive: false },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_REMOVED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: existing.role,
              newMinistryRole: null,
            },
          });
        }
      } else {
        const nextRole = PrismaWorshipTeamRole[input.worshipRole];
        if (!existing) {
          await tx.worshipTeamMember.create({
            data: {
              churchId: actor.churchId,
              personId: target.personId,
              role: nextRole,
              isActive: true,
            },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: null,
              newMinistryRole: nextRole,
            },
          });
        } else if (!existing.isActive) {
          await tx.worshipTeamMember.update({
            where: { id: existing.id },
            data: { isActive: true, role: nextRole },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.WORSHIP,
              previousMinistryRole: null,
              newMinistryRole: nextRole,
            },
          });
        } else if (existing.role !== nextRole) {
          await tx.worshipTeamMember.update({
            where: { id: existing.id },
            data: { role: nextRole },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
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
    }

    if (input.kidsRole !== undefined) {
      const existing = await tx.kidsTeamMember.findUnique({
        where: {
          churchId_personId: {
            churchId: actor.churchId,
            personId: target.personId,
          },
        },
        select: { id: true, role: true, isActive: true },
      });

      if (input.kidsRole === null) {
        if (existing && existing.isActive) {
          await tx.kidsTeamMember.update({
            where: { id: existing.id },
            data: { isActive: false },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_REMOVED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.KIDS,
              previousMinistryRole: existing.role,
              newMinistryRole: null,
            },
          });
        }
      } else {
        const nextRole = PrismaKidsTeamRole[input.kidsRole];
        if (!existing) {
          await tx.kidsTeamMember.create({
            data: {
              churchId: actor.churchId,
              personId: target.personId,
              role: nextRole,
              isActive: true,
            },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.KIDS,
              previousMinistryRole: null,
              newMinistryRole: nextRole,
            },
          });
        } else if (!existing.isActive) {
          await tx.kidsTeamMember.update({
            where: { id: existing.id },
            data: { isActive: true, role: nextRole },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.KIDS,
              previousMinistryRole: null,
              newMinistryRole: nextRole,
            },
          });
        } else if (existing.role !== nextRole) {
          await tx.kidsTeamMember.update({
            where: { id: existing.id },
            data: { role: nextRole },
          });
          await tx.churchAccessAuditLog.create({
            data: {
              churchId: actor.churchId,
              actorUserId: actorSnapshot.userId,
              actorName: actorSnapshot.name,
              actorEmail: actorSnapshot.email,
              targetUserId: target.userId,
              targetPersonId: target.personId,
              targetName: target.name,
              targetEmail: target.email,
              action: PrismaChurchAccessAuditAction.MINISTRY_ROLE_CHANGED,
              previousRole: null,
              newRole: null,
              ministry: MinistryCode.KIDS,
              previousMinistryRole: existing.role,
              newMinistryRole: nextRole,
            },
          });
        }
      }
    }
  }

  private async loadPersonMinistriesInfoTx(
    tx: Prisma.TransactionClient,
    churchId: string,
    personId: string,
  ): Promise<UserMinistryInfo> {
    const [worship, kids] = await Promise.all([
      tx.worshipTeamMember.findUnique({
        where: { churchId_personId: { churchId, personId } },
        select: { role: true, isActive: true },
      }),
      tx.kidsTeamMember.findUnique({
        where: { churchId_personId: { churchId, personId } },
        select: { role: true, isActive: true },
      }),
    ]);

    const ministries: UserMinistrySummaryDto[] = [];
    if (worship?.isActive) {
      ministries.push({ ministry: MinistryCode.WORSHIP, role: worship.role });
    }
    if (kids?.isActive) {
      ministries.push({ ministry: MinistryCode.KIDS, role: kids.role });
    }

    return { personId, ministries };
  }

  private async buildUserMinistryMap(
    churchId: string,
    memberships: MembershipWithUser[],
  ): Promise<Map<string, UserMinistryInfo>> {
    const result = new Map<string, UserMinistryInfo>();
    if (
      memberships.length === 0 ||
      typeof this.prisma.person?.findMany !== 'function'
    ) {
      return result;
    }

    const userIds = memberships.map((m) => m.user.id);
    const emails = memberships.map((m) => normalizeEmail(m.user.email));

    const [people, worshipMembers, kidsMembers] = await Promise.all([
      this.prisma.person.findMany({
        where: {
          churchId,
          OR: [{ userId: { in: userIds } }, { email: { in: emails } }],
        },
        select: {
          id: true,
          userId: true,
          email: true,
          isActive: true,
          fullName: true,
          displayName: true,
        },
      }),
      typeof this.prisma.worshipTeamMember?.findMany === 'function'
        ? this.prisma.worshipTeamMember.findMany({
            where: { churchId, isActive: true, person: { isActive: true } },
            select: { personId: true, role: true },
          })
        : Promise.resolve([]),
      typeof this.prisma.kidsTeamMember?.findMany === 'function'
        ? this.prisma.kidsTeamMember.findMany({
            where: { churchId, isActive: true, person: { isActive: true } },
            select: { personId: true, role: true },
          })
        : Promise.resolve([]),
    ]);

    const personByUserId = new Map<
      string,
      { id: string; isActive: boolean; fullName?: string; displayName?: string | null }
    >();
    const personByEmail = new Map<
      string,
      { id: string; isActive: boolean; fullName?: string; displayName?: string | null }
    >();
    for (const person of people) {
      const entry = {
        id: person.id,
        isActive: person.isActive,
        fullName: person.fullName,
        displayName: person.displayName ?? null,
      };
      if (person.userId) {
        personByUserId.set(person.userId, entry);
      }
      if (person.email) {
        personByEmail.set(normalizeEmail(person.email), entry);
      }
    }

    const worshipByPersonId = new Map(worshipMembers.map((m) => [m.personId, m.role]));
    const kidsByPersonId = new Map(kidsMembers.map((m) => [m.personId, m.role]));

    for (const membership of memberships) {
      const person =
        personByUserId.get(membership.user.id) ??
        personByEmail.get(normalizeEmail(membership.user.email)) ??
        null;

      const ministries: UserMinistrySummaryDto[] = [];
      if (person?.isActive) {
        const worshipRole = worshipByPersonId.get(person.id);
        if (worshipRole) {
          ministries.push({ ministry: MinistryCode.WORSHIP, role: worshipRole });
        }
        const kidsRole = kidsByPersonId.get(person.id);
        if (kidsRole) {
          ministries.push({ ministry: MinistryCode.KIDS, role: kidsRole });
        }
      }

      result.set(membership.user.id, {
        personId: person?.id ?? null,
        personFullName: person?.isActive ? (person.fullName ?? null) : null,
        personDisplayName: person?.isActive ? (person.displayName ?? null) : null,
        ministries,
      });
    }

    return result;
  }

  private async ensureAnotherActiveAdminExists(
    tx: Prisma.TransactionClient,
    churchId: string,
  ): Promise<void> {
    const activeAdmins = await tx.churchMembership.count({
      where: {
        churchId,
        role: PrismaChurchRole.ADMIN,
        user: { isActive: true },
      },
    });

    if (activeAdmins <= 1) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'A igreja precisa manter pelo menos um administrador ativo.',
        HttpStatus.CONFLICT,
      );
    }
  }

  private resolveActorSnapshot(actor: AuthenticatedContext): {
    userId: string;
    name: string;
    email: string;
  } {
    return {
      userId: actor.userId,
      name: actor.userProfile?.name?.trim() || actor.email,
      email: actor.email,
    };
  }

  private computeSummary(
    rows: MembershipWithUser[],
    ministryMap: Map<string, UserMinistryInfo>,
  ): ChurchUsersSummaryDto {
    let activeAdmins = 0;
    let ministryLeaders = 0;
    let activeMembers = 0;
    let pendingFirstLogin = 0;
    let inactiveUsers = 0;

    for (const row of rows) {
      if (!row.user.isActive) {
        inactiveUsers += 1;
        continue;
      }

      if (row.user.authUserId === null) {
        pendingFirstLogin += 1;
      }

      if (row.role === PrismaChurchRole.ADMIN) {
        activeAdmins += 1;
      } else {
        activeMembers += 1;
      }

      const info = ministryMap.get(row.user.id);
      if (info?.ministries.some((m) => m.role === 'LEADER')) {
        ministryLeaders += 1;
      }
    }

    return {
      totalUsers: rows.length,
      activeAdmins,
      ministryLeaders,
      activeMembers,
      pendingFirstLogin,
      inactiveUsers,
    };
  }

  private toChurchUserDto(
    membership: MembershipWithUser,
    ministryInfo?: UserMinistryInfo,
  ): ChurchUserDto {
    const hasLoggedIn = membership.user.authUserId !== null;
    const status: ChurchUserAccessStatus = !membership.user.isActive
      ? ChurchUserAccessStatus.INACTIVE
      : hasLoggedIn
        ? ChurchUserAccessStatus.ACTIVE
        : ChurchUserAccessStatus.PENDING_FIRST_LOGIN;

    return {
      id: membership.user.id,
      email: membership.user.email,
      name: ministryInfo?.personFullName?.trim().slice(0, 120) || membership.user.name,
      avatarUrl: membership.user.avatarUrl,
      role: ChurchRole[membership.role],
      isActive: membership.user.isActive,
      hasLoggedIn,
      status,
      personId: ministryInfo?.personId ?? null,
      ministries: ministryInfo?.ministries ?? [],
      createdAt: membership.user.createdAt.toISOString(),
      updatedAt: membership.user.updatedAt.toISOString(),
    };
  }

  private toAuditLogDto(log: ChurchAccessAuditLog): ChurchAccessAuditLogDto {
    return {
      id: log.id,
      action: ChurchAccessAuditAction[log.action],
      actorUserId: log.actorUserId,
      actorName: log.actorName,
      actorEmail: log.actorEmail,
      targetUserId: log.targetUserId,
      targetPersonId: log.targetPersonId ?? null,
      targetName: log.targetName,
      targetEmail: log.targetEmail ?? null,
      previousRole: log.previousRole ? ChurchRole[log.previousRole] : null,
      newRole: log.newRole ? ChurchRole[log.newRole] : null,
      ministry: log.ministry ? (log.ministry as MinistryCode) : null,
      previousMinistryRole: log.previousMinistryRole ?? null,
      newMinistryRole: log.newMinistryRole ?? null,
      createdAt: log.createdAt.toISOString(),
    };
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private isForeignKeyConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
  }
}
