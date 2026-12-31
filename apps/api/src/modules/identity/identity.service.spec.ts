import { ConfigService } from '@nestjs/config';
import { ChurchRole, ErrorCode } from '@comuniva/shared';
import { ChurchRole as PrismaChurchRole, Prisma } from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import type { EnvConfig } from '../../config/env.schema';
import { IdentityService } from './identity.service';

const CHURCH = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  name: 'Igreja Local',
  slug: 'igreja-local',
  timezone: 'America/Sao_Paulo',
};

function createUniqueConstraintError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.19.3',
  });
}

function createMockDependencies() {
  const prisma = {
    church: {
      findUnique: jest.fn().mockResolvedValue(CHURCH),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    churchMembership: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const configService = {
    get: jest.fn((key: keyof EnvConfig) => {
      if (key === 'DEFAULT_CHURCH_SLUG') return '  Igreja-Local  ';
      return undefined;
    }),
  } as unknown as ConfigService<EnvConfig, true>;

  const service = new IdentityService(prisma as unknown as PrismaService, configService);
  return { prisma, configService, service };
}

describe('IdentityService', () => {
  describe('resolveFromVerifiedToken', () => {
    it('resolves existing user matched by authUserId preserving DB role in a single read-only query and caches church id', async () => {
      const { prisma, service } = createMockDependencies();
      const existingUser = {
        id: '550e8400-e29b-41d4-a716-446655440001',
        authUserId: 'sub-1',
        email: 'admin@gmail.com',
        name: 'Maria',
        avatarUrl: null,
        isActive: true,
        memberships: [{ role: PrismaChurchRole.ADMIN }],
      };
      prisma.user.findUnique.mockResolvedValue(existingUser);

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-1',
        email: 'admin@gmail.com',
        emailVerified: true,
        name: 'Maria',
      });

      expect(context).toEqual({
        userId: existingUser.id,
        authUserId: 'sub-1',
        email: 'admin@gmail.com',
        churchId: CHURCH.id,
        role: ChurchRole.ADMIN,
        userProfile: {
          name: 'Maria',
          avatarUrl: null,
        },
      });
      expect(prisma.church.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.church.findUnique).toHaveBeenCalledWith({
        where: { slug: 'igreja-local' },
        select: { id: true, name: true, slug: true, timezone: true },
      });
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { authUserId: 'sub-1' },
        include: {
          memberships: {
            where: { churchId: CHURCH.id },
            select: { role: true },
          },
        },
      });
      expect(prisma.churchMembership.upsert).not.toHaveBeenCalled();

      // Second request hits the church ID cache (0 church.findUnique calls, 0 upserts).
      await service.resolveFromVerifiedToken({
        subject: 'sub-1',
        email: 'leader@gmail.com',
        emailVerified: true,
        name: 'Maria',
      });
      expect(prisma.church.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
      expect(prisma.churchMembership.upsert).not.toHaveBeenCalled();
    });

    it('links pre-registered user matched by normalized email and preserves pre-assigned role', async () => {
      const { prisma, service } = createMockDependencies();
      const preRegistered = {
        id: '550e8400-e29b-41d4-a716-446655440002',
        authUserId: null,
        email: 'admin@gmail.com',
        name: 'Admin Pré-Cadastrado',
        avatarUrl: null,
        isActive: true,
      };
      const linked = {
        ...preRegistered,
        authUserId: 'sub-admin',
        avatarUrl: 'https://example.com/pic.png',
      };

      prisma.user.findUnique
        .mockResolvedValueOnce(null) // by authUserId
        .mockResolvedValueOnce(preRegistered); // by normalized email
      prisma.user.update.mockResolvedValueOnce(linked);
      prisma.churchMembership.upsert.mockResolvedValueOnce({
        id: 'm2',
        churchId: CHURCH.id,
        userId: preRegistered.id,
        role: PrismaChurchRole.ADMIN,
      });

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-admin',
        email: '  ADMIN@Gmail.COM ',
        emailVerified: true,
        avatarUrl: 'https://example.com/pic.png',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: preRegistered.id },
        data: {
          authUserId: 'sub-admin',
          avatarUrl: 'https://example.com/pic.png',
        },
      });
      expect(context.role).toBe(ChurchRole.ADMIN);
      expect(context.authUserId).toBe('sub-admin');
    });

    it('rejects with 409 CONFLICT when email is already linked to a different authUserId', async () => {
      const { prisma, service } = createMockDependencies();
      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: 'u-conflict',
        authUserId: 'another-sub',
        email: 'user@gmail.com',
        name: 'User',
        avatarUrl: null,
        isActive: true,
      });

      await expect(
        service.resolveFromVerifiedToken({
          subject: 'new-sub',
          email: 'user@gmail.com',
          emailVerified: true,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });
    });

    it('auto-provisions a new verified user as MEMBER using email prefix when name is absent', async () => {
      const { prisma, service } = createMockDependencies();
      const createdUser = {
        id: '550e8400-e29b-41d4-a716-446655440003',
        authUserId: 'sub-new',
        email: 'joao.silva@gmail.com',
        name: 'joao.silva',
        avatarUrl: null,
        isActive: true,
      };
      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValueOnce(createdUser);
      prisma.churchMembership.upsert.mockResolvedValueOnce({
        id: 'm3',
        churchId: CHURCH.id,
        userId: createdUser.id,
        role: PrismaChurchRole.MEMBER,
      });

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-new',
        email: 'joao.silva@gmail.com',
        emailVerified: true,
      });

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          authUserId: 'sub-new',
          email: 'joao.silva@gmail.com',
          name: 'joao.silva',
          avatarUrl: null,
          isActive: true,
        },
      });
      expect(prisma.churchMembership.upsert).toHaveBeenCalledWith({
        where: {
          churchId_userId: { churchId: CHURCH.id, userId: createdUser.id },
        },
        update: {},
        create: {
          churchId: CHURCH.id,
          userId: createdUser.id,
          role: PrismaChurchRole.MEMBER,
        },
      });
      expect(context.role).toBe(ChurchRole.MEMBER);
    });

    it('recovers idempotently from P2002 race condition on concurrent user.create', async () => {
      const { prisma, service } = createMockDependencies();
      const racedUser = {
        id: '550e8400-e29b-41d4-a716-446655440004',
        authUserId: 'sub-race',
        email: 'race@gmail.com',
        name: 'Race User',
        avatarUrl: null,
        isActive: true,
      };

      prisma.user.findUnique
        .mockResolvedValueOnce(null) // initial authUserId lookup
        .mockResolvedValueOnce(null) // initial email lookup
        .mockResolvedValueOnce(racedUser); // recovery lookup after P2002
      prisma.user.create.mockRejectedValueOnce(createUniqueConstraintError());
      prisma.churchMembership.upsert.mockResolvedValueOnce({
        id: 'm4',
        churchId: CHURCH.id,
        userId: racedUser.id,
        role: PrismaChurchRole.MEMBER,
      });

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-race',
        email: 'race@gmail.com',
        emailVerified: true,
        name: 'Race User',
      });

      expect(context.userId).toBe(racedUser.id);
      expect(context.role).toBe(ChurchRole.MEMBER);
    });

    it('recovers idempotently from P2002 race condition on concurrent membership upsert', async () => {
      const { prisma, service } = createMockDependencies();
      const existingUser = {
        id: '550e8400-e29b-41d4-a716-446655440005',
        authUserId: 'sub-m-race',
        email: 'm-race@gmail.com',
        name: 'Member Race',
        avatarUrl: null,
        isActive: true,
      };

      prisma.user.findUnique.mockResolvedValueOnce(existingUser);
      prisma.churchMembership.upsert.mockRejectedValueOnce(createUniqueConstraintError());
      prisma.churchMembership.findUnique.mockResolvedValueOnce({
        id: 'm5',
        churchId: CHURCH.id,
        userId: existingUser.id,
        role: PrismaChurchRole.MEMBER,
      });

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-m-race',
        email: 'm-race@gmail.com',
        emailVerified: true,
      });

      expect(context.role).toBe(ChurchRole.MEMBER);
    });

    it('rejects inactive user matched by authUserId or email with 403 USER_INACTIVE', async () => {
      const { prisma, service } = createMockDependencies();
      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'u-inactive-1',
        authUserId: 'sub-inactive',
        email: 'inactive1@gmail.com',
        name: 'Inactive 1',
        avatarUrl: null,
        isActive: false,
      });

      await expect(
        service.resolveFromVerifiedToken({
          subject: 'sub-inactive',
          email: 'inactive1@gmail.com',
          emailVerified: true,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.USER_INACTIVE });

      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: 'u-inactive-2',
        authUserId: null,
        email: 'inactive2@gmail.com',
        name: 'Inactive 2',
        avatarUrl: null,
        isActive: false,
      });

      await expect(
        service.resolveFromVerifiedToken({
          subject: 'sub-inactive-2',
          email: 'inactive2@gmail.com',
          emailVerified: true,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.USER_INACTIVE });
    });

    it('throws 500 INTERNAL_ERROR when default church has not been seeded and does not cache null', async () => {
      const { prisma, service } = createMockDependencies();
      prisma.church.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.resolveFromVerifiedToken({
          subject: 'sub-1',
          email: 'user@gmail.com',
          emailVerified: true,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.INTERNAL_ERROR });

      // Subsequent request retries DB lookup after seeding instead of serving cached null.
      prisma.church.findUnique.mockResolvedValueOnce(CHURCH);
      prisma.user.findUnique.mockResolvedValueOnce({
        id: '550e8400-e29b-41d4-a716-446655440001',
        authUserId: 'sub-1',
        email: 'user@gmail.com',
        name: 'Maria',
        avatarUrl: null,
        isActive: true,
        memberships: [{ role: PrismaChurchRole.MEMBER }],
      });

      const recovered = await service.resolveFromVerifiedToken({
        subject: 'sub-1',
        email: 'user@gmail.com',
        emailVerified: true,
      });
      expect(recovered.churchId).toBe(CHURCH.id);
      expect(prisma.church.findUnique).toHaveBeenCalledTimes(2);
    });
  });

  describe('getSession', () => {
    it('returns AuthSessionDto for an active membership', async () => {
      const { prisma, service } = createMockDependencies();
      const userId = '550e8400-e29b-41d4-a716-446655440010';
      prisma.churchMembership.findUnique.mockResolvedValueOnce({
        role: PrismaChurchRole.ADMIN,
        user: {
          id: userId,
          email: 'admin@gmail.com',
          name: 'Admin',
          avatarUrl: 'https://example.com/avatar.png',
          isActive: true,
        },
        church: CHURCH,
      });

      const session = await service.getSession({
        userId,
        authUserId: 'sub-1',
        email: 'admin@gmail.com',
        churchId: CHURCH.id,
        role: ChurchRole.ADMIN,
      });

      expect(session).toEqual({
        user: {
          id: userId,
          email: 'admin@gmail.com',
          name: 'Admin',
          avatarUrl: 'https://example.com/avatar.png',
        },
        church: CHURCH,
        role: ChurchRole.ADMIN,
        access: {
          canManagePeople: true,
          canManageUsers: true,
          worship: { canView: true, canManage: true, role: null },
          kids: {
            canManage: true,
            canOperate: true,
            canViewAlerts: true,
            canEditAlertSettings: true,
            hasKidsDependents: false,
            role: null,
          },
        },
      });
    });

    it('returns AuthSessionDto with 0 extra DB queries when context carries userProfile and church cache is warm', async () => {
      const { prisma, service } = createMockDependencies();
      const userId = '550e8400-e29b-41d4-a716-446655440012';
      prisma.user.findUnique.mockResolvedValueOnce({
        id: userId,
        authUserId: 'sub-fast',
        email: 'fast@gmail.com',
        name: 'Fast User',
        avatarUrl: 'https://example.com/fast.png',
        isActive: true,
        memberships: [{ role: PrismaChurchRole.ADMIN }],
      });

      const actor = await service.resolveFromVerifiedToken({
        subject: 'sub-fast',
        email: 'fast@gmail.com',
        emailVerified: true,
      });

      const session = await service.getSession(actor);
      expect(session).toEqual({
        user: {
          id: userId,
          email: 'fast@gmail.com',
          name: 'Fast User',
          avatarUrl: 'https://example.com/fast.png',
        },
        church: CHURCH,
        role: ChurchRole.ADMIN,
        access: {
          canManagePeople: true,
          canManageUsers: true,
          worship: { canView: true, canManage: true, role: null },
          kids: {
            canManage: true,
            canOperate: true,
            canViewAlerts: true,
            canEditAlertSettings: true,
            hasKidsDependents: false,
            role: null,
          },
        },
      });
      expect(prisma.churchMembership.findUnique).not.toHaveBeenCalled();
      expect(prisma.church.findUnique).toHaveBeenCalledTimes(1);
    });

    it('rejects inactive user or missing membership in getSession', async () => {
      const { prisma, service } = createMockDependencies();
      const actor = {
        userId: '550e8400-e29b-41d4-a716-446655440011',
        authUserId: 'sub-1',
        email: 'user@gmail.com',
        churchId: CHURCH.id,
        role: ChurchRole.MEMBER,
      };

      prisma.churchMembership.findUnique.mockResolvedValueOnce({
        role: PrismaChurchRole.MEMBER,
        user: { id: actor.userId, email: actor.email, name: 'U', avatarUrl: null, isActive: false },
        church: CHURCH,
      });
      await expect(service.getSession(actor)).rejects.toMatchObject({
        code: ErrorCode.USER_INACTIVE,
      });

      prisma.churchMembership.findUnique.mockResolvedValueOnce(null);
      await expect(service.getSession(actor)).rejects.toMatchObject({
        code: ErrorCode.FORBIDDEN,
      });
    });
  });

  describe('getCurrentChurch & updateCurrentChurch', () => {
    it('returns ChurchDto for current church and throws 404 NOT_FOUND when missing', async () => {
      const { prisma, service } = createMockDependencies();
      await expect(service.getCurrentChurch(CHURCH.id)).resolves.toEqual(CHURCH);

      prisma.church.findUnique.mockResolvedValueOnce(null);
      await expect(service.getCurrentChurch('missing-id')).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
      });
    });

    it('updates only provided fields on current church and throws 404 NOT_FOUND on P2025', async () => {
      const { prisma, service } = createMockDependencies();
      const updated = { ...CHURCH, name: 'Igreja Missionária' };
      prisma.church.update.mockResolvedValueOnce(updated);

      await expect(
        service.updateCurrentChurch(CHURCH.id, { name: 'Igreja Missionária' }),
      ).resolves.toEqual(updated);
      expect(prisma.church.update).toHaveBeenCalledWith({
        where: { id: CHURCH.id },
        data: { name: 'Igreja Missionária' },
      });
      await expect(service.getCurrentChurch(CHURCH.id)).resolves.toEqual(updated);
      expect(prisma.church.findUnique).not.toHaveBeenCalled();

      prisma.church.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '6.19.3',
        }),
      );
      await expect(
        service.updateCurrentChurch('missing-id', { timezone: 'America/Fortaleza' }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
    });
  });

  describe('canonical name syncing on first login & pre-registration link', () => {
    it('uses existing active unlinked Person.fullName on first login and auto-links userId', async () => {
      const { prisma, service } = createMockDependencies();
      const personMock = {
        findFirst: jest.fn().mockResolvedValueOnce({
          id: 'person-1',
          userId: null,
          fullName: 'Marjorie Teixeira Franco',
        }),
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }),
      };
      (prisma as unknown as Record<string, unknown>).person = personMock;

      const createdUser = {
        id: '550e8400-e29b-41d4-a716-446655440099',
        authUserId: 'sub-marjorie',
        email: 'marjorietfj@gmail.com',
        name: 'Marjorie Teixeira Franco',
        avatarUrl: 'https://example.com/m.png',
        isActive: true,
      };
      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValueOnce(createdUser);
      prisma.churchMembership.upsert.mockResolvedValueOnce({
        id: 'm-marjorie',
        churchId: CHURCH.id,
        userId: createdUser.id,
        role: PrismaChurchRole.MEMBER,
      });

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-marjorie',
        email: 'marjorietfj@gmail.com',
        emailVerified: true,
        name: 'Marjorie Google',
        avatarUrl: 'https://example.com/m.png',
      });

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          authUserId: 'sub-marjorie',
          email: 'marjorietfj@gmail.com',
          name: 'Marjorie Teixeira Franco',
          avatarUrl: 'https://example.com/m.png',
          isActive: true,
        },
      });
      expect(personMock.updateMany).toHaveBeenCalledWith({
        where: { id: 'person-1', churchId: CHURCH.id, userId: null, isActive: true },
        data: { userId: createdUser.id },
      });
      expect(context.userProfile?.name).toBe('Marjorie Teixeira Franco');
    });

    it('syncs user.name to active Person.fullName when linking a pre-registered user', async () => {
      const { prisma, service } = createMockDependencies();
      const personMock = {
        findFirst: jest.fn().mockResolvedValueOnce({
          id: 'person-2',
          userId: null,
          fullName: 'Carolina Gontijo',
        }),
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }),
      };
      (prisma as unknown as Record<string, unknown>).person = personMock;

      const preRegistered = {
        id: '550e8400-e29b-41d4-a716-446655440098',
        authUserId: null,
        email: 'carol@gmail.com',
        name: 'Carol Google - Unespar',
        avatarUrl: null,
        isActive: true,
      };
      const linked = {
        ...preRegistered,
        authUserId: 'sub-carol',
        name: 'Carolina Gontijo',
      };
      prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(preRegistered);
      prisma.user.update.mockResolvedValueOnce(linked);
      prisma.churchMembership.upsert.mockResolvedValueOnce({
        id: 'm-carol',
        churchId: CHURCH.id,
        userId: preRegistered.id,
        role: PrismaChurchRole.MEMBER,
      });

      const context = await service.resolveFromVerifiedToken({
        subject: 'sub-carol',
        email: 'carol@gmail.com',
        emailVerified: true,
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: preRegistered.id },
        data: {
          authUserId: 'sub-carol',
          name: 'Carolina Gontijo',
        },
      });
      expect(personMock.updateMany).toHaveBeenCalledWith({
        where: { id: 'person-2', churchId: CHURCH.id, userId: null, isActive: true },
        data: { userId: preRegistered.id },
      });
      expect(context.userProfile?.name).toBe('Carolina Gontijo');
    });
  });
});
