import { HttpStatus } from '@nestjs/common';
import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  ErrorCode,
  MinistryCode,
  UserMinistryFilter,
} from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaChurchAccessAuditAction,
  ChurchRole as PrismaChurchRole,
  KidsTeamRole as PrismaKidsTeamRole,
  Prisma,
  WorshipTeamRole as PrismaWorshipTeamRole,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { UsersAccessService } from './users-access.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ADMIN_ID = '550e8400-e29b-41d4-a716-446655440001';
const ADMIN_2_ID = '550e8400-e29b-41d4-a716-446655440002';
const MEMBER_ID = '550e8400-e29b-41d4-a716-446655440003';
const PENDING_ID = '550e8400-e29b-41d4-a716-446655440004';
const INACTIVE_ID = '550e8400-e29b-41d4-a716-446655440005';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440010';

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
    id: MEMBER_ID,
    authUserId: 'sub-member',
    email: 'member@igreja.com',
    name: 'Membro',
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
    userId: MEMBER_ID,
    role: PrismaChurchRole.MEMBER,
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
    person: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    worshipTeamMember: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    kidsTeamMember: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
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
    person: {
      findMany: jest.Mock;
    };
    worshipTeamMember: {
      findMany: jest.Mock;
    };
    kidsTeamMember: {
      findMany: jest.Mock;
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
      person: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      worshipTeamMember: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      kidsTeamMember: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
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
      person: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      worshipTeamMember: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      kidsTeamMember: {
        findMany: jest.fn().mockResolvedValue([]),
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

  it('lists users with computed summary, ministry badges, and ministry filtering', async () => {
    prisma.churchMembership.findMany.mockResolvedValue([
      makeMembership({
        userId: ADMIN_ID,
        role: PrismaChurchRole.ADMIN,
        user: makeUser({
          id: ADMIN_ID,
          authUserId: 'sub-admin-1',
          name: 'Admin',
          email: 'admin@igreja.com',
        }),
      }),
      makeMembership({
        userId: PENDING_ID,
        role: PrismaChurchRole.MEMBER,
        user: makeUser({
          id: PENDING_ID,
          authUserId: null,
          name: 'Ana Pendente',
          email: 'ana@igreja.com',
        }),
      }),
      makeMembership({
        userId: INACTIVE_ID,
        role: PrismaChurchRole.MEMBER,
        user: makeUser({
          id: INACTIVE_ID,
          authUserId: 'sub-inactive',
          name: 'Carlos Inativo',
          email: 'carlos@igreja.com',
          isActive: false,
        }),
      }),
    ]);
    prisma.person.findMany.mockResolvedValue([
      { id: PERSON_ID, userId: PENDING_ID, email: 'ana@igreja.com', isActive: true },
    ]);
    prisma.worshipTeamMember.findMany.mockResolvedValue([
      { personId: PERSON_ID, role: PrismaWorshipTeamRole.LEADER },
    ]);
    prisma.kidsTeamMember.findMany.mockResolvedValue([]);

    const result = await service.listUsers(CHURCH_ID, {
      page: 1,
      pageSize: 20,
    });

    expect(result.data[0]?.status).toBe(ChurchUserAccessStatus.ACTIVE);
    expect(result.data[1]?.status).toBe(ChurchUserAccessStatus.PENDING_FIRST_LOGIN);
    expect(result.data[1]?.ministries).toEqual([
      { ministry: MinistryCode.WORSHIP, role: PrismaWorshipTeamRole.LEADER },
    ]);
    expect(result.data[2]?.status).toBe(ChurchUserAccessStatus.INACTIVE);
    expect(result.summary).toEqual({
      totalUsers: 3,
      activeAdmins: 1,
      ministryLeaders: 1,
      activeMembers: 1,
      pendingFirstLogin: 1,
      inactiveUsers: 1,
    });

    const filtered = await service.listUsers(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      ministry: UserMinistryFilter.MINISTRY_LEADER,
    });
    expect(filtered.data).toHaveLength(1);
    expect(filtered.data[0]?.id).toBe(PENDING_ID);
  });

  it('pre-registers a new user with optional ministries and writes audit logs', async () => {
    const newUser = makeUser({
      id: PENDING_ID,
      authUserId: null,
      email: 'novo@igreja.com',
      name: 'Novo Líder',
    });
    tx.user.findUnique.mockResolvedValueOnce(null);
    tx.user.create.mockResolvedValueOnce(newUser);
    tx.churchMembership.create.mockResolvedValueOnce(
      makeMembership({ userId: PENDING_ID, role: PrismaChurchRole.MEMBER, user: newUser }),
    );
    tx.person.findFirst.mockResolvedValue(null);
    tx.person.create.mockResolvedValueOnce({
      id: PERSON_ID,
      userId: PENDING_ID,
      fullName: 'Novo Líder',
      email: 'novo@igreja.com',
      isActive: true,
    });
    tx.worshipTeamMember.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ role: PrismaWorshipTeamRole.LEADER, isActive: true });
    tx.kidsTeamMember.findUnique.mockResolvedValueOnce(null);

    const created = await service.preRegisterUser(ACTOR, {
      email: 'novo@igreja.com',
      name: 'Novo Líder',
      role: ChurchRole.MEMBER,
      ministries: { worshipRole: 'LEADER' },
    });

    expect(created.hasLoggedIn).toBe(false);
    expect(created.status).toBe(ChurchUserAccessStatus.PENDING_FIRST_LOGIN);
    expect(created.personId).toBe(PERSON_ID);
    expect(created.ministries).toEqual([{ ministry: MinistryCode.WORSHIP, role: 'LEADER' }]);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.PRE_REGISTERED,
          newRole: PrismaChurchRole.MEMBER,
        }),
      }),
    );
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.MINISTRY_ASSIGNED,
          ministry: MinistryCode.WORSHIP,
          newMinistryRole: PrismaWorshipTeamRole.LEADER,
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
      service.updateUserRole(ACTOR, MEMBER_ID, { role: ChurchRole.ADMIN }),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({ userId: INACTIVE_ID, user: makeUser({ id: INACTIVE_ID, isActive: false }) }),
    );
    await expect(
      service.updateUserRole(ACTOR, INACTIVE_ID, { role: ChurchRole.ADMIN }),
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
      service.updateUserRole(ACTOR, ADMIN_2_ID, { role: ChurchRole.MEMBER }),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
  });

  it('updates role atomically and skips audit log on idempotent no-op', async () => {
    const existing = makeMembership({ userId: MEMBER_ID, role: PrismaChurchRole.MEMBER });
    tx.churchMembership.findUnique.mockResolvedValueOnce(existing);

    const noop = await service.updateUserRole(ACTOR, MEMBER_ID, { role: ChurchRole.MEMBER });
    expect(noop.role).toBe(ChurchRole.MEMBER);
    expect(tx.churchMembership.update).not.toHaveBeenCalled();
    expect(tx.churchAccessAuditLog.create).not.toHaveBeenCalled();

    tx.churchMembership.findUnique.mockResolvedValueOnce(existing);
    tx.churchMembership.update.mockResolvedValueOnce(
      makeMembership({ userId: MEMBER_ID, role: PrismaChurchRole.ADMIN }),
    );

    const promoted = await service.updateUserRole(ACTOR, MEMBER_ID, { role: ChurchRole.ADMIN });
    expect(promoted.role).toBe(ChurchRole.ADMIN);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.ROLE_CHANGED,
          previousRole: PrismaChurchRole.MEMBER,
          newRole: PrismaChurchRole.ADMIN,
        }),
      }),
    );
  });

  it('updates user ministries with auto-created Person and audits assignment/role change/removal', async () => {
    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({ userId: MEMBER_ID, role: PrismaChurchRole.MEMBER }),
    );
    tx.person.findFirst.mockResolvedValue(null);
    tx.person.create.mockResolvedValueOnce({
      id: PERSON_ID,
      userId: MEMBER_ID,
      fullName: 'Membro',
      email: 'member@igreja.com',
      isActive: true,
    });
    tx.worshipTeamMember.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ role: PrismaWorshipTeamRole.LEADER, isActive: true });
    tx.kidsTeamMember.findUnique
      .mockResolvedValueOnce({
        id: 'kids-1',
        role: PrismaKidsTeamRole.VOLUNTEER,
        isActive: true,
      })
      .mockResolvedValueOnce({ role: PrismaKidsTeamRole.VOLUNTEER, isActive: false });

    const updated = await service.updateUserMinistries(ACTOR, MEMBER_ID, {
      worshipRole: 'LEADER',
      kidsRole: null,
    });

    expect(tx.person.create).toHaveBeenCalledTimes(1);
    expect(tx.worshipTeamMember.create).toHaveBeenCalledTimes(1);
    expect(tx.kidsTeamMember.update).toHaveBeenCalledWith({
      where: { id: 'kids-1' },
      data: { isActive: false },
    });
    expect(updated.ministries).toEqual([{ ministry: MinistryCode.WORSHIP, role: 'LEADER' }]);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledTimes(2);
  });

  it('updates person ministries for a person without user account or email', async () => {
    tx.person.findFirst.mockResolvedValueOnce({
      id: PERSON_ID,
      userId: null,
      fullName: 'Pessoa Sem Conta',
      email: null,
      isActive: true,
    });
    tx.worshipTeamMember.findUnique.mockResolvedValueOnce({
      id: 'wtm-1',
      role: PrismaWorshipTeamRole.MEMBER,
      isActive: true,
    });

    await service.updatePersonMinistries(ACTOR, PERSON_ID, { worshipRole: 'LEADER' });

    expect(tx.worshipTeamMember.update).toHaveBeenCalledWith({
      where: { id: 'wtm-1' },
      data: { role: PrismaWorshipTeamRole.LEADER },
    });
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          targetUserId: null,
          targetPersonId: PERSON_ID,
          targetEmail: null,
          action: PrismaChurchAccessAuditAction.MINISTRY_ROLE_CHANGED,
          ministry: MinistryCode.WORSHIP,
          previousMinistryRole: PrismaWorshipTeamRole.MEMBER,
          newMinistryRole: PrismaWorshipTeamRole.LEADER,
        }),
      }),
    );
  });

  it('deactivates user while demoting role to MEMBER and reactivates keeping MEMBER', async () => {
    await expect(
      service.updateUserStatus(ACTOR, ADMIN_ID, { isActive: false }),
    ).rejects.toMatchObject({ status: HttpStatus.FORBIDDEN });

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({ userId: ADMIN_2_ID, role: PrismaChurchRole.ADMIN }),
    );
    tx.churchMembership.count.mockResolvedValueOnce(2);
    tx.user.update.mockResolvedValueOnce(makeUser({ id: ADMIN_2_ID, isActive: false }));
    tx.churchMembership.update.mockResolvedValueOnce(
      makeMembership({ userId: ADMIN_2_ID, role: PrismaChurchRole.MEMBER }),
    );

    const deactivated = await service.updateUserStatus(ACTOR, ADMIN_2_ID, { isActive: false });
    expect(deactivated.isActive).toBe(false);
    expect(deactivated.role).toBe(ChurchRole.MEMBER);
    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.DEACTIVATED,
          previousRole: PrismaChurchRole.ADMIN,
          newRole: PrismaChurchRole.MEMBER,
        }),
      }),
    );

    tx.churchMembership.findUnique.mockResolvedValueOnce(
      makeMembership({
        userId: ADMIN_2_ID,
        role: PrismaChurchRole.MEMBER,
        user: makeUser({ id: ADMIN_2_ID, isActive: false }),
      }),
    );
    tx.user.update.mockResolvedValueOnce(makeUser({ id: ADMIN_2_ID, isActive: true }));

    const reactivated = await service.updateUserStatus(ACTOR, ADMIN_2_ID, { isActive: true });
    expect(reactivated.isActive).toBe(true);
    expect(reactivated.role).toBe(ChurchRole.MEMBER);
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
      makeMembership({ userId: PENDING_ID, role: PrismaChurchRole.MEMBER, user: pendingUser }),
    );
    tx.churchMembership.count.mockResolvedValueOnce(0);

    await service.cancelPreRegistration(ACTOR, PENDING_ID);

    expect(tx.churchAccessAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: PrismaChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
          targetUserId: null,
          targetEmail: 'errado@igreja.com',
          previousRole: PrismaChurchRole.MEMBER,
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
        userId: MEMBER_ID,
        user: makeUser({ id: MEMBER_ID, authUserId: 'sub-already-logged-in' }),
      }),
    );

    const err = await service.cancelPreRegistration(ACTOR, MEMBER_ID).catch((e: unknown) => e);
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
        targetUserId: MEMBER_ID,
        targetPersonId: PERSON_ID,
        targetName: 'Membro',
        targetEmail: 'member@igreja.com',
        action: PrismaChurchAccessAuditAction.ROLE_CHANGED,
        previousRole: PrismaChurchRole.MEMBER,
        newRole: PrismaChurchRole.ADMIN,
        ministry: null,
        previousMinistryRole: null,
        newMinistryRole: null,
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
      role: PrismaChurchRole.MEMBER,
      user: {
        id: MEMBER_ID,
        email: 'member@igreja.com',
        isActive: true,
        authUserId: null,
      },
    });
    const summary = await service.getUserAccessSummaryInChurch(CHURCH_ID, MEMBER_ID);
    expect(summary).toEqual({
      userId: MEMBER_ID,
      email: 'member@igreja.com',
      role: ChurchRole.MEMBER,
      isActive: true,
      hasLoggedIn: false,
    });

    prisma.churchMembership.findUnique.mockResolvedValueOnce(null);
    expect(await service.getUserAccessSummaryInChurch(CHURCH_ID, 'missing')).toBeNull();

    prisma.user.findUnique.mockResolvedValueOnce({
      id: PENDING_ID,
      email: 'pendente@igreja.com',
      isActive: true,
      authUserId: null,
    });
    prisma.churchMembership.findUnique.mockResolvedValueOnce({
      role: PrismaChurchRole.ADMIN,
    });
    expect(
      await service.getUserAccessSummaryByEmailInChurch(CHURCH_ID, '  Pendente@Igreja.COM '),
    ).toEqual({
      userId: PENDING_ID,
      email: 'pendente@igreja.com',
      role: ChurchRole.ADMIN,
      isActive: true,
      hasLoggedIn: false,
    });

    prisma.user.findUnique.mockResolvedValueOnce(null);
    expect(
      await service.getUserAccessSummaryByEmailInChurch(CHURCH_ID, 'naoexiste@igreja.com'),
    ).toBeNull();
  });

  it('returns and searches linked active person canonical fullName/displayName in listUsers', async () => {
    const member = makeMembership({
      user: makeUser({
        id: MEMBER_ID,
        name: 'Carolina Gontijo - Unespar',
        email: 'carol@igreja.com',
      }),
    });
    prisma.churchMembership.findMany.mockResolvedValueOnce([member]);
    prisma.person.findMany.mockResolvedValueOnce([
      {
        id: PERSON_ID,
        userId: MEMBER_ID,
        email: 'carol@igreja.com',
        isActive: true,
        fullName: 'Carolina Gontijo',
        displayName: 'Carolzinha',
      },
    ]);

    const result = await service.listUsers(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      search: 'carolzinha',
    });

    expect(result.data).toHaveLength(1);
    expect(result.data[0]?.name).toBe('Carolina Gontijo');
  });

  it('syncs user.name when updateUserMinistries auto-links an unlinked active person', async () => {
    const member = makeMembership({
      user: makeUser({
        id: MEMBER_ID,
        name: 'Google Display Name',
        email: 'member@igreja.com',
      }),
    });
    tx.churchMembership.findUnique.mockResolvedValueOnce(member);
    tx.person.findFirst
      .mockResolvedValueOnce(null) // by userId
      .mockResolvedValueOnce({
        id: PERSON_ID,
        userId: null,
        fullName: 'Gabriel Moreira',
        email: 'member@igreja.com',
        isActive: true,
      }); // by email
    tx.person.update.mockResolvedValueOnce({
      id: PERSON_ID,
      userId: MEMBER_ID,
      fullName: 'Gabriel Moreira',
      email: 'member@igreja.com',
      isActive: true,
    });
    tx.worshipTeamMember.findUnique
      .mockResolvedValueOnce(null) // sync
      .mockResolvedValueOnce({ role: PrismaWorshipTeamRole.MEMBER, isActive: true }); // reload
    tx.kidsTeamMember.findUnique.mockResolvedValueOnce(null);

    const updated = await service.updateUserMinistries(ACTOR, MEMBER_ID, {
      worshipRole: 'MEMBER',
    });

    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: MEMBER_ID },
      data: { name: 'Gabriel Moreira' },
    });
    expect(updated.name).toBe('Gabriel Moreira');
  });
});
