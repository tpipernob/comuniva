import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChurchRole,
  ErrorCode,
  normalizeEmail,
  type AuthSessionAccessDto,
  type AuthSessionDto,
  type ChurchDto,
  type KidsMinistryRole,
  type UpdateChurchInput,
  type WorshipMinistryRole,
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
  private readonly churchBySlugCache = new Map<string, { church: ChurchDto; expiresAt: number }>();
  private readonly churchByIdCache = new Map<string, { church: ChurchDto; expiresAt: number }>();
  private readonly churchBySlugInFlight = new Map<string, Promise<ChurchDto | null>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async resolveFromVerifiedToken(token: VerifiedAuthToken): Promise<AuthenticatedContext> {
    const defaultChurchSlug = this.configService
      .get('DEFAULT_CHURCH_SLUG', { infer: true })
      .trim()
      .toLowerCase();

    const church = await this.resolveDefaultChurch(defaultChurchSlug);

    if (!church) {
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
          where: { churchId: church.id },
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
        existingMembership ?? (await this.findOrCreateMembership(church.id, byAuthId.id));

      return {
        userId: byAuthId.id,
        authUserId: token.subject,
        email: byAuthId.email,
        churchId: church.id,
        role: this.toSharedRole(membership.role),
        userProfile: {
          name: byAuthId.name,
          avatarUrl: byAuthId.avatarUrl,
        },
      };
    }

    const user = await this.provisionOrLinkUserByEmail(church.id, token, email);

    if (!user.isActive) {
      throw new AppException(
        ErrorCode.USER_INACTIVE,
        'Sua conta está desativada. Procure o líder do ministério.',
        HttpStatus.FORBIDDEN,
      );
    }

    const membership = await this.findOrCreateMembership(church.id, user.id);

    return {
      userId: user.id,
      authUserId: token.subject,
      email: user.email,
      churchId: church.id,
      role: this.toSharedRole(membership.role),
      userProfile: {
        name: user.name,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  private async resolveDefaultChurch(slug: string): Promise<ChurchDto | null> {
    const cached = this.churchBySlugCache.get(slug);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.church;
    }

    let inFlight = this.churchBySlugInFlight.get(slug);
    if (!inFlight) {
      inFlight = this.prisma.church
        .findUnique({
          where: { slug },
          select: { id: true, name: true, slug: true, timezone: true },
        })
        .then((row) => (row ? this.toChurchDto(row) : null))
        .finally(() => {
          this.churchBySlugInFlight.delete(slug);
        });
      this.churchBySlugInFlight.set(slug, inFlight);
    }

    const church = await inFlight;
    if (!church) {
      return null;
    }

    this.cacheChurch(church);
    return church;
  }

  private cacheChurch(church: ChurchDto): void {
    const entry = {
      church,
      expiresAt: Date.now() + CHURCH_CACHE_TTL_MS,
    };
    this.churchBySlugCache.set(church.slug, entry);
    this.churchByIdCache.set(church.id, entry);
  }

  async getSession(actor: AuthenticatedContext): Promise<AuthSessionDto> {
    if (actor.userProfile) {
      const cached = this.churchByIdCache.get(actor.churchId);
      const [church, access] = await Promise.all([
        cached && Date.now() < cached.expiresAt
          ? Promise.resolve(cached.church)
          : this.getCurrentChurch(actor.churchId),
        this.resolveSessionAccess(actor.churchId, actor.userId, actor.email, actor.role),
      ]);

      return {
        user: {
          id: actor.userId,
          email: actor.email,
          name: actor.userProfile.name,
          avatarUrl: actor.userProfile.avatarUrl,
        },
        church,
        role: actor.role,
        access,
      };
    }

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

    const church = this.toChurchDto(membership.church);
    this.cacheChurch(church);
    const sharedRole = this.toSharedRole(membership.role);
    const access = await this.resolveSessionAccess(
      actor.churchId,
      membership.user.id,
      membership.user.email,
      sharedRole,
    );

    return {
      user: {
        id: membership.user.id,
        email: membership.user.email,
        name: membership.user.name,
        avatarUrl: membership.user.avatarUrl,
      },
      church,
      role: sharedRole,
      access,
    };
  }

  private async resolveSessionAccess(
    churchId: string,
    userId: string,
    email: string,
    role: ChurchRole,
  ): Promise<AuthSessionAccessDto> {
    const isAdmin = role === ChurchRole.ADMIN;
    const normalizedEmail = normalizeEmail(email);

    let person: { id: string; isActive: boolean } | null = null;
    if (typeof this.prisma.person?.findFirst === 'function') {
      person =
        (await this.prisma.person.findFirst({
          where: { churchId, userId },
          select: { id: true, isActive: true },
        })) ??
        (await this.prisma.person.findFirst({
          where: { churchId, email: normalizedEmail },
          select: { id: true, isActive: true },
        }));
    }

    let worshipRole: WorshipMinistryRole | null = null;
    let kidsRole: KidsMinistryRole | null = null;
    let hasKidsDependents = false;

    if (person?.isActive) {
      const [worshipMember, kidsMember, activeDependentsCount] = await Promise.all([
        typeof this.prisma.worshipTeamMember?.findUnique === 'function'
          ? this.prisma.worshipTeamMember.findUnique({
              where: { churchId_personId: { churchId, personId: person.id } },
              select: { role: true, isActive: true },
            })
          : Promise.resolve(null),
        typeof this.prisma.kidsTeamMember?.findUnique === 'function'
          ? this.prisma.kidsTeamMember.findUnique({
              where: { churchId_personId: { churchId, personId: person.id } },
              select: { role: true, isActive: true },
            })
          : Promise.resolve(null),
        typeof this.prisma.personGuardian?.count === 'function'
          ? this.prisma.personGuardian.count({
              where: {
                churchId,
                guardianPersonId: person.id,
                dependentPerson: { isActive: true },
              },
            })
          : Promise.resolve(0),
      ]);

      worshipRole = worshipMember?.isActive ? (worshipMember.role as WorshipMinistryRole) : null;
      kidsRole = kidsMember?.isActive ? (kidsMember.role as KidsMinistryRole) : null;
      hasKidsDependents = activeDependentsCount > 0;
    }

    return {
      canManagePeople: isAdmin,
      canManageUsers: isAdmin,
      worship: {
        canView: isAdmin || worshipRole !== null,
        canManage: isAdmin || worshipRole === 'LEADER',
        role: worshipRole,
      },
      kids: {
        canManage: isAdmin || kidsRole === 'LEADER',
        canOperate: isAdmin || kidsRole === 'LEADER' || kidsRole === 'VOLUNTEER',
        canViewAlerts: isAdmin || kidsRole !== null,
        canEditAlertSettings: isAdmin,
        hasKidsDependents,
        role: kidsRole,
      },
    };
  }

  async getCurrentChurch(churchId: string): Promise<ChurchDto> {
    const cached = this.churchByIdCache.get(churchId);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.church;
    }

    const church = await this.prisma.church.findUnique({
      where: { id: churchId },
    });

    if (!church) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Igreja não encontrada.', HttpStatus.NOT_FOUND);
    }

    const dto = this.toChurchDto(church);
    this.cacheChurch(dto);
    return dto;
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
      const dto = this.toChurchDto(updated);
      this.cacheChurch(dto);
      return dto;
    } catch (error) {
      if (this.isRecordNotFoundError(error)) {
        throw new AppException(ErrorCode.NOT_FOUND, 'Igreja não encontrada.', HttpStatus.NOT_FOUND);
      }
      throw error;
    }
  }

  private async provisionOrLinkUserByEmail(
    churchId: string,
    token: VerifiedAuthToken,
    email: string,
  ): Promise<User> {
    const byEmail = await this.prisma.user.findUnique({
      where: { email },
    });
    if (byEmail) {
      return this.linkExistingUser(churchId, byEmail, token);
    }

    const existingPerson = await this.findActivePersonByEmail(churchId, email);
    const fallbackName = email.split('@')[0] || 'Membro';
    const displayName =
      existingPerson?.fullName.trim().slice(0, 120) ||
      token.name?.trim().slice(0, 120) ||
      fallbackName;

    try {
      const createdUser = await this.prisma.user.create({
        data: {
          authUserId: token.subject,
          email,
          name: displayName,
          avatarUrl: token.avatarUrl ?? null,
          isActive: true,
        },
      });
      if (existingPerson) {
        await this.autoLinkPersonToUser(churchId, existingPerson.id, createdUser.id);
      }
      return createdUser;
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
      return racedUser.authUserId
        ? racedUser
        : this.linkExistingUser(churchId, racedUser, token);
    }
  }

  private async linkExistingUser(
    churchId: string,
    existing: User,
    token: VerifiedAuthToken,
  ): Promise<User> {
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

    const matchedPerson =
      typeof this.prisma.person?.findFirst === 'function'
        ? ((await this.prisma.person.findFirst({
            where: { churchId, userId: existing.id, isActive: true },
            select: { id: true, userId: true, fullName: true },
          })) ??
          (await this.findActivePersonByEmail(churchId, existing.email)))
        : null;
    const canonicalName = matchedPerson?.fullName.trim().slice(0, 120) || null;

    try {
      const updated = await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          authUserId: token.subject,
          ...(token.avatarUrl && !existing.avatarUrl ? { avatarUrl: token.avatarUrl } : {}),
          ...(canonicalName && canonicalName !== existing.name ? { name: canonicalName } : {}),
        },
      });
      if (matchedPerson && matchedPerson.userId === null) {
        await this.autoLinkPersonToUser(churchId, matchedPerson.id, updated.id);
      }
      return updated;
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

  private async findActivePersonByEmail(
    churchId: string,
    email: string,
  ): Promise<{ id: string; userId: string | null; fullName: string } | null> {
    if (typeof this.prisma.person?.findFirst !== 'function') {
      return null;
    }
    return this.prisma.person.findFirst({
      where: {
        churchId,
        email: normalizeEmail(email),
        isActive: true,
        userId: null,
      },
      select: { id: true, userId: true, fullName: true },
    });
  }

  private async autoLinkPersonToUser(
    churchId: string,
    personId: string,
    userId: string,
  ): Promise<void> {
    if (typeof this.prisma.person?.updateMany !== 'function') {
      return;
    }
    try {
      await this.prisma.person.updateMany({
        where: {
          id: personId,
          churchId,
          userId: null,
          isActive: true,
        },
        data: { userId },
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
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
