import { HttpStatus } from '@nestjs/common';
import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  ErrorCode,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  ChurchRole as PrismaChurchRole,
  Prisma,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { UsersAccessService } from './users-access.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ADMIN_ID = '550e8400-e29b-41d4-a716-446655440001';
const ADMIN_2_ID = '550e8400-e29b-41d4-a716-446655440002';
const LEADER_ID = '550e8400-e29b-41d4-a716-446655440003';
const PENDING_ID = '550e8400-e29b-41d4-a716-446655440004';
const INACTIVE_ID = '550e8400-e29b-41d4-a716-446655440005';

const ACTOR: AuthenticatedContext = {
  userId: ADMIN_ID,
  authUserId: 'sub-admin-1',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
  userProfile: { name: 'Admin Principal', avatarUrl: null },
};

function makeUser(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-26T10:00:00.000Z');
  return {
    id: LEADER_ID,
    authUserId: 'sub-leader',
    email: 'leader@igreja.com',
    name: 'Líder',
    avatarUrl: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMembership(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-26T10:00:00.000Z');
  return {
    id: '550e8400-e29b-41d4-a716-446655440090',
    churchId: CHURCH_ID,
    userId: LEADER_ID,
    role: PrismaChurchRole.LEADER,
    createdAt: now,
    updatedAt: now,
    user: makeUser(),
    ...overrides,
  };
}

describe('UsersAccessService', () => {
  let tx: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    churchMembership: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    churchAccessAuditLog: {
      create: jest.Mock;
    };
  };
  let prisma: {
    user: {
      findUnique: jest.Mock;
    };
    churchMembership: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
    };
    churchAccessAuditLog: {
      findMany: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let service: UsersAccessService;

  beforeEach(() => {
    tx = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      churchMembership: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      churchAccessAuditLog: {
        create: jest.fn(),
      },
    };
    prisma = {
      user: {
        findUnique: jest.fn(),
      },
      churchMembership: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
      },
      churchAccessAuditLog: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    service = new UsersAccessService(prisma as unknown as PrismaService);
  });

  it('lists users with computed summary and status badges', async () => {
    prisma.churchMembership.findMany
      .mockResolvedValueOnce([
        makeMembership({
          userId: ADMIN_ID,
          role: PrismaChurchRole.ADMIN,
          user: makeUser({ id: ADMIN_ID, authUserId: 'sub-admin-1', name: 'Admin' }),
        }),
        makeMembership({
          userId: PENDING_ID,
          role: PrismaChurchRole.LEADER,
          user: makeUser({ id: PENDING_ID, authUserId: null, name: 'Pendente' }),
        }),
        makeMembership({
          userId: INACTIVE_ID,
          role: PrismaChurchRole.MEMBER,
          user: makeUser({ id: INACTIVE_ID, authUserId: 'sub-inactive', isActive: false }),
        }),
      ])
      .mockResolvedValueOnce([
        { role: PrismaChurchRole.ADMIN, user: { isActive: true, authUserId: 'sub-admin-1' } },
        { role: PrismaChurchRole.LEADER, user: { isActive: true, authUserId: null } },
        { role: PrismaChurchRole.MEMBER, user: { isActive: true, authUserId: 'sub-member' } },
        { role: PrismaChurchRole.MEMBER, user: { isActive: false, authUserId: 'sub-inactive' } },
      ]);
    prisma.churchMembership.count.mockResolvedValueOnce(3);

    const result = await service.listUsers(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      search: 'a',
      role: undefined,
      status: undefined,
    });

    expect(result.data[0]?.status).toBe(ChurchUserAccessStatus.ACTIVE);
    expect(result.data[1]?.status).toBe(ChurchUserAccessStatus.PENDING_FIRST_LOGIN);
    expect(result.data[2]?.status).toBe(ChurchUserAccessStatus.INACTIVE);
    expect(result.summary).toEqual({
      totalUsers: 4,
      activeAdmins: 1,
      activeLeaders: 1,
      activeMembers: 1,
      pendingFirstLogin: 1,
      inactiveUsers: 1,
    });
  });

  it('pre-registers a new user and writes PRE_REGISTERED audit log', async () => {
    const newUser = makeUser({
      id: PENDING_ID,
      authUserId: null,
      email: 'novo@igreja.com',
      name: 'Novo Líder',
    });
    tx.user.findUnique.mockResolvedValueOnce(null);
    tx.user.create.mockResolvedValueOnce(newUser);
    tx.churchMembership.create.mockResolvedValueOnce(
      makeMembership({ userId: PENDING_ID, role: PrismaChurchRole.LEADER, user: newUser }),
    );

    const created = await service.preRegisterUser(ACTOR, {
      email: 'novo@igreja.com',
      name: 'Novo Líder',
      role: ChurchRole.LEADER,
    });

    expect(created.hasLoggedIn).toBe(false);
    expect(created.status).toBe(ChurchUserAccessStatus.PENDING_FIRST_LOGIN);
    expect(created.role).toBe(ChurchRole.LEADER);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.PRE_REGISTERED,
          previousRole: null,
          newRole: PrismaChurchRole.LEADER,
          targetEmail: 'novo@igreja.com',
        }),
      }),
    );
  });

  it('rejects duplicate email or inactive existing user on pre-registration', async () => {
    const existing = makeUser({ email: 'jaexiste@igreja.com' });
    tx.user.findUnique.mockResolvedValueOnce(existing);
    tx.churchMembership.findUnique.mockResolvedValueOnce(makeMembership({ user: existing }));

    await expect(
      service.preRegisterUser(ACTOR, {
        email: 'jaexiste@igreja.com',
        name: 'Duplicado',
        role: ChurchRole.MEMBER,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });

    const inactive = makeUser({ email: 'inativo@igreja.com', isActive: false });
    tx.user.findUnique.mockResolvedValueOnce(inactive);
    tx.churchMembership.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.preRegisterUser(ACTOR, {
        email: 'inativo@igreja.com',
        name: 'Inativo',
        role: ChurchRole.MEMBER,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('maps P2002 on pre-registration to 409 CONFLICT', async () => {
    tx.user.findUnique.mockResolvedValueOnce(null);
    tx.user.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );

    await expect(
      service.preRegisterUser(ACTOR, {
        email: 'race@igreja.com',
        name: 'Race',
        role: ChurchRole.MEMBER,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('blocks self role change, inactive role change, and demoting the last active ADMIN', async () => {
    await expect(
      service.updateUserRole(ACTOR, ADMIN_ID, { role: ChurchRole.MEMBER }),
    ).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });

    tx.churchMembership.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateUserRole(ACTOR, LEADER_ID, { role: ChurchRole.ADMIN }),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({ userId: INACTIVE_ID, user: makeUser({ id: INACTIVE_ID, isActive: false }) }),
    );
    await expect(
      service.updateUserRole(ACTOR, INACTIVE_ID, { role: ChurchRole.LEADER }),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({
        userId: ADMIN_2_ID,
        role: PrismaChurchRole.ADMIN,
        user: makeUser({ id: ADMIN_2_ID, isActive: true }),
      }),
    );
    tx.churchMembership.count.mockResolvedValueOnce(1);
    await expect(
      service.updateUserRole(ACTOR, ADMIN_2_ID, { role: ChurchRole.LEADER }),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
  });

  it('updates role atomically and skips audit log on idempotent no-op', async () => {
    const existing = makeMembership({ userId: LEADER_ID, role: PrismaChurchRole.LEADER });
    tx.churchMembership.findUnique.mockResolvedValueOnce(existing);

    const noop = await service.updateUserRole(ACTOR, LEADER_ID, { role: ChurchRole.LEADER });
    expect(noop.role).toBe(ChurchRole.LEADER);
    expect(tx.churchMembership.update).not.toHaveBeenCalled();
    expect(tx.churchAccessAuditLog.create).not.toHaveBeenCalled();

    tx.churchMembership.findUnique.mockResolvedValueOnce(existing);
    tx.churchMembership.update.mockResolvedValueOnce(
      makeMembership({ userId: LEADER_ID, role: PrismaChurchRole.ADMIN }),
    );

    const promoted = await service.updateUserRole(ACTOR, LEADER_ID, { role: ChurchRole.ADMIN });
    expect(promoted.role).toBe(ChurchRole.ADMIN);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.ROLE_CHANGED,
          previousRole: PrismaChurchRole.LEADER,
          newRole: PrismaChurchRole.ADMIN,
        }),
      }),
    );
  });

  it('deactivates user while demoting role to MEMBER and reactivates keeping MEMBER', async () => {
    await expect(
      service.updateUserStatus(ACTOR, ADMIN_ID, { isActive: false }),
    ).rejects.toMatchObject({ status: HttpStatus.FORBIDDEN });

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({ userId: LEADER_ID, role: PrismaChurchRole.LEADER }),
    );
    tx.user.update.mockResolvedValueOnce(makeUser({ id: LEADER_ID, isActive: false }));
    tx.churchMembership.update.mockResolvedValueOnce(
      makeMembership({ userId: LEADER_ID, role: PrismaChurchRole.MEMBER }),
    );

    const deactivated = await service.updateUserStatus(ACTOR, LEADER_ID, { isActive: false });
    expect(deactivated.isActive).toBe(false);
    expect(deactivated.role).toBe(ChurchRole.MEMBER);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.DEACTIVATED,
          previousRole: PrismaChurchRole.LEADER,
          newRole: PrismaChurchRole.MEMBER,
        }),
      }),
    );

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({
        userId: LEADER_ID,
        role: PrismaChurchRole.MEMBER,
        user: makeUser({ id: LEADER_ID, isActive: false }),
      }),
    );
    tx.user.update.mockResolvedValueOnce(makeUser({ id: LEADER_ID, isActive: true }));

    const reactivated = await service.updateUserStatus(ACTOR, LEADER_ID, { isActive: true });
    expect(reactivated.isActive).toBe(true);
    expect(reactivated.role).toBe(ChurchRole.MEMBER);
    expect(tx.churchAccessAuditLog.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.REACTIVATED,
          previousRole: PrismaChurchRole.MEMBER,
          newRole: PrismaChurchRole.MEMBER,
        }),
      }),
    );
  });

  it('prevents deactivating the last active ADMIN', async () => {
    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({
        userId: ADMIN_2_ID,
        role: PrismaChurchRole.ADMIN,
        user: makeUser({ id: ADMIN_2_ID, isActive: true }),
      }),
    );
    tx.churchMembership.count.mockResolvedValueOnce(1);

    await expect(
      service.updateUserStatus(ACTOR, ADMIN_2_ID, { isActive: false }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('cancels pending pre-registration keeping audit snapshot with null targetUserId', async () => {
    const pendingUser = makeUser({
      id: PENDING_ID,
      authUserId: null,
      email: 'errado@igreja.com',
      name: 'Erro Digitação',
    });
    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({ userId: PENDING_ID, role: PrismaChurchRole.LEADER, user: pendingUser }),
    );
    tx.churchMembership.count.mockResolvedValueOnce(0);

    await service.cancelPreRegistration(ACTOR, PENDING_ID);

    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
          targetUserId: null,
          targetEmail: 'errado@igreja.com',
          previousRole: PrismaChurchRole.LEADER,
          newRole: null,
        }),
      }),
    );
    expect(tx.churchMembership.delete).toHaveBeenCalled();
    expect(tx.user.delete).toHaveBeenCalledWith({ where: { id: PENDING_ID } });
  });

  it('blocks cancelling a user who has already logged in', async () => {
    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({
        userId: LEADER_ID,
        user: makeUser({ id: LEADER_ID, authUserId: 'sub-already-logged-in' }),
      }),
    );

    const err = await service.cancelPreRegistration(ACTOR, LEADER_ID).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppException);
    expect((err as AppException).getStatus()).toBe(HttpStatus.CONFLICT);
    expect((err as AppException).code).toBe(ErrorCode.CONFLICT);
  });

  it('lists audit logs and exposes read-only summary facade for members-overview', async () => {
    const createdAt = new Date('2026-12-26T10:00:00.000Z');
    prisma.churchAccessAuditLog.findMany.mockResolvedValueOnce([
      {
        id: '550e8400-e29b-41d4-a716-446655440099',
        churchId: CHURCH_ID,
        actorUserId: ADMIN_ID,
        actorName: 'Admin',
        actorEmail: 'admin@igreja.com',
        targetUserId: LEADER_ID,
        targetName: 'Líder',
        targetEmail: 'leader@igreja.com',
        action: PrismaChurchAccessAuditAction.ROLE_CHANGED,
        previousRole: PrismaChurchRole.MEMBER,
        newRole: PrismaChurchRole.LEADER,
        createdAt,
      },
    ]);
    prisma.churchAccessAuditLog.count.mockResolvedValueOnce(1);

    const logs = await service.listAuditLogs(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      action: ChurchAccessAuditAction.ROLE_CHANGED,
    });
    expect(logs.data[0]?.action).toBe(ChurchAccessAuditAction.ROLE_CHANGED);
    expect(logs.pagination.totalItems).toBe(1);

    prisma.churchMembership.findUnique.mockResolvedValueOnce({
      role: PrismaChurchRole.LEADER,
      user: {
        id: LEADER_ID,
        email: 'leader@igreja.com',
        isActive: true,
        authUserId: null,
      },
    });
    const summary = await service.getUserAccessSummaryInChurch(CHURCH_ID, LEADER_ID);
    expect(summary).toEqual({
      userId: LEADER_ID,
      email: 'leader@igreja.com',
      role: ChurchRole.LEADER,
      isActive: true,
      hasLoggedIn: false,
    });

    prisma.churchMembership.findUnique.mockResolvedValueOnce(null);
    expect(await service.getUserAccessSummaryInChurch(CHURCH_ID, 'missing')).toBeNull();

    // Email fallback for pending pre-registrations
    prisma.user.findUnique.mockResolvedValueOnce({
      id: PENDING_ID,
      email: 'pendente@igreja.com',
      isActive: true,
      authUserId: null,
    });
    prisma.churchMembership.findUnique.mockResolvedValueOnce({
      role: PrismaChurchRole.LEADER,
    });
    expect(
      await service.getUserAccessSummaryByEmailInChurch(CHURCH_ID, '  Pendente@Igreja.COM '),
    ).toEqual({
      userId: PENDING_ID,
      email: 'pendente@igreja.com',
      role: ChurchRole.LEADER,
      isActive: true,
      hasLoggedIn: false,
    });

    prisma.user.findUnique.mockResolvedValueOnce(null);
    expect(
      await service.getUserAccessSummaryByEmailInChurch(CHURCH_ID, 'naoexiste@igreja.com'),
    ).toBeNull();
  });
});
