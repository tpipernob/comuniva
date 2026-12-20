import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChurchRole,
  ErrorCode,
  normalizeEmail,
  type AuthSessionDto,
  type ChurchDto,
  type UpdateChurchInput,
} from '@comuniva/shared';
import { ChurchRole as PrismaChurchRole, Prisma, type User } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { EnvConfig } from '../../config/env.schema';
import type { IdentityContextResolver, VerifiedAuthToken } from './ports/auth-token-verifier.port';

const CHURCH_CACHE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class IdentityService implements IdentityContextResolver {
  private readonly churchIdCache = new Map<string, { id: string; expiresAt: number }>();
  private readonly churchIdInFlight = new Map<string, Promise<{ id: string } | null>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async resolveFromVerifiedToken(token: VerifiedAuthToken): Promise<AuthenticatedContext> {
    const defaultChurchSlug = this.configService
      .get('DEFAULT_CHURCH_SLUG', { infer: true })
      .trim()
      .toLowerCase();

    const churchId = await this.resolveDefaultChurchId(defaultChurchSlug);

    if (!churchId) {
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        'Igreja padrão não configurada. Execute o seed inicial.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const email = normalizeEmail(token.email);
    const byAuthId = await this.prisma.user.findUnique({
      where: { authUserId: token.subject },
      include: {
        memberships: {
          where: { churchId },
          select: { role: true },
        },
      },
    });

    if (byAuthId) {
      if (!byAuthId.isActive) {
        throw new AppException(
          ErrorCode.USER_INACTIVE,
          'Sua conta está desativada. Procure o líder do ministério.',
          HttpStatus.FORBIDDEN,
        );
      }

      const existingMembership = byAuthId.memberships?.[0];
      const membership =
        existingMembership ?? (await this.findOrCreateMembership(churchId, byAuthId.id));

      return {
        userId: byAuthId.id,
        authUserId: token.subject,
        email: byAuthId.email,
        churchId,
        role: this.toSharedRole(membership.role),
      };
    }

    const user = await this.provisionOrLinkUserByEmail(token, email);

    if (!user.isActive) {
      throw new AppException(
        ErrorCode.USER_INACTIVE,
        'Sua conta está desativada. Procure o líder do ministério.',
        HttpStatus.FORBIDDEN,
      );
    }

    const membership = await this.findOrCreateMembership(churchId, user.id);

    return {
      userId: user.id,
      authUserId: token.subject,
      email: user.email,
      churchId,
      role: this.toSharedRole(membership.role),
    };
  }

  private async resolveDefaultChurchId(slug: string): Promise<string | null> {
    const cached = this.churchIdCache.get(slug);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.id;
    }

    let inFlight = this.churchIdInFlight.get(slug);
    if (!inFlight) {
      inFlight = this.prisma.church
        .findUnique({
          where: { slug },
          select: { id: true },
        })
        .finally(() => {
          this.churchIdInFlight.delete(slug);
        });
      this.churchIdInFlight.set(slug, inFlight);
    }

    const church = await inFlight;
    if (!church) {
      return null;
    }

    this.churchIdCache.set(slug, {
      id: church.id,
      expiresAt: Date.now() + CHURCH_CACHE_TTL_MS,
    });
    return church.id;
  }

  async getSession(actor: AuthenticatedContext): Promise<AuthSessionDto> {
    const membership = await this.prisma.churchMembership.findUnique({
      where: {
        churchId_userId: {
          churchId: actor.churchId,
          userId: actor.userId,
        },
      },
      include: {
        user: true,
        church: true,
      },
    });

    if (!membership) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Vínculo com a igreja não encontrado.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (!membership.user.isActive) {
      throw new AppException(
        ErrorCode.USER_INACTIVE,
        'Sua conta está desativada. Procure o líder do ministério.',
        HttpStatus.FORBIDDEN,
      );
    }

    return {
      user: {
        id: membership.user.id,
        email: membership.user.email,
        name: membership.user.name,
        avatarUrl: membership.user.avatarUrl,
      },
      church: this.toChurchDto(membership.church),
      role: this.toSharedRole(membership.role),
    };
  }

  async getCurrentChurch(churchId: string): Promise<ChurchDto> {
    const church = await this.prisma.church.findUnique({
      where: { id: churchId },
    });

    if (!church) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Igreja não encontrada.', HttpStatus.NOT_FOUND);
    }

    return this.toChurchDto(church);
  }

  async updateCurrentChurch(churchId: string, input: UpdateChurchInput): Promise<ChurchDto> {
    try {
      const updated = await this.prisma.church.update({
        where: { id: churchId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        },
      });
      return this.toChurchDto(updated);
    } catch (error) {
      if (this.isRecordNotFoundError(error)) {
        throw new AppException(ErrorCode.NOT_FOUND, 'Igreja não encontrada.', HttpStatus.NOT_FOUND);
      }
      throw error;
    }
  }

  private async provisionOrLinkUserByEmail(token: VerifiedAuthToken, email: string): Promise<User> {
    const byEmail = await this.prisma.user.findUnique({
      where: { email },
    });
    if (byEmail) {
      return this.linkExistingUser(byEmail, token);
    }

    const fallbackName = email.split('@')[0] || 'Membro';
    const displayName = token.name?.trim().slice(0, 120) || fallbackName;

    try {
      return await this.prisma.user.create({
        data: {
          authUserId: token.subject,
          email,
          name: displayName,
          avatarUrl: token.avatarUrl ?? null,
          isActive: true,
        },
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      // Concurrent first-login request already created the user; recover idempotently.
      const racedUser =
        (await this.prisma.user.findUnique({ where: { authUserId: token.subject } })) ??
        (await this.prisma.user.findUnique({ where: { email } }));
      if (!racedUser) {
        throw error;
      }
      return racedUser.authUserId ? racedUser : this.linkExistingUser(racedUser, token);
    }
  }

  private async linkExistingUser(existing: User, token: VerifiedAuthToken): Promise<User> {
    if (!existing.isActive) {
      throw new AppException(
        ErrorCode.USER_INACTIVE,
        'Sua conta está desativada. Procure o líder do ministério.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (existing.authUserId && existing.authUserId !== token.subject) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Este e-mail já está vinculado a outra conta de autenticação.',
        HttpStatus.CONFLICT,
      );
    }

    if (existing.authUserId === token.subject) {
      return existing;
    }

    try {
      return await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          authUserId: token.subject,
          ...(token.avatarUrl && !existing.avatarUrl ? { avatarUrl: token.avatarUrl } : {}),
        },
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      const refetched = await this.prisma.user.findUnique({ where: { id: existing.id } });
      if (!refetched || refetched.authUserId !== token.subject) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Este e-mail já está vinculado a outra conta de autenticação.',
          HttpStatus.CONFLICT,
        );
      }
      return refetched;
    }
  }

  private async findOrCreateMembership(
    churchId: string,
    userId: string,
  ): Promise<{ role: PrismaChurchRole }> {
    try {
      // Empty `update` preserves pre-assigned ADMIN/LEADER roles while auto-provisioning new users as MEMBER.
      return await this.prisma.churchMembership.upsert({
        where: {
          churchId_userId: { churchId, userId },
        },
        update: {},
        create: {
          churchId,
          userId,
          role: PrismaChurchRole.MEMBER,
        },
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
      const racedMembership = await this.prisma.churchMembership.findUnique({
        where: { churchId_userId: { churchId, userId } },
      });
      if (!racedMembership) {
        throw error;
      }
      return racedMembership;
    }
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private isRecordNotFoundError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
  }

  private toSharedRole(role: PrismaChurchRole): ChurchRole {
    return ChurchRole[role];
  }

  private toChurchDto(church: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
  }): ChurchDto {
    return {
      id: church.id,
      name: church.name,
      slug: church.slug,
      timezone: church.timezone,
    };
  }
}
