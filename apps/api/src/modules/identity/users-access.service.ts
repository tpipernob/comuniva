import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  ErrorCode,
  normalizeEmail,
  type ChurchAccessAuditLogDto,
  type ChurchUserDto,
  type ChurchUsersSummaryDto,
  type ListChurchAccessAuditLogsQuery,
  type ListChurchUsersQuery,
  type MemberAccountAccessSummaryDto,
  type PaginatedChurchAccessAuditLogsResponse,
  type PaginatedChurchUsersResponse,
  type PreRegisterChurchUserInput,
  type UpdateChurchUserRoleInput,
  type UpdateChurchUserStatusInput,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  ChurchRole as PrismaChurchRole,
  Prisma,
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

@Injectable()
export class UsersAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(
    churchId: string,
    query: ListChurchUsersQuery,
  ): Promise<PaginatedChurchUsersResponse> {
    const { page, pageSize, search, role, status } = query;
    const skip = (page - 1) * pageSize;

    const userWhere: Prisma.UserWhereInput = {
      ...(status === ChurchUserAccessStatus.ACTIVE
        ? { isActive: true, authUserId: { not: null } }
        : status === ChurchUserAccessStatus.PENDING_FIRST_LOGIN
          ? { isActive: true, authUserId: null }
          : status === ChurchUserAccessStatus.INACTIVE
            ? { isActive: false }
            : {}),
      ...(search !== undefined
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const where: Prisma.ChurchMembershipWhereInput = {
      churchId,
      ...(role !== undefined ? { role: PrismaChurchRole[role] } : {}),
      ...(Object.keys(userWhere).length > 0 ? { user: userWhere } : {}),
    };

    const [memberships, totalItems, allMembershipsForSummary] = await Promise.all([
      this.prisma.churchMembership.findMany({
        where,
        include: { user: true },
        orderBy: [{ user: { isActive: 'desc' } }, { role: 'asc' }, { user: { name: 'asc' } }],
        skip,
        take: pageSize,
      }),
      this.prisma.churchMembership.count({ where }),
      this.prisma.churchMembership.findMany({
        where: { churchId },
        select: {
          role: true,
          user: {
            select: {
              isActive: true,
              authUserId: true,
            },
          },
        },
      }),
    ]);

    const summary = this.computeSummary(allMembershipsForSummary);

    return {
      data: memberships.map((membership) => this.toChurchUserDto(membership)),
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

        return membership;
      });

      return this.toChurchUserDto(created);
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

    return this.toChurchUserDto(updated);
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

        // Demote to MEMBER on deactivation so a future reactivation never restores elevated access by accident.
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

    return this.toChurchUserDto(updated);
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
    rows: Array<{
      role: PrismaChurchRole;
      user: { isActive: boolean; authUserId: string | null };
    }>,
  ): ChurchUsersSummaryDto {
    let activeAdmins = 0;
    let activeLeaders = 0;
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
      } else if (row.role === PrismaChurchRole.LEADER) {
        activeLeaders += 1;
      } else {
        activeMembers += 1;
      }
    }

    return {
      totalUsers: rows.length,
      activeAdmins,
      activeLeaders,
      activeMembers,
      pendingFirstLogin,
      inactiveUsers,
    };
  }

  private toChurchUserDto(membership: MembershipWithUser): ChurchUserDto {
    const hasLoggedIn = membership.user.authUserId !== null;
    const status: ChurchUserAccessStatus = !membership.user.isActive
      ? ChurchUserAccessStatus.INACTIVE
      : hasLoggedIn
        ? ChurchUserAccessStatus.ACTIVE
        : ChurchUserAccessStatus.PENDING_FIRST_LOGIN;

    return {
      id: membership.user.id,
      email: membership.user.email,
      name: membership.user.name,
      avatarUrl: membership.user.avatarUrl,
      role: ChurchRole[membership.role],
      isActive: membership.user.isActive,
      hasLoggedIn,
      status,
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
      targetName: log.targetName,
      targetEmail: log.targetEmail,
      previousRole: log.previousRole ? ChurchRole[log.previousRole] : null,
      newRole: log.newRole ? ChurchRole[log.newRole] : null,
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
