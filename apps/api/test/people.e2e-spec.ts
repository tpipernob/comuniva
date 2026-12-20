import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { ErrorCode, PersonGender, normalizeEmail } from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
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

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';
const CHURCH_B_USER_ID = '550e8400-e29b-41d4-a716-446655440091';
const CHURCH_B_PERSON_ID = '550e8400-e29b-41d4-a716-446655440092';
const FREE_USER_A_ID = '550e8400-e29b-41d4-a716-446655440021';

class InMemoryPeoplePrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private people = new Map<string, StoredPerson>();

  reset(): void {
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.people.clear();

    const churchA: StoredChurch = {
      id: CHURCH_A_ID,
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    };
    const churchB: StoredChurch = {
      id: CHURCH_B_ID,
      name: 'Igreja Vizinha',
      slug: 'igreja-vizinha',
      timezone: 'America/Sao_Paulo',
    };
    this.churches.set(churchA.id, churchA);
    this.churches.set(churchB.id, churchB);

    const leaderA: StoredUser = {
      id: '550e8400-e29b-41d4-a716-446655440010',
      authUserId: 'sub-leader-a',
      email: 'leader@igreja.com',
      name: 'Líder Igreja A',
      avatarUrl: null,
      isActive: true,
    };
    this.users.set(leaderA.id, leaderA);
    this.memberships.set(`${CHURCH_A_ID}:${leaderA.id}`, {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      userId: leaderA.id,
      role: PrismaChurchRole.LEADER,
    });

    const freeUserA: StoredUser = {
      id: FREE_USER_A_ID,
      authUserId: 'sub-free-a',
      email: 'disponivel@igreja.com',
      name: 'Conta Disponível A',
      avatarUrl: null,
      isActive: true,
    };
    this.users.set(freeUserA.id, freeUserA);
    this.memberships.set(`${CHURCH_A_ID}:${freeUserA.id}`, {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      userId: freeUserA.id,
      role: PrismaChurchRole.MEMBER,
    });

    const userB: StoredUser = {
      id: CHURCH_B_USER_ID,
      authUserId: 'sub-user-b',
      email: 'usuario.b@outra.com',
      name: 'Usuário Igreja B',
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

    const now = new Date('2026-12-17T16:00:00.000Z');
    this.people.set(CHURCH_B_PERSON_ID, {
      id: CHURCH_B_PERSON_ID,
      churchId: CHURCH_B_ID,
      userId: CHURCH_B_USER_ID,
      fullName: 'Pessoa Secreta Igreja B',
      displayName: 'Secreta B',
      gender: PrismaPersonGender.FEMALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'usuario.b@outra.com',
      phone: '11988887777',
      notes: 'Notas confidenciais da igreja B',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  async checkHealth(): Promise<boolean> {
    return true;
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
    findUnique: async (args: { where: { id?: string; authUserId?: string; email?: string } }) => {
      if (args.where.id) return this.users.get(args.where.id) ?? null;
      if (args.where.authUserId) {
        return (
          Array.from(this.users.values()).find((u) => u.authUserId === args.where.authUserId) ??
          null
        );
      }
      if (args.where.email) {
        return Array.from(this.users.values()).find((u) => u.email === args.where.email) ?? null;
      }
      return null;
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
      const created: StoredUser = {
        id: randomUUID(),
        authUserId: args.data.authUserId ?? null,
        email: args.data.email,
        name: args.data.name,
        avatarUrl: args.data.avatarUrl ?? null,
        isActive: args.data.isActive ?? true,
      };
      this.users.set(created.id, created);
      return created;
    },
    update: async (args: {
      where: { id: string };
      data: { authUserId?: string; avatarUrl?: string };
    }) => {
      const existing = this.users.get(args.where.id)!;
      const updated = { ...existing, ...args.data };
      this.users.set(updated.id, updated);
      return updated;
    },
  };

  readonly churchMembership = {
    findUnique: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      include?: { user?: boolean; church?: boolean };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const membership = this.memberships.get(key);
      if (!membership) return null;
      return {
        ...membership,
        ...(args.include?.user ? { user: this.users.get(membership.userId) } : {}),
        ...(args.include?.church ? { church: this.churches.get(membership.churchId) } : {}),
      };
    },
    findMany: async (args: {
      where: {
        churchId: string;
        user?: {
          isActive?: boolean;
          OR?: Array<{
            name?: { contains: string };
            email?: { contains: string };
          }>;
        };
      };
      include?: { user?: boolean };
    }) => {
      const search =
        args.where.user?.OR?.[0]?.name?.contains?.toLowerCase() ??
        args.where.user?.OR?.[1]?.email?.contains?.toLowerCase();

      return Array.from(this.memberships.values())
        .filter((m) => m.churchId === args.where.churchId)
        .map((m) => ({ ...m, user: this.users.get(m.userId)! }))
        .filter((m) =>
          args.where.user?.isActive !== undefined
            ? m.user.isActive === args.where.user.isActive
            : true,
        )
        .filter((m) =>
          search
            ? m.user.name.toLowerCase().includes(search) ||
              m.user.email.toLowerCase().includes(search)
            : true,
        )
        .sort((a, b) => a.user.name.localeCompare(b.user.name));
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
        gender?: PrismaPersonGender;
        isActive?: boolean;
        userId?: { not: null } | null;
        OR?: Array<{
          fullName?: { contains: string };
          displayName?: { contains: string };
          email?: { contains: string };
        }>;
      };
      include?: { user?: boolean };
      skip?: number;
      take?: number;
    }) => {
      const filtered = this.filterPeople(args.where);
      filtered.sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id));
      const start = args.skip ?? 0;
      const sliced = args.take !== undefined ? filtered.slice(start, start + args.take) : filtered;
      return sliced.map((p) => ({
        ...p,
        ...(args.include?.user
          ? { user: p.userId ? (this.users.get(p.userId) ?? null) : null }
          : {}),
      }));
    },
    count: async (args: { where?: Parameters<InMemoryPeoplePrismaService['filterPeople']>[0] }) => {
      return this.filterPeople(args.where).length;
    },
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
        churchId_email?: { churchId: string; email: string };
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
        return (
          Array.from(this.people.values()).find(
            (p) => p.churchId === churchId && p.email === email,
          ) ?? null
        );
      }
      return null;
    },
    create: async (args: {
      data: Omit<
        StoredPerson,
        | 'id'
        | 'createdAt'
        | 'updatedAt'
        | 'displayName'
        | 'gender'
        | 'birthDate'
        | 'affiliation'
        | 'email'
        | 'phone'
        | 'notes'
      > & {
        displayName?: string | null;
        gender?: PrismaPersonGender | null;
        birthDate?: Date | null;
        affiliation?: PrismaPersonAffiliation;
        email?: string | null;
        phone?: string | null;
        notes?: string | null;
      };
      include?: { user?: boolean };
    }) => {
      this.assertUniquePerson(args.data.churchId, args.data.userId, args.data.email ?? null);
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
      const next: StoredPerson = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.assertUniquePerson(next.churchId, next.userId, next.email, existing.id);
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
      const next: StoredPerson = { ...existing, ...args.data, updatedAt: new Date() };
      this.assertUniquePerson(next.churchId, next.userId, next.email, existing.id);
      this.people.set(next.id, next);
      return { count: 1 };
    },
  };

  private filterPeople(where?: {
    churchId?: string;
    gender?: PrismaPersonGender;
    isActive?: boolean;
    userId?: { not: null } | null;
    OR?: Array<{
      fullName?: { contains: string };
      displayName?: { contains: string };
      email?: { contains: string };
    }>;
  }): StoredPerson[] {
    const search = where?.OR?.[0]?.fullName?.contains?.toLowerCase();

    return Array.from(this.people.values()).filter((p) => {
      if (where?.churchId && p.churchId !== where.churchId) return false;
      if (where?.gender && p.gender !== where.gender) return false;
      if (where?.isActive !== undefined && p.isActive !== where.isActive) return false;
      if (where?.userId === null && p.userId !== null) return false;
      if (
        where?.userId &&
        typeof where.userId === 'object' &&
        'not' in where.userId &&
        p.userId === null
      ) {
        return false;
      }
      if (search) {
        const matches =
          p.fullName.toLowerCase().includes(search) ||
          (p.displayName?.toLowerCase().includes(search) ?? false) ||
          (p.email?.toLowerCase().includes(search) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }

  private assertUniquePerson(
    churchId: string,
    userId: string | null,
    email: string | null,
    excludeId?: string,
  ): void {
    for (const p of this.people.values()) {
      if (p.id === excludeId || p.churchId !== churchId) continue;
      if (email !== null && p.email === email) {
        throw new Prisma.PrismaClientKnownRequestError('Duplicate email', {
          code: 'P2002',
          clientVersion: '6.19.3',
          meta: { target: ['church_id', 'email'] },
        });
      }
      if (userId !== null && p.userId === userId) {
        throw new Prisma.PrismaClientKnownRequestError('Duplicate user', {
          code: 'P2002',
          clientVersion: '6.19.3',
          meta: { target: ['church_id', 'user_id'] },
        });
      }
    }
  }
}

describe('People Module (E2E)', () => {
  let app: INestApplication;
  let fakePrisma: InMemoryPeoplePrismaService;
  let openApiPaths: string[];

  const tokens = new Map<string, VerifiedAuthToken>([
    [
      'token-leader',
      {
        subject: 'sub-leader-a',
        email: normalizeEmail('leader@igreja.com'),
        emailVerified: true,
        name: 'Líder Igreja A',
      },
    ],
    [
      'token-prelinked-member',
      {
        subject: 'sub-prelinked',
        email: normalizeEmail('joao.louvor@gmail.com'),
        emailVerified: true,
        name: 'João Louvor',
      },
    ],
    [
      'token-self-member',
      {
        subject: 'sub-self',
        email: normalizeEmail('maria.self@gmail.com'),
        emailVerified: true,
        name: 'Maria Clara',
      },
    ],
    [
      'token-free-a',
      {
        subject: 'sub-free-a',
        email: normalizeEmail('disponivel@igreja.com'),
        emailVerified: true,
        name: 'Conta Disponível A',
      },
    ],
  ]);

  const stubVerifier: AuthTokenVerifier = {
    verify: async (rawToken: string) => {
      const verified = tokens.get(rawToken);
      if (!verified) {
        throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED);
      }
      return verified;
    },
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres';
    process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
    process.env.SUPABASE_URL = 'https://demo.supabase.co';
    process.env.DEFAULT_CHURCH_SLUG = 'igreja-local';

    fakePrisma = new InMemoryPeoplePrismaService();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) => {
          const testConfig: Record<string, unknown> = {
            NODE_ENV: 'test',
            PORT: 3000,
            CORS_ORIGINS: ['http://localhost:5173'],
            ENABLE_SWAGGER: false,
            DATABASE_URL: 'postgresql://postgres:test@localhost:6543/postgres',
            DIRECT_URL: 'postgresql://postgres:test@localhost:5432/postgres',
            SUPABASE_URL: 'https://demo.supabase.co',
            SUPABASE_JWKS_URL: 'https://demo.supabase.co/auth/v1/.well-known/jwks.json',
            DEFAULT_CHURCH_NAME: 'Igreja Local',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            DEFAULT_CHURCH_TIMEZONE: 'America/Sao_Paulo',
          };
          return testConfig[key];
        },
      })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useValue(stubVerifier)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');

    const swaggerConfig = new DocumentBuilder()
      .setTitle('Comuniva API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    openApiPaths = Object.keys(document.paths);

    await app.init();
  });

  beforeEach(() => {
    fakePrisma.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers all people endpoints in OpenAPI document', () => {
    expect(openApiPaths).toEqual(
      expect.arrayContaining([
        '/api/v1/people',
        '/api/v1/people/me',
        '/api/v1/people/linkable-users',
        '/api/v1/people/{id}',
      ]),
    );
  });

  it('blocks MEMBER with 403 on directory endpoints while allowing /people/me', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/people')
      .set('Authorization', 'Bearer token-self-member')
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-self-member')
      .send({ fullName: 'Tentativa' })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/people/linkable-users')
      .set('Authorization', 'Bearer token-self-member')
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/people/${CHURCH_B_PERSON_ID}`)
      .set('Authorization', 'Bearer token-self-member')
      .expect(403);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/people/me')
      .set('Authorization', 'Bearer token-self-member')
      .expect(200);

    expect(meRes.body).toEqual({ person: null });
  });

  it('auto-links pre-registered person by normalized email on GET /people/me and hides notes', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({
        fullName: 'João Pedro Louvor',
        displayName: 'JP',
        gender: PersonGender.MALE,
        email: '  JOAO.LOUVOR@GMAIL.COM ',
        notes: 'Anotação interna sigilosa',
      })
      .expect(201);

    expect(createRes.body.userId).toBeNull();
    expect(createRes.body.notes).toBe('Anotação interna sigilosa');

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/people/me')
      .set('Authorization', 'Bearer token-prelinked-member')
      .expect(200);

    expect(meRes.body.person).toMatchObject({
      id: createRes.body.id,
      fullName: 'João Pedro Louvor',
      displayName: 'JP',
      email: 'joao.louvor@gmail.com',
    });
    expect(meRes.body.person.notes).toBeUndefined();

    const patchMeRes = await request(app.getHttpServer())
      .patch('/api/v1/people/me')
      .set('Authorization', 'Bearer token-prelinked-member')
      .send({
        displayName: 'Jota',
        phone: '11912345678',
      })
      .expect(200);

    expect(patchMeRes.body.displayName).toBe('Jota');
    expect(patchMeRes.body.phone).toBe('11912345678');
    expect(patchMeRes.body.notes).toBeUndefined();
  });

  it('allows self-onboarding via POST /people/me, prevents duplicate with 409, and lists in directory', async () => {
    const createdMe = await request(app.getHttpServer())
      .post('/api/v1/people/me')
      .set('Authorization', 'Bearer token-self-member')
      .send({
        fullName: 'Maria Clara Souza',
        displayName: 'Clarinha',
        phone: '11977776666',
        gender: PersonGender.FEMALE,
      })
      .expect(201);

    expect(createdMe.body).toMatchObject({
      fullName: 'Maria Clara Souza',
      displayName: 'Clarinha',
      email: 'maria.self@gmail.com',
      gender: PersonGender.FEMALE,
      isActive: true,
    });
    expect(createdMe.body.notes).toBeUndefined();

    const duplicateRes = await request(app.getHttpServer())
      .post('/api/v1/people/me')
      .set('Authorization', 'Bearer token-self-member')
      .send({ fullName: 'Maria Clara Souza' })
      .expect(409);

    expect(duplicateRes.body.error.code).toBe(ErrorCode.CONFLICT);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/people?search=Clarinha&hasUser=true')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);

    expect(listRes.body.pagination.totalItems).toBe(1);
    expect(listRes.body.data[0].id).toBe(createdMe.body.id);
  });

  it('supports manual linking/unlinking, linkable-users, soft deactivation, and validation errors', async () => {
    const linkableBefore = await request(app.getHttpServer())
      .get('/api/v1/people/linkable-users?search=Disponível')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);

    expect(linkableBefore.body.data).toHaveLength(1);
    expect(linkableBefore.body.data[0].id).toBe(FREE_USER_A_ID);

    const personA = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({ fullName: 'Voluntário Sem Conta' })
      .expect(201);

    const linkedRes = await request(app.getHttpServer())
      .patch(`/api/v1/people/${personA.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ userId: FREE_USER_A_ID })
      .expect(200);

    expect(linkedRes.body.userId).toBe(FREE_USER_A_ID);

    const linkableAfter = await request(app.getHttpServer())
      .get('/api/v1/people/linkable-users?search=Disponível')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(linkableAfter.body.data).toHaveLength(0);

    const linkableIncluded = await request(app.getHttpServer())
      .get(`/api/v1/people/linkable-users?includeUserId=${FREE_USER_A_ID}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(linkableIncluded.body.data.some((u: { id: string }) => u.id === FREE_USER_A_ID)).toBe(
      true,
    );

    const personB = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({ fullName: 'Outro Voluntário' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/people/${personB.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ userId: FREE_USER_A_ID })
      .expect(409);

    await request(app.getHttpServer())
      .patch(`/api/v1/people/${personA.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ isActive: false })
      .expect(200);

    const inactiveFilterRes = await request(app.getHttpServer())
      .get('/api/v1/people?isActive=false')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(inactiveFilterRes.body.data.map((p: { id: string }) => p.id)).toEqual([personA.body.id]);

    await request(app.getHttpServer())
      .patch('/api/v1/people/me')
      .set('Authorization', 'Bearer token-free-a')
      .send({ displayName: 'Bloqueado' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/people/${personA.body.id}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ userId: null, isActive: true })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/people/not-a-uuid')
      .set('Authorization', 'Bearer token-leader')
      .expect(422);

    await request(app.getHttpServer())
      .get('/api/v1/people?isActive=invalid')
      .set('Authorization', 'Bearer token-leader')
      .expect(422);
  });

  it('enforces strict multi-church isolation for people and linkable users', async () => {
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(listRes.body.data).toEqual([]);

    const linkableRes = await request(app.getHttpServer())
      .get('/api/v1/people/linkable-users')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(linkableRes.body.data.some((u: { id: string }) => u.id === CHURCH_B_USER_ID)).toBe(
      false,
    );

    await request(app.getHttpServer())
      .get(`/api/v1/people/${CHURCH_B_PERSON_ID}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/people/${CHURCH_B_PERSON_ID}`)
      .set('Authorization', 'Bearer token-leader')
      .send({ fullName: 'Invasão' })
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-leader')
      .send({ fullName: 'Tentativa Cross-Church', userId: CHURCH_B_USER_ID })
      .expect(404);
  });
});
