import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ErrorCode,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  normalizeEmail,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  GuardianRelationship as PrismaGuardianRelationship,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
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
}

interface StoredMembership {
  id: string;
  churchId: string;
  userId: string;
  role: PrismaChurchRole;
}

interface StoredPerson {
  id: string;
  churchId: string;
  userId: string | null;
  fullName: string;
  displayName: string | null;
  gender: PrismaPersonGender | null;
  birthDate: Date | null;
  affiliation: PrismaPersonAffiliation;
  email: string | null;
  phone: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredPersonGuardian {
  id: string;
  churchId: string;
  dependentPersonId: string;
  guardianPersonId: string;
  relationship: PrismaGuardianRelationship;
  isPrimary: boolean;
  canPickup: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';
const CHURCH_B_USER_ID = '550e8400-e29b-41d4-a716-446655440091';
const CHURCH_B_PERSON_ID = '550e8400-e29b-41d4-a716-446655440092';

class InMemoryPeopleFamilyPrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private people = new Map<string, StoredPerson>();
  private personGuardians = new Map<string, StoredPersonGuardian>();

  reset(): void {
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.people.clear();
    this.personGuardians.clear();

    this.churches.set(CHURCH_A_ID, {
      id: CHURCH_A_ID,
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    });
    this.churches.set(CHURCH_B_ID, {
      id: CHURCH_B_ID,
      name: 'Igreja Vizinha',
      slug: 'igreja-vizinha',
      timezone: 'America/Sao_Paulo',
    });

    const userB: StoredUser = {
      id: CHURCH_B_USER_ID,
      authUserId: 'sub-user-b',
      email: 'usuario.b@outra.com',
      name: 'Usuário B',
      avatarUrl: null,
      isActive: true,
    };
    this.users.set(userB.id, userB);
    this.memberships.set(`${CHURCH_B_ID}:${userB.id}`, {
      id: randomUUID(),
      churchId: CHURCH_B_ID,
      userId: userB.id,
      role: PrismaChurchRole.MEMBER,
    });

    const now = new Date('2026-12-19T12:00:00.000Z');
    this.people.set(CHURCH_B_PERSON_ID, {
      id: CHURCH_B_PERSON_ID,
      churchId: CHURCH_B_ID,
      userId: userB.id,
      fullName: 'Criança Igreja B',
      displayName: 'B',
      gender: PrismaPersonGender.FEMALE,
      birthDate: new Date(Date.UTC(2020, 4, 10)),
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: null,
      phone: null,
      notes: 'Nota privada Igreja B',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const leaderA: StoredUser = {
      id: '550e8400-e29b-41d4-a716-446655440010',
      authUserId: 'sub-leader-a',
      email: 'leader@igreja.com',
      name: 'Líder A',
      avatarUrl: null,
      isActive: true,
    };
    this.users.set(leaderA.id, leaderA);
    this.memberships.set(`${CHURCH_A_ID}:${leaderA.id}`, {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      userId: leaderA.id,
      role: PrismaChurchRole.ADMIN,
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
        return Array.from(this.churches.values()).find((c) => c.slug === args.where.slug) ?? null;
      }
      return null;
    },
  };

  readonly user = {
    findUnique: async (args: { where: { authUserId?: string; email?: string; id?: string } }) => {
      if (args.where.id) return this.users.get(args.where.id) ?? null;
      if (args.where.authUserId) {
        return (
          Array.from(this.users.values()).find((u) => u.authUserId === args.where.authUserId) ??
          null
        );
      }
      if (args.where.email) {
        const email = normalizeEmail(args.where.email);
        return Array.from(this.users.values()).find((u) => u.email === email) ?? null;
      }
      return null;
    },
    create: async (args: { data: Omit<StoredUser, 'id' | 'isActive'> }) => {
      const created: StoredUser = {
        id: randomUUID(),
        authUserId: args.data.authUserId,
        email: args.data.email,
        name: args.data.name,
        avatarUrl: args.data.avatarUrl,
        isActive: true,
      };
      this.users.set(created.id, created);
      return created;
    },
    update: async (args: { where: { id: string }; data: Partial<StoredUser> }) => {
      const existing = this.users.get(args.where.id)!;
      const next = { ...existing, ...args.data };
      this.users.set(next.id, next);
      return next;
    },
  };

  readonly churchMembership = {
    findUnique: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      include?: { user?: boolean };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const membership = this.memberships.get(key) ?? null;
      if (!membership) return null;
      return {
        ...membership,
        ...(args.include?.user ? { user: this.users.get(membership.userId)! } : {}),
      };
    },
    upsert: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      create: { churchId: string; userId: string; role: PrismaChurchRole };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (existing) return existing;
      const created: StoredMembership = {
        id: randomUUID(),
        churchId: args.create.churchId,
        userId: args.create.userId,
        role: args.create.role,
      };
      this.memberships.set(key, created);
      return created;
    },
  };

  readonly person = {
    findMany: async (args: {
      where?: {
        churchId?: string;
        isActive?: boolean;
        affiliation?: PrismaPersonAffiliation;
        birthDate?: Date;
      };
      include?: {
        user?: boolean;
        guardianLinks?: { where?: { churchId?: string; guardianPersonId?: string } };
      };
    }) => {
      const filtered = this.filterPeople(args.where);
      return filtered.map((p) => ({
        ...p,
        ...(args.include?.user
          ? { user: p.userId ? (this.users.get(p.userId) ?? null) : null }
          : {}),
        ...(args.include?.guardianLinks
          ? {
              guardianLinks: Array.from(this.personGuardians.values()).filter((g) => {
                if (g.dependentPersonId !== p.id) return false;
                if (
                  args.include?.guardianLinks?.where?.churchId &&
                  g.churchId !== args.include.guardianLinks.where.churchId
                ) {
                  return false;
                }
                if (
                  args.include?.guardianLinks?.where?.guardianPersonId &&
                  g.guardianPersonId !== args.include.guardianLinks.where.guardianPersonId
                ) {
                  return false;
                }
                return true;
              }),
            }
          : {}),
      }));
    },
    count: async (args: {
      where?: {
        churchId?: string;
        isActive?: boolean;
        affiliation?: PrismaPersonAffiliation;
        birthDate?: Date;
      };
    }) => this.filterPeople(args.where).length,
    findFirst: async (args: {
      where: { id: string; churchId: string };
      include?: { user?: boolean };
    }) => {
      const found = this.people.get(args.where.id);
      if (!found || found.churchId !== args.where.churchId) return null;
      return {
        ...found,
        ...(args.include?.user
          ? { user: found.userId ? (this.users.get(found.userId) ?? null) : null }
          : {}),
      };
    },
    findUnique: async (args: {
      where: {
        churchId_userId?: { churchId: string; userId: string };
        churchId_email?: { churchId: string; email: string | null };
      };
    }) => {
      if (args.where.churchId_userId) {
        const { churchId, userId } = args.where.churchId_userId;
        return (
          Array.from(this.people.values()).find(
            (p) => p.churchId === churchId && p.userId === userId,
          ) ?? null
        );
      }
      if (args.where.churchId_email) {
        const { churchId, email } = args.where.churchId_email;
        if (email === null) return null;
        return (
          Array.from(this.people.values()).find(
            (p) => p.churchId === churchId && p.email === email,
          ) ?? null
        );
      }
      return null;
    },
    create: async (args: {
      data: Partial<StoredPerson> & { churchId: string; fullName: string };
      include?: { user?: boolean };
    }) => {
      const now = new Date();
      const created: StoredPerson = {
        id: randomUUID(),
        churchId: args.data.churchId,
        userId: args.data.userId ?? null,
        fullName: args.data.fullName,
        displayName: args.data.displayName ?? null,
        gender: args.data.gender ?? null,
        birthDate: args.data.birthDate ?? null,
        affiliation: args.data.affiliation ?? PrismaPersonAffiliation.CHURCH,
        email: args.data.email ?? null,
        phone: args.data.phone ?? null,
        notes: args.data.notes ?? null,
        isActive: args.data.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      };
      this.people.set(created.id, created);
      return {
        ...created,
        ...(args.include?.user
          ? { user: created.userId ? (this.users.get(created.userId) ?? null) : null }
          : {}),
      };
    },
    update: async (args: {
      where: { id: string };
      data: Partial<StoredPerson>;
      include?: { user?: boolean };
    }) => {
      const existing = this.people.get(args.where.id)!;
      const next: StoredPerson = { ...existing, ...args.data, updatedAt: new Date() };
      this.people.set(next.id, next);
      return {
        ...next,
        ...(args.include?.user
          ? { user: next.userId ? (this.users.get(next.userId) ?? null) : null }
          : {}),
      };
    },
    updateMany: async (args: {
      where: { id: string; churchId: string; userId: null; isActive: boolean };
      data: Partial<StoredPerson>;
    }) => {
      const existing = this.people.get(args.where.id);
      if (
        !existing ||
        existing.churchId !== args.where.churchId ||
        existing.userId !== args.where.userId ||
        existing.isActive !== args.where.isActive
      ) {
        return { count: 0 };
      }
      this.people.set(existing.id, { ...existing, ...args.data, updatedAt: new Date() });
      return { count: 1 };
    },
  };

  readonly family = {
    create: async (args: { data: Record<string, unknown> }) => ({
      id: randomUUID(),
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...args.data,
    }),
    findFirst: async () => null,
    delete: async () => undefined,
  };

  readonly familyMember = {
    findFirst: async () => null,
    findMany: async () => [],
    create: async (args: { data: Record<string, unknown> }) => ({
      id: randomUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...args.data,
    }),
    createMany: async () => ({ count: 0 }),
    delete: async () => undefined,
  };

  readonly personGuardian = {
    createMany: async () => ({ count: 0 }),
    findMany: async (args: {
      where?: {
        churchId?: string;
        dependentPersonId?: string;
        guardianPersonId?: string | { not: string };
      };
      include?: {
        dependentPerson?: boolean | { include?: { guardianLinks?: unknown } };
        guardianPerson?: boolean;
      };
    }) => {
      const rows = Array.from(this.personGuardians.values()).filter((g) => {
        if (args.where?.churchId && g.churchId !== args.where.churchId) return false;
        if (args.where?.dependentPersonId && g.dependentPersonId !== args.where.dependentPersonId) {
          return false;
        }
        if (typeof args.where?.guardianPersonId === 'string') {
          if (g.guardianPersonId !== args.where.guardianPersonId) return false;
        } else if (
          args.where?.guardianPersonId &&
          'not' in args.where.guardianPersonId &&
          g.guardianPersonId === args.where.guardianPersonId.not
        ) {
          return false;
        }
        return true;
      });

      rows.sort(
        (a, b) =>
          Number(b.isPrimary) - Number(a.isPrimary) ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      );

      return rows.map((row) => this.hydrateGuardianRow(row, args.include));
    },
    findFirst: async (args: {
      where: {
        id?: string;
        churchId?: string;
        dependentPersonId?: string;
        guardianPersonId?: string;
      };
      include?: { dependentPerson?: boolean; guardianPerson?: boolean };
    }) => {
      const found = Array.from(this.personGuardians.values()).find((g) => {
        if (args.where.id && g.id !== args.where.id) return false;
        if (args.where.churchId && g.churchId !== args.where.churchId) return false;
        if (args.where.dependentPersonId && g.dependentPersonId !== args.where.dependentPersonId) {
          return false;
        }
        if (args.where.guardianPersonId && g.guardianPersonId !== args.where.guardianPersonId) {
          return false;
        }
        return true;
      });
      if (!found) return null;
      return this.hydrateGuardianRow(found, args.include);
    },
    create: async (args: {
      data: Omit<StoredPersonGuardian, 'id' | 'createdAt' | 'updatedAt'>;
      include?: { dependentPerson?: boolean; guardianPerson?: boolean };
    }) => {
      const duplicate = Array.from(this.personGuardians.values()).find(
        (g) =>
          g.dependentPersonId === args.data.dependentPersonId &&
          g.guardianPersonId === args.data.guardianPersonId,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.0.0',
          meta: { target: ['dependent_person_id', 'guardian_person_id'] },
        });
      }
      const now = new Date();
      const created: StoredPersonGuardian = {
        id: randomUUID(),
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.personGuardians.set(created.id, created);
      return this.hydrateGuardianRow(created, args.include);
    },
    update: async (args: {
      where: { id: string };
      data: Partial<StoredPersonGuardian>;
      include?: { dependentPerson?: boolean; guardianPerson?: boolean };
    }) => {
      const existing = this.personGuardians.get(args.where.id)!;
      const next: StoredPersonGuardian = { ...existing, ...args.data, updatedAt: new Date() };
      this.personGuardians.set(next.id, next);
      return this.hydrateGuardianRow(next, args.include);
    },
    deleteMany: async (args: {
      where: { id: string; churchId: string; dependentPersonId: string };
    }) => {
      const existing = this.personGuardians.get(args.where.id);
      if (
        !existing ||
        existing.churchId !== args.where.churchId ||
        existing.dependentPersonId !== args.where.dependentPersonId
      ) {
        return { count: 0 };
      }
      this.personGuardians.delete(existing.id);
      return { count: 1 };
    },
  };

  private hydrateGuardianRow(
    row: StoredPersonGuardian,
    include?: {
      dependentPerson?: boolean | { include?: { guardianLinks?: unknown } };
      guardianPerson?: boolean;
    },
  ) {
    const dep = this.people.get(row.dependentPersonId)!;
    const gua = this.people.get(row.guardianPersonId)!;
    const expandDep =
      typeof include?.dependentPerson === 'object' && include.dependentPerson.include?.guardianLinks
        ? {
            ...dep,
            guardianLinks: Array.from(this.personGuardians.values())
              .filter((g) => g.churchId === row.churchId && g.dependentPersonId === dep.id)
              .map((g) => ({
                ...g,
                guardianPerson: this.people.get(g.guardianPersonId)!,
              })),
          }
        : dep;

    return {
      ...row,
      ...(include?.dependentPerson ? { dependentPerson: expandDep } : {}),
      ...(include?.guardianPerson ? { guardianPerson: gua } : {}),
    };
  }

  private filterPeople(where?: {
    churchId?: string;
    isActive?: boolean;
    affiliation?: PrismaPersonAffiliation;
    birthDate?: Date;
  }): StoredPerson[] {
    return Array.from(this.people.values()).filter((p) => {
      if (where?.churchId && p.churchId !== where.churchId) return false;
      if (where?.isActive !== undefined && p.isActive !== where.isActive) return false;
      if (where?.affiliation && p.affiliation !== where.affiliation) return false;
      if (where?.birthDate) {
        if (!p.birthDate) return false;
        if (p.birthDate.toISOString().slice(0, 10) !== where.birthDate.toISOString().slice(0, 10)) {
          return false;
        }
      }
      return true;
    });
  }
}

class FakeTokenVerifier implements AuthTokenVerifier {
  private readonly tokens: Record<string, VerifiedAuthToken> = {
    'token-leader': {
      subject: 'sub-leader-a',
      email: 'leader@igreja.com',
      name: 'Líder A',
      avatarUrl: undefined,
      emailVerified: true,
    },
    'token-father': {
      subject: 'sub-father',
      email: 'pai@igreja.com',
      name: 'Carlos Silva',
      avatarUrl: undefined,
      emailVerified: true,
    },
    'token-mother': {
      subject: 'sub-mother',
      email: 'mae@igreja.com',
      name: 'Ana Silva',
      avatarUrl: undefined,
      emailVerified: true,
    },
  };

  async verify(token: string): Promise<VerifiedAuthToken> {
    const found = this.tokens[token];
    if (!found) {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED);
    }
    return found;
  }
}

describe('People Family E2E (/api/v1/people)', () => {
  let app: INestApplication;
  let prismaMock: InMemoryPeopleFamilyPrismaService;

  beforeAll(async () => {
    prismaMock = new InMemoryPeopleFamilyPrismaService();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useClass(FakeTokenVerifier)
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) => {
          const values: Record<string, string | number> = {
            NODE_ENV: 'test',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            SUPABASE_URL: 'https://fake.supabase.co',
            SUPABASE_JWKS_URL: 'https://fake.supabase.co/auth/v1/.well-known/jwks.json',
            CORS_ORIGIN: 'http://localhost:5173',
          };
          return values[key];
        },
        getOrThrow: (key: string) => {
          const values: Record<string, string | number> = {
            NODE_ENV: 'test',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            SUPABASE_URL: 'https://fake.supabase.co',
            SUPABASE_JWKS_URL: 'https://fake.supabase.co/auth/v1/.well-known/jwks.json',
            CORS_ORIGIN: 'http://localhost:5173',
          };
          const val = values[key];
          if (val === undefined) {
            throw new Error(`Missing config ${key}`);
          }
          return val;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    prismaMock.reset();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('runs complete family flow: father registers child → mother hits privacy-safe duplicate alert → leader links mother → mother edits with coGuardians', async () => {
    const fatherProfile = await request(app.getHttpServer())
      .post('/api/v1/people/me')
      .set('Authorization', 'Bearer token-father')
      .send({
        fullName: 'Carlos Silva',
        displayName: 'Carlão',
        phone: '(11) 99999-1111',
        gender: PersonGender.MALE,
        birthDate: '1990-02-10',
      })
      .expect(201);

    expect(fatherProfile.body.birthDate).toBe('1990-02-10');
    expect(fatherProfile.body.affiliation).toBe(PersonAffiliation.CHURCH);

    const motherProfile = await request(app.getHttpServer())
      .post('/api/v1/people/me')
      .set('Authorization', 'Bearer token-mother')
      .send({
        fullName: 'Ana Silva',
        phone: '(11) 98888-2222',
        gender: PersonGender.FEMALE,
      })
      .expect(201);

    const childRes = await request(app.getHttpServer())
      .post('/api/v1/people/me/dependents')
      .set('Authorization', 'Bearer token-father')
      .send({
        fullName: 'Pedro Henrique Silva',
        displayName: 'Pedrinho',
        birthDate: '2020-05-10',
        gender: PersonGender.MALE,
        relationship: GuardianRelationship.PARENT,
      })
      .expect(201);

    const childId = childRes.body.dependentPersonId as string;
    expect(childRes.body).not.toHaveProperty('notes');

    // Father tries to register same child again -> ALREADY_LINKED_DEPENDENT even with confirmNotDuplicate
    const alreadyRes = await request(app.getHttpServer())
      .post('/api/v1/people/me/dependents')
      .set('Authorization', 'Bearer token-father')
      .send({
        fullName: 'Pedro Silva',
        birthDate: '2020-05-10',
        confirmNotDuplicate: true,
      })
      .expect(409);
    expect(alreadyRes.body.error.details).toEqual({ reason: 'ALREADY_LINKED_DEPENDENT' });

    // Mother tries registering same child -> POSSIBLE_DUPLICATE_DEPENDENT with ZERO PII leakage
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/people/me/dependents')
      .set('Authorization', 'Bearer token-mother')
      .send({
        fullName: 'Pedro Silva',
        birthDate: '2020-05-10',
      })
      .expect(409);

    expect(dupRes.body.error.details).toEqual({ reason: 'POSSIBLE_DUPLICATE_DEPENDENT' });
    expect(JSON.stringify(dupRes.body)).not.toContain(childId);
    expect(JSON.stringify(dupRes.body)).not.toContain('Carlos');
    expect(JSON.stringify(dupRes.body)).not.toContain('Henrique');

    // Homonym creation allowed when confirmNotDuplicate is true
    await request(app.getHttpServer())
      .post('/api/v1/people/me/dependents')
      .set('Authorization', 'Bearer token-mother')
      .send({
        fullName: 'Pedro Silva',
        birthDate: '2020-05-10',
        confirmNotDuplicate: true,
      })
      .expect(201);

    // Leader links mother as 2nd guardian to father's child
    const linkRes = await request(app.getHttpServer())
      .post(`/api/v1/people/${childId}/guardians`)
      .set('Authorization', 'Bearer token-leader')
      .send({
        guardianPersonId: motherProfile.body.id,
        relationship: GuardianRelationship.PARENT,
        isPrimary: true,
        canPickup: true,
        notes: 'Nota interna confidencial',
      })
      .expect(201);

    expect(linkRes.body.notes).toBe('Nota interna confidencial');

    // Mother lists dependents and sees coGuardians without internal notes
    const motherDeps = await request(app.getHttpServer())
      .get('/api/v1/people/me/dependents')
      .set('Authorization', 'Bearer token-mother')
      .expect(200);

    const sharedChild = (motherDeps.body.data as Array<Record<string, unknown>>).find(
      (d) => d.dependentPersonId === childId,
    );
    expect(sharedChild).toBeDefined();
    expect(sharedChild).not.toHaveProperty('notes');
    const coGuardians = sharedChild?.coGuardians as Array<Record<string, unknown>>;
    expect(coGuardians).toHaveLength(1);
    expect(coGuardians[0]?.fullName).toBe('Carlos Silva');
    expect(coGuardians[0]).not.toHaveProperty('notes');

    // Mother edits shared child
    const edited = await request(app.getHttpServer())
      .patch(`/api/v1/people/me/dependents/${childId}`)
      .set('Authorization', 'Bearer token-mother')
      .send({ displayName: 'Pedro H.' })
      .expect(200);
    expect(edited.body.displayName).toBe('Pedro H.');

    // Leader sees both guardians on the child
    const listGuardians = await request(app.getHttpServer())
      .get(`/api/v1/people/${childId}/guardians`)
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(listGuardians.body.guardians).toHaveLength(2);

    // Leader updates and unlinks mother's link without deleting child
    await request(app.getHttpServer())
      .patch(`/api/v1/people/${childId}/guardians/${linkRes.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ canPickup: false })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/people/${childId}/guardians/${linkRes.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(204);

    // Child still exists
    await request(app.getHttpServer())
      .get(`/api/v1/people/${childId}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
  });

  it('enforces affiliation filter, VISITOR → CHURCH promotion, future birthDate 422, RBAC, and multi-church isolation', async () => {
    const visitor = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({
        fullName: 'Família Visitante',
        birthDate: '2021-07-01',
        affiliation: PersonAffiliation.VISITOR,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({
        fullName: 'Membro Igreja',
        affiliation: PersonAffiliation.CHURCH,
      })
      .expect(201);

    // Omitting affiliation returns ALL records
    const allRes = await request(app.getHttpServer())
      .get('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(allRes.body.data).toHaveLength(2);

    // Filtering VISITOR returns only visitor
    const visitorOnly = await request(app.getHttpServer())
      .get('/api/v1/people?affiliation=VISITOR')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(visitorOnly.body.data).toHaveLength(1);
    expect(visitorOnly.body.data[0].id).toBe(visitor.body.id);

    // Promote VISITOR -> CHURCH
    const promoted = await request(app.getHttpServer())
      .patch(`/api/v1/people/${visitor.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ affiliation: PersonAffiliation.CHURCH })
      .expect(200);
    expect(promoted.body.affiliation).toBe(PersonAffiliation.CHURCH);

    // Reject future birthDate with 422
    await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({ fullName: 'Futuro', birthDate: '2999-01-01' })
      .expect(422);

    // Self-link rejected with 422
    await request(app.getHttpServer())
      .post(`/api/v1/people/${visitor.body.id}/guardians`)
      .set('Authorization', 'Bearer token-leader')
      .send({ guardianPersonId: visitor.body.id })
      .expect(422);

    // Multi-church isolation: churchB person returns 404
    await request(app.getHttpServer())
      .get(`/api/v1/people/${CHURCH_B_PERSON_ID}/guardians`)
      .set('Authorization', 'Bearer token-leader')
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/people/${visitor.body.id}/guardians`)
      .set('Authorization', 'Bearer token-leader')
      .send({ guardianPersonId: CHURCH_B_PERSON_ID })
      .expect(404);

    // RBAC: MEMBER gets 403 on leadership guardian endpoints
    await request(app.getHttpServer())
      .get(`/api/v1/people/${visitor.body.id}/guardians`)
      .set('Authorization', 'Bearer token-father')
      .expect(403);
  });
});
