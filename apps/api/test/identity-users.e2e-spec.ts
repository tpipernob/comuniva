import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ChurchAccessAuditAction, ChurchRole, ErrorCode, normalizeEmail } from '@comuniva/shared';
import {
  ChurchAccessAuditAction as PrismaAuditAction,
  ChurchRole as PrismaChurchRole,
  Prisma,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/database/prisma.service';
import { AppException } from '../src/common/errors/app.exception';
import {
  AUTH_TOKEN_VERIFIER,
  type AuthTokenVerifier,
  type VerifiedAuthToken,
} from '../src/modules/identity/ports/auth-token-verifier.port';

interface StoredChurch {
  id: string;
  name: string;
  slug: string;
  timezone: string;
}

interface StoredUser {
  id: string;
  authUserId: string | null;
  email: string;
  name: string;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredMembership {
  id: string;
  churchId: string;
  userId: string;
  role: PrismaChurchRole;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredAuditLog {
  id: string;
  churchId: string;
  actorUserId: string | null;
  actorName: string;
  actorEmail: string;
  targetUserId: string | null;
  targetName: string;
  targetEmail: string;
  action: PrismaAuditAction;
  previousRole: PrismaChurchRole | null;
  newRole: PrismaChurchRole | null;
  createdAt: Date;
}

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ADMIN_ID = '550e8400-e29b-41d4-a716-446655440001';
const LEADER_ID = '550e8400-e29b-41d4-a716-446655440002';
const MEMBER_ID = '550e8400-e29b-41d4-a716-446655440003';

class InMemoryUsersPrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private auditLogs: StoredAuditLog[] = [];

  reset(): void {
    const now = new Date('2026-12-26T10:00:00.000Z');
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.auditLogs = [];

    this.churches.set(CHURCH_ID, {
      id: CHURCH_ID,
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    });

    this.seedUser(ADMIN_ID, 'sub-admin', 'admin@igreja.com', 'Admin', PrismaChurchRole.ADMIN, now);
    this.seedUser(
      LEADER_ID,
      'sub-leader',
      'leader@igreja.com',
      'Líder',
      PrismaChurchRole.MEMBER,
      now,
    );
    this.seedUser(
      MEMBER_ID,
      'sub-member',
      'member@igreja.com',
      'Membro',
      PrismaChurchRole.MEMBER,
      now,
    );
  }

  private seedUser(
    id: string,
    authUserId: string | null,
    email: string,
    name: string,
    role: PrismaChurchRole,
    now: Date,
  ) {
    this.users.set(id, {
      id,
      authUserId,
      email,
      name,
      avatarUrl: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.memberships.set(`${CHURCH_ID}:${id}`, {
      id: randomUUID(),
      churchId: CHURCH_ID,
      userId: id,
      role,
      createdAt: now,
      updatedAt: now,
    });
  }

  async checkHealth(): Promise<boolean> {
    return true;
  }

  async $transaction<T>(callback: (tx: this) => Promise<T>): Promise<T> {
    return callback(this);
  }

  readonly church = {
    findUnique: async (args: { where: { id?: string; slug?: string } }) => {
      if (args.where.id) return this.churches.get(args.where.id) ?? null;
      if (args.where.slug) {
        return [...this.churches.values()].find((c) => c.slug === args.where.slug) ?? null;
      }
      return null;
    },
  };

  readonly user = {
    findUnique: async (args: {
      where: { id?: string; authUserId?: string; email?: string };
      include?: { memberships?: { where: { churchId: string } } };
    }) => {
      const found = args.where.id
        ? (this.users.get(args.where.id) ?? null)
        : args.where.authUserId
          ? ([...this.users.values()].find((u) => u.authUserId === args.where.authUserId) ?? null)
          : args.where.email
            ? ([...this.users.values()].find(
                (u) => u.email === normalizeEmail(args.where.email!),
              ) ?? null)
            : null;
      if (!found) return null;
      if (args.include?.memberships) {
        const m = this.memberships.get(`${args.include.memberships.where.churchId}:${found.id}`);
        return { ...found, memberships: m ? [m] : [] };
      }
      return found;
    },
    create: async (args: {
      data: {
        authUserId?: string | null;
        email: string;
        name: string;
        avatarUrl?: string | null;
        isActive?: boolean;
      };
    }) => {
      const email = normalizeEmail(args.data.email);
      if ([...this.users.values()].some((u) => u.email === email)) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: '6.19.3',
        });
      }
      const now = new Date();
      const created: StoredUser = {
        id: randomUUID(),
        authUserId: args.data.authUserId ?? null,
        email,
        name: args.data.name,
        avatarUrl: args.data.avatarUrl ?? null,
        isActive: args.data.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      };
      this.users.set(created.id, created);
      return created;
    },
    update: async (args: {
      where: { id: string };
      data: { authUserId?: string; isActive?: boolean; avatarUrl?: string };
    }) => {
      const existing = this.users.get(args.where.id);
      if (!existing) throw new Error('User not found');
      const updated: StoredUser = {
        ...existing,
        ...(args.data.authUserId !== undefined ? { authUserId: args.data.authUserId } : {}),
        ...(args.data.isActive !== undefined ? { isActive: args.data.isActive } : {}),
        ...(args.data.avatarUrl !== undefined ? { avatarUrl: args.data.avatarUrl } : {}),
        updatedAt: new Date(),
      };
      this.users.set(updated.id, updated);
      return updated;
    },
    delete: async (args: { where: { id: string } }) => {
      const existing = this.users.get(args.where.id);
      if (!existing) throw new Error('User not found');
      this.users.delete(args.where.id);
      return existing;
    },
  };

  readonly churchMembership = {
    findUnique: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      include?: { user?: boolean; church?: boolean };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const m = this.memberships.get(key) ?? null;
      if (!m) return null;
      return {
        ...m,
        ...(args.include?.user ? { user: this.users.get(m.userId)! } : {}),
        ...(args.include?.church ? { church: this.churches.get(m.churchId)! } : {}),
      };
    },
    findMany: async (args: {
      where: {
        churchId: string;
        role?: PrismaChurchRole;
        user?: {
          isActive?: boolean;
          authUserId?: string | null | { not: null };
          OR?: Array<{ name?: { contains: string }; email?: { contains: string } }>;
        };
      };
      include?: { user?: boolean };
      skip?: number;
      take?: number;
    }) => {
      const filtered = this.filterMemberships(args.where);
      const sliced = filtered.slice(
        args.skip ?? 0,
        args.take !== undefined ? (args.skip ?? 0) + args.take : undefined,
      );
      return sliced.map((m) => ({
        ...m,
        user: this.users.get(m.userId)!,
      }));
    },
    count: async (args: {
      where: {
        churchId?: string;
        userId?: string;
        role?: PrismaChurchRole;
        user?: { isActive?: boolean };
      };
    }) => {
      if (args.where.userId && !args.where.churchId) {
        return [...this.memberships.values()].filter((m) => m.userId === args.where.userId).length;
      }
      return this.filterMemberships(args.where).length;
    },
    create: async (args: {
      data: { churchId: string; userId: string; role: PrismaChurchRole };
      include?: { user?: boolean };
    }) => {
      const key = `${args.data.churchId}:${args.data.userId}`;
      const now = new Date();
      const created: StoredMembership = {
        id: randomUUID(),
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.memberships.set(key, created);
      return {
        ...created,
        ...(args.include?.user ? { user: this.users.get(created.userId)! } : {}),
      };
    },
    upsert: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      create: { churchId: string; userId: string; role: PrismaChurchRole };
      update: Record<string, never>;
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (existing) return existing;
      return this.churchMembership.create({ data: args.create });
    },
    update: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      data: { role: PrismaChurchRole };
      include?: { user?: boolean };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (!existing) throw new Error('Membership not found');
      const updated: StoredMembership = {
        ...existing,
        role: args.data.role,
        updatedAt: new Date(),
      };
      this.memberships.set(key, updated);
      return {
        ...updated,
        ...(args.include?.user ? { user: this.users.get(updated.userId)! } : {}),
      };
    },
    delete: async (args: { where: { churchId_userId: { churchId: string; userId: string } } }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (!existing) throw new Error('Membership not found');
      this.memberships.delete(key);
      return existing;
    },
  };

  readonly churchAccessAuditLog = {
    create: async (args: { data: Omit<StoredAuditLog, 'id' | 'createdAt'> }) => {
      const created: StoredAuditLog = {
        id: randomUUID(),
        ...args.data,
        createdAt: new Date(),
      };
      this.auditLogs.unshift(created);
      return created;
    },
    findMany: async (args: {
      where: { churchId: string; action?: PrismaAuditAction; targetUserId?: string };
      skip?: number;
      take?: number;
    }) => {
      const filtered = this.auditLogs.filter(
        (l) =>
          l.churchId === args.where.churchId &&
          (args.where.action === undefined || l.action === args.where.action) &&
          (args.where.targetUserId === undefined || l.targetUserId === args.where.targetUserId),
      );
      return filtered.slice(
        args.skip ?? 0,
        args.take !== undefined ? (args.skip ?? 0) + args.take : undefined,
      );
    },
    count: async (args: {
      where: { churchId: string; action?: PrismaAuditAction; targetUserId?: string };
    }) => {
      return this.auditLogs.filter(
        (l) =>
          l.churchId === args.where.churchId &&
          (args.where.action === undefined || l.action === args.where.action) &&
          (args.where.targetUserId === undefined || l.targetUserId === args.where.targetUserId),
      ).length;
    },
  };

  private filterMemberships(where: {
    churchId?: string;
    role?: PrismaChurchRole;
    user?: {
      isActive?: boolean;
      authUserId?: string | null | { not: null };
      OR?: Array<{ name?: { contains: string }; email?: { contains: string } }>;
    };
  }) {
    return [...this.memberships.values()].filter((m) => {
      if (where.churchId && m.churchId !== where.churchId) return false;
      if (where.role && m.role !== where.role) return false;
      const u = this.users.get(m.userId);
      if (!u) return false;
      if (where.user?.isActive !== undefined && u.isActive !== where.user.isActive) return false;
      if (where.user?.authUserId === null && u.authUserId !== null) return false;
      if (
        typeof where.user?.authUserId === 'object' &&
        where.user.authUserId !== null &&
        u.authUserId === null
      ) {
        return false;
      }
      if (where.user?.OR && where.user.OR.length > 0) {
        const match = where.user.OR.some((clause) => {
          const term = (clause.name?.contains ?? clause.email?.contains ?? '').toLowerCase();
          return u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term);
        });
        if (!match) return false;
      }
      return true;
    });
  }
}

class StubTokenVerifier implements AuthTokenVerifier {
  tokens = new Map<string, VerifiedAuthToken>();

  async verify(token: string): Promise<VerifiedAuthToken> {
    const found = this.tokens.get(token);
    if (!found) {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED);
    }
    return found;
  }
}

describe('Identity Users Access (e2e)', () => {
  let app: INestApplication;
  const prisma = new InMemoryUsersPrismaService();
  const verifier = new StubTokenVerifier();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useValue(verifier)
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) => {
          if (key === 'DEFAULT_CHURCH_SLUG') return 'igreja-local';
          if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
          if (key === 'SUPABASE_JWKS_URL') {
            return 'https://example.supabase.co/auth/v1/.well-known/jwks.json';
          }
          return undefined;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    prisma.reset();
    verifier.tokens.clear();
    verifier.tokens.set('admin-token', {
      subject: 'sub-admin',
      email: 'admin@igreja.com',
      emailVerified: true,
      name: 'Admin',
    });
    verifier.tokens.set('leader-token', {
      subject: 'sub-leader',
      email: 'leader@igreja.com',
      emailVerified: true,
      name: 'Líder',
    });
    verifier.tokens.set('member-token', {
      subject: 'sub-member',
      email: 'member@igreja.com',
      emailVerified: true,
      name: 'Membro',
    });
    verifier.tokens.set('pending-login-token', {
      subject: 'sub-novo-lider',
      email: 'novolider@igreja.com',
      emailVerified: true,
      name: 'Novo Líder',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces ADMIN-only access on /api/v1/users endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/users').expect(HttpStatus.UNAUTHORIZED);

    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', 'Bearer leader-token')
      .expect(HttpStatus.FORBIDDEN);

    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', 'Bearer member-token')
      .expect(HttpStatus.FORBIDDEN);

    await request(app.getHttpServer())
      .get('/api/v1/users/audit-logs')
      .set('Authorization', 'Bearer leader-token')
      .expect(HttpStatus.FORBIDDEN);
  });

  it('supports pre-registration, first login preserving role, role change, deactivation blocking /auth/me, and audit logs', async () => {
    const preReg = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', 'Bearer admin-token')
      .send({
        name: 'Novo Líder',
        email: '  NovoLider@Igreja.COM ',
        role: ChurchRole.ADMIN,
      })
      .expect(HttpStatus.CREATED);

    expect(preReg.body.email).toBe('novolider@igreja.com');
    expect(preReg.body.hasLoggedIn).toBe(false);
    expect(preReg.body.role).toBe(ChurchRole.ADMIN);

    const newUserId = preReg.body.id as string;

    // First login links authUserId and preserves pre-assigned ADMIN role
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer pending-login-token')
      .expect(HttpStatus.OK);
    expect(meRes.body.role).toBe(ChurchRole.ADMIN);

    // Demote to MEMBER
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${newUserId}/role`)
      .set('Authorization', 'Bearer admin-token')
      .send({ role: ChurchRole.MEMBER })
      .expect(HttpStatus.OK);

    // Promote back to ADMIN
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${newUserId}/role`)
      .set('Authorization', 'Bearer admin-token')
      .send({ role: ChurchRole.ADMIN })
      .expect(HttpStatus.OK);

    // Cannot deactivate self
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${ADMIN_ID}/status`)
      .set('Authorization', 'Bearer admin-token')
      .send({ isActive: false })
      .expect(HttpStatus.FORBIDDEN);

    // Deactivate newly promoted ADMIN -> demotes to MEMBER and immediately blocks /auth/me
    const deactivated = await request(app.getHttpServer())
      .patch(`/api/v1/users/${newUserId}/status`)
      .set('Authorization', 'Bearer admin-token')
      .send({ isActive: false })
      .expect(HttpStatus.OK);

    expect(deactivated.body.isActive).toBe(false);
    expect(deactivated.body.role).toBe(ChurchRole.MEMBER);

    const blockedMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer pending-login-token')
      .expect(HttpStatus.FORBIDDEN);
    expect(blockedMe.body.error.code).toBe(ErrorCode.USER_INACTIVE);

    // Cannot delete a user who already logged in
    await request(app.getHttpServer())
      .delete(`/api/v1/users/${newUserId}`)
      .set('Authorization', 'Bearer admin-token')
      .expect(HttpStatus.CONFLICT);

    // Audit trail contains PRE_REGISTERED, ROLE_CHANGED, DEACTIVATED
    const audit = await request(app.getHttpServer())
      .get('/api/v1/users/audit-logs')
      .set('Authorization', 'Bearer admin-token')
      .expect(HttpStatus.OK);

    const actions = (audit.body.data as Array<{ action: string }>).map((l) => l.action);
    expect(actions).toEqual([
      ChurchAccessAuditAction.DEACTIVATED,
      ChurchAccessAuditAction.ROLE_CHANGED,
      ChurchAccessAuditAction.ROLE_CHANGED,
      ChurchAccessAuditAction.PRE_REGISTERED,
    ]);
  });

  it('allows cancelling a pending pre-registration and rejects invalid UUIDs with 422', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/users/not-a-uuid/role')
      .set('Authorization', 'Bearer admin-token')
      .send({ role: ChurchRole.MEMBER })
      .expect(HttpStatus.UNPROCESSABLE_ENTITY);

    const created = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', 'Bearer admin-token')
      .send({
        name: 'Digitado Errado',
        email: 'errado@igreja.com',
        role: ChurchRole.MEMBER,
      })
      .expect(HttpStatus.CREATED);

    await request(app.getHttpServer())
      .delete(`/api/v1/users/${created.body.id}`)
      .set('Authorization', 'Bearer admin-token')
      .expect(HttpStatus.NO_CONTENT);

    const list = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', 'Bearer admin-token')
      .expect(HttpStatus.OK);
    expect(list.body.summary.totalUsers).toBe(3);

    const audit = await request(app.getHttpServer())
      .get('/api/v1/users/audit-logs?action=PRE_REGISTRATION_CANCELLED')
      .set('Authorization', 'Bearer admin-token')
      .expect(HttpStatus.OK);
    expect(audit.body.data).toHaveLength(1);
    expect(audit.body.data[0].targetUserId).toBeNull();
    expect(audit.body.data[0].targetEmail).toBe('errado@igreja.com');
  });
});
