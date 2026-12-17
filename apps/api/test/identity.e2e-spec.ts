import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { ErrorCode, normalizeEmail } from '@comuniva/shared';
import { ChurchRole as PrismaChurchRole, Prisma } from '@prisma/client';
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

class InMemoryPrismaService {
  isHealthy = true;
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();

  reset(): void {
    this.isHealthy = true;
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();

    const church: StoredChurch = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    };
    this.churches.set(church.id, church);

    const preRegisteredLeader: StoredUser = {
      id: '550e8400-e29b-41d4-a716-446655440010',
      authUserId: null,
      email: 'leader@igreja.com',
      name: 'Líder Pré-Cadastrado',
      avatarUrl: null,
      isActive: true,
    };
    this.users.set(preRegisteredLeader.id, preRegisteredLeader);
    this.memberships.set(`${church.id}:${preRegisteredLeader.id}`, {
      id: randomUUID(),
      churchId: church.id,
      userId: preRegisteredLeader.id,
      role: PrismaChurchRole.LEADER,
    });

    const inactiveUser: StoredUser = {
      id: '550e8400-e29b-41d4-a716-446655440011',
      authUserId: 'sub-inactive',
      email: 'inactive@igreja.com',
      name: 'Usuário Inativo',
      avatarUrl: null,
      isActive: false,
    };
    this.users.set(inactiveUser.id, inactiveUser);
    this.memberships.set(`${church.id}:${inactiveUser.id}`, {
      id: randomUUID(),
      churchId: church.id,
      userId: inactiveUser.id,
      role: PrismaChurchRole.MEMBER,
    });
  }

  async checkHealth(): Promise<boolean> {
    return this.isHealthy;
  }

  readonly church = {
    findUnique: async (args: { where: { id?: string; slug?: string } }) => {
      if (args.where.id) {
        return this.churches.get(args.where.id) ?? null;
      }
      if (args.where.slug) {
        return (
          Array.from(this.churches.values()).find((church) => church.slug === args.where.slug) ??
          null
        );
      }
      return null;
    },
    update: async (args: {
      where: { id: string };
      data: { name?: string; timezone?: string };
    }) => {
      const existing = this.churches.get(args.where.id);
      if (!existing) {
        throw new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '6.19.3',
        });
      }
      const updated: StoredChurch = {
        ...existing,
        ...(args.data.name !== undefined ? { name: args.data.name } : {}),
        ...(args.data.timezone !== undefined ? { timezone: args.data.timezone } : {}),
      };
      this.churches.set(updated.id, updated);
      return updated;
    },
  };

  readonly user = {
    findUnique: async (args: { where: { id?: string; authUserId?: string; email?: string } }) => {
      if (args.where.id) {
        return this.users.get(args.where.id) ?? null;
      }
      if (args.where.authUserId) {
        return (
          Array.from(this.users.values()).find(
            (user) => user.authUserId === args.where.authUserId,
          ) ?? null
        );
      }
      if (args.where.email) {
        return (
          Array.from(this.users.values()).find((user) => user.email === args.where.email) ?? null
        );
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
      const duplicate = Array.from(this.users.values()).find(
        (user) =>
          user.email === args.data.email ||
          (args.data.authUserId && user.authUserId === args.data.authUserId),
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        });
      }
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
      const existing = this.users.get(args.where.id);
      if (!existing) {
        throw new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '6.19.3',
        });
      }
      const updated: StoredUser = {
        ...existing,
        ...(args.data.authUserId !== undefined ? { authUserId: args.data.authUserId } : {}),
        ...(args.data.avatarUrl !== undefined ? { avatarUrl: args.data.avatarUrl } : {}),
      };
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
    upsert: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      update: Record<string, never>;
      create: { churchId: string; userId: string; role: PrismaChurchRole };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (existing) {
        return existing;
      }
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
}

describe('Identity Module (E2E)', () => {
  let app: INestApplication;
  let fakePrisma: InMemoryPrismaService;
  let openApiPaths: string[];

  const tokens = new Map<string, VerifiedAuthToken>([
    [
      'token-new-member',
      {
        subject: 'sub-new-member',
        email: normalizeEmail('novo.membro@gmail.com'),
        emailVerified: true,
        name: 'Novo Membro',
      },
    ],
    [
      'token-concurrent',
      {
        subject: 'sub-concurrent',
        email: normalizeEmail('concorrente@gmail.com'),
        emailVerified: true,
        name: 'Concorrente',
      },
    ],
    [
      'token-leader',
      {
        subject: 'sub-leader',
        email: normalizeEmail('leader@igreja.com'),
        emailVerified: true,
        name: 'Líder Pré-Cadastrado',
      },
    ],
    [
      'token-inactive',
      {
        subject: 'sub-inactive',
        email: normalizeEmail('inactive@igreja.com'),
        emailVerified: true,
        name: 'Usuário Inativo',
      },
    ],
    [
      'token-unverified',
      {
        subject: 'sub-unverified',
        email: normalizeEmail('nao.verificado@gmail.com'),
        emailVerified: false,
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

    fakePrisma = new InMemoryPrismaService();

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

  it('exposes /api/v1/health, /api/v1/auth/me and /api/v1/churches/current in OpenAPI schema', () => {
    expect(openApiPaths).toContain('/api/v1/health');
    expect(openApiPaths).toContain('/api/v1/auth/me');
    expect(openApiPaths).toContain('/api/v1/churches/current');
  });

  it('GET /api/v1/health is public and returns 200 when DB is up and 503 when down', async () => {
    const upRes = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(upRes.body).toMatchObject({ status: 'ok', database: 'up' });

    fakePrisma.isHealthy = false;
    const downRes = await request(app.getHttpServer()).get('/api/v1/health').expect(503);
    expect(downRes.body).toMatchObject({ status: 'error', database: 'down' });
  });

  it('GET /api/v1/auth/me rejects missing/invalid token with 401 and unverified email with 403', async () => {
    const missingRes = await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    expect(missingRes.body).toEqual({
      error: {
        code: ErrorCode.UNAUTHORIZED,
        message: expect.any(String),
      },
    });

    const invalidRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer bad-token')
      .expect(401);
    expect(invalidRes.body.error.code).toBe(ErrorCode.UNAUTHORIZED);

    const unverifiedRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-unverified')
      .expect(403);
    expect(unverifiedRes.body.error.code).toBe(ErrorCode.EMAIL_NOT_VERIFIED);
  });

  it('GET /api/v1/auth/me auto-provisions new verified email as MEMBER and handles concurrent first logins', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-new-member')
      .expect(200);

    expect(res.body).toMatchObject({
      user: {
        email: 'novo.membro@gmail.com',
        name: 'Novo Membro',
      },
      church: {
        slug: 'igreja-local',
      },
      role: 'MEMBER',
    });

    const [firstConcurrent, secondConcurrent] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer token-concurrent'),
      request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer token-concurrent'),
    ]);

    expect(firstConcurrent.status).toBe(200);
    expect(secondConcurrent.status).toBe(200);
    expect(firstConcurrent.body.user.id).toBe(secondConcurrent.body.user.id);
    expect(firstConcurrent.body.role).toBe('MEMBER');
  });

  it('GET /api/v1/auth/me links pre-registered email preserving LEADER role and blocks inactive user', async () => {
    const leaderRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);

    expect(leaderRes.body.role).toBe('LEADER');
    expect(leaderRes.body.user.email).toBe('leader@igreja.com');

    const inactiveRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-inactive')
      .expect(403);
    expect(inactiveRes.body.error.code).toBe(ErrorCode.USER_INACTIVE);
  });

  it('GET & PATCH /api/v1/churches/current enforce RBAC, Zod validation, and persist updates', async () => {
    const getRes = await request(app.getHttpServer())
      .get('/api/v1/churches/current')
      .set('Authorization', 'Bearer token-new-member')
      .expect(200);

    expect(getRes.body).toMatchObject({
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    });

    const forbiddenPatch = await request(app.getHttpServer())
      .patch('/api/v1/churches/current')
      .set('Authorization', 'Bearer token-new-member')
      .send({ name: 'Tentativa Membro' })
      .expect(403);
    expect(forbiddenPatch.body.error.code).toBe(ErrorCode.FORBIDDEN);

    const invalidEmptyPatch = await request(app.getHttpServer())
      .patch('/api/v1/churches/current')
      .set('Authorization', 'Bearer token-leader')
      .send({})
      .expect(422);
    expect(invalidEmptyPatch.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(invalidEmptyPatch.body.error.details).toBeDefined();

    const invalidTzPatch = await request(app.getHttpServer())
      .patch('/api/v1/churches/current')
      .set('Authorization', 'Bearer token-leader')
      .send({ timezone: 'Invalid/Zone_XYZ' })
      .expect(422);
    expect(invalidTzPatch.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

    const validPatch = await request(app.getHttpServer())
      .patch('/api/v1/churches/current')
      .set('Authorization', 'Bearer token-leader')
      .send({ name: 'Igreja Missionária de Paranavaí', timezone: 'America/Sao_Paulo' })
      .expect(200);
    expect(validPatch.body.name).toBe('Igreja Missionária de Paranavaí');

    const afterGet = await request(app.getHttpServer())
      .get('/api/v1/churches/current')
      .set('Authorization', 'Bearer token-new-member')
      .expect(200);
    expect(afterGet.body.name).toBe('Igreja Missionária de Paranavaí');
  });
});
