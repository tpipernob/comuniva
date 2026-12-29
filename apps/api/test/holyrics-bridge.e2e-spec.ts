import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ErrorCode,
  HolyricsBridgeAlertKind,
  HolyricsBridgeConnectionState,
  HolyricsTargetStatus,
  HolyricsTestAlertStatus,
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  PersonGender,
  normalizeEmail,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  HolyricsTargetStatus as PrismaHolyricsTargetStatus,
  HolyricsTestAlertStatus as PrismaHolyricsTestAlertStatus,
  KidsAlertDisplayMode as PrismaKidsAlertDisplayMode,
  KidsAlertReason as PrismaKidsAlertReason,
  KidsAlertStatus as PrismaKidsAlertStatus,
  KidsCheckinStatus as PrismaKidsCheckinStatus,
  KidsSessionStatus as PrismaKidsSessionStatus,
  KidsTeamRole as PrismaKidsTeamRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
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

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

interface Rec {
  id: string;
  [k: string]: unknown;
}

class InMemoryBridgePrisma {
  churches = new Map<string, Rec>();
  users = new Map<string, Rec>();
  memberships = new Map<string, Rec>();
  people = new Map<string, Rec>();
  kidsSettings = new Map<string, Rec>();
  kidsTeam = new Map<string, Rec>();
  kidsRooms = new Map<string, Rec>();
  kidsSessions = new Map<string, Rec>();
  kidsCheckins = new Map<string, Rec>();
  kidsAlerts = new Map<string, Rec>();
  holyricsBridges = new Map<string, Rec>();
  holyricsTestAlerts = new Map<string, Rec>();

  seed(): void {
    for (const m of [
      this.churches,
      this.users,
      this.memberships,
      this.people,
      this.kidsSettings,
      this.kidsTeam,
      this.kidsRooms,
      this.kidsSessions,
      this.kidsCheckins,
      this.kidsAlerts,
      this.holyricsBridges,
      this.holyricsTestAlerts,
    ]) {
      m.clear();
    }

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

    this.seedUser('admin-a', 'admin-a@igreja.com', 'Admin A', CHURCH_A_ID, PrismaChurchRole.ADMIN);
    this.seedUser(
      'leader-a',
      'leader-a@igreja.com',
      'Leader A',
      CHURCH_A_ID,
      PrismaChurchRole.MEMBER,
    );
    this.seedUser(
      'member-a',
      'member-a@igreja.com',
      'Member A',
      CHURCH_A_ID,
      PrismaChurchRole.MEMBER,
    );
    this.seedUser('admin-b', 'admin-b@igreja.com', 'Admin B', CHURCH_B_ID, PrismaChurchRole.ADMIN);

    const leaderPerson = Array.from(this.people.values()).find(
      (p) => p['email'] === 'leader-a@igreja.com',
    )!;
    this.kidsTeam.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      personId: leaderPerson.id,
      role: PrismaKidsTeamRole.LEADER,
      isActive: true,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  private seedUser(
    key: string,
    email: string,
    name: string,
    churchId: string,
    role: PrismaChurchRole,
  ): void {
    const userId = randomUUID();
    const personId = randomUUID();
    this.users.set(userId, {
      id: userId,
      authUserId: `sub-${key}`,
      email: normalizeEmail(email),
      name,
      avatarUrl: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.memberships.set(randomUUID(), {
      id: randomUUID(),
      churchId,
      userId,
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.people.set(personId, {
      id: personId,
      churchId,
      userId,
      fullName: name,
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: new Date('1990-01-01T00:00:00.000Z'),
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: normalizeEmail(email),
      phone: null,
      notes: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  seedPendingKidsAlert(churchId: string, pickupCode = '#01', roomName = 'Maternal'): string {
    const roomId = randomUUID();
    const sessionId = randomUUID();
    const childId = randomUUID();
    const checkinId = randomUUID();
    const alertId = randomUUID();
    const now = new Date();

    this.kidsRooms.set(roomId, {
      id: roomId,
      churchId,
      name: roomName,
      slug: roomName.toLowerCase(),
      minAgeYears: 1,
      maxAgeYears: 3,
      displayOrder: 0,
      capacity: 15,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.kidsSessions.set(sessionId, {
      id: sessionId,
      churchId,
      title: 'Culto Domingo',
      sessionDate: new Date('2026-12-20T00:00:00.000Z'),
      startTime: '19:00',
      status: PrismaKidsSessionStatus.OPEN,
      nextPickupNumber: 2,
      notes: null,
      closedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set(childId, {
      id: childId,
      churchId,
      userId: null,
      fullName: 'Lucas Silva',
      displayName: null,
      gender: PersonGender.MALE,
      birthDate: new Date('2024-01-01T00:00:00.000Z'),
      affiliation: PersonAffiliation.CHURCH,
      email: null,
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.kidsCheckins.set(checkinId, {
      id: checkinId,
      churchId,
      sessionId,
      childPersonId: childId,
      roomId,
      pickupNumber: 1,
      pickupCode,
      status: PrismaKidsCheckinStatus.CHECKED_IN,
      checkedInAt: now,
      createdAt: now,
      updatedAt: now,
    });
    this.kidsAlerts.set(alertId, {
      id: alertId,
      churchId,
      sessionId,
      checkinId,
      roomId,
      pickupCode,
      reason: PrismaKidsAlertReason.CRYING,
      internalNote: 'Nota privada',
      displayMessage: `Ministério Infantil — Código ${pickupCode} • ${roomName}`,
      displayModeSnapshot: PrismaKidsAlertDisplayMode.CODE_ONLY,
      durationSeconds: 20,
      status: PrismaKidsAlertStatus.PENDING,
      triggeredAt: now,
      displayedAt: null,
      displayedBySource: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    return alertId;
  }

  asPrisma(): PrismaService {
    const matchWhere = (row: Rec, where: Record<string, unknown> = {}): boolean => {
      for (const [k, v] of Object.entries(where)) {
        if (v === undefined) continue;
        if (k === 'lte' || k === 'gt') continue;
        if (v && typeof v === 'object' && !(v instanceof Date)) {
          const cond = v as Record<string, unknown>;
          if ('lte' in cond && (row[k] as Date) > (cond['lte'] as Date)) return false;
          if ('gt' in cond && (row[k] as Date) <= (cond['gt'] as Date)) return false;
          continue;
        }
        if (row[k] !== v) return false;
      }
      return true;
    };

    return {
      $connect: async () => undefined,
      $disconnect: async () => undefined,
      church: {
        findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
          for (const c of this.churches.values()) {
            if (where.id && c.id === where.id) return c;
            if (where.slug && c['slug'] === where.slug) return c;
          }
          return null;
        },
      },
      user: {
        findUnique: async ({ where }: { where: Record<string, string> }) => {
          for (const u of this.users.values()) {
            if (where['authUserId'] && u['authUserId'] === where['authUserId']) {
              const memberships = Array.from(this.memberships.values())
                .filter((m) => m['userId'] === u.id)
                .map((m) => ({ ...m, church: this.churches.get(m['churchId'] as string) }));
              return { ...u, memberships };
            }
            if (where['email'] && u['email'] === where['email']) {
              const memberships = Array.from(this.memberships.values())
                .filter((m) => m['userId'] === u.id)
                .map((m) => ({ ...m, church: this.churches.get(m['churchId'] as string) }));
              return { ...u, memberships };
            }
          }
          return null;
        },
      },
      churchMembership: {
        upsert: async ({
          where,
          create,
        }: {
          where: { churchId_userId: { churchId: string; userId: string } };
          create: Record<string, unknown>;
        }) => {
          const { churchId, userId } = where.churchId_userId;
          for (const m of this.memberships.values()) {
            if (m['churchId'] === churchId && m['userId'] === userId) {
              return { ...m, church: this.churches.get(churchId) };
            }
          }
          const created: Rec = {
            id: randomUUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            ...create,
          };
          this.memberships.set(created.id, created);
          return { ...created, church: this.churches.get(churchId) };
        },
        findUnique: async ({
          where,
        }: {
          where: { churchId_userId: { churchId: string; userId: string } };
        }) => {
          const { churchId, userId } = where.churchId_userId;
          for (const m of this.memberships.values()) {
            if (m['churchId'] === churchId && m['userId'] === userId) {
              return { ...m, church: this.churches.get(churchId) };
            }
          }
          return null;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) => {
          for (const m of this.memberships.values()) {
            if (matchWhere(m, where)) {
              return { ...m, church: this.churches.get(m['churchId'] as string) };
            }
          }
          return null;
        },
      },
      person: {
        findUnique: async ({ where }: { where: Record<string, unknown> }) => {
          const byUser = where['churchId_userId'] as
            { churchId: string; userId: string } | undefined;
          if (byUser) {
            for (const p of this.people.values()) {
              if (p['churchId'] === byUser.churchId && p['userId'] === byUser.userId) return p;
            }
            return null;
          }
          const byEmail = where['churchId_email'] as
            { churchId: string; email: string } | undefined;
          if (byEmail) {
            for (const p of this.people.values()) {
              if (
                p['churchId'] === byEmail.churchId &&
                p['email'] !== null &&
                p['email'] === byEmail.email
              ) {
                return p;
              }
            }
            return null;
          }
          return null;
        },
      },
      personGuardian: {
        findMany: async () => [],
      },
      kidsServiceSchedule: {
        findMany: async () => [],
      },
      kidsCheckinSession: {
        findMany: async () => [],
      },
      kidsTeamMember: {
        findUnique: async ({
          where,
        }: {
          where: { churchId_personId: { churchId: string; personId: string } };
        }) => {
          const { churchId, personId } = where.churchId_personId;
          for (const tm of this.kidsTeam.values()) {
            if (tm['churchId'] === churchId && tm['personId'] === personId) return tm;
          }
          return null;
        },
      },
      kidsParentAlert: {
        findMany: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(this.kidsAlerts.values())
            .filter((a) => matchWhere(a, where))
            .map((a) => ({
              ...a,
              room: {
                name: (this.kidsRooms.get(a['roomId'] as string)?.['name'] as string) ?? 'Sala',
              },
            })),
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(this.kidsAlerts.values()).find((a) => matchWhere(a, where)) ?? null,
        updateMany: async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const [id, a] of this.kidsAlerts.entries()) {
            if (matchWhere(a, where)) {
              this.kidsAlerts.set(id, { ...a, ...data, updatedAt: new Date() });
              count += 1;
            }
          }
          return { count };
        },
      },
      holyricsBridge: {
        findMany: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(this.holyricsBridges.values()).filter((b) => matchWhere(b, where)),
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(this.holyricsBridges.values()).find((b) => matchWhere(b, where)) ?? null,
        findUnique: async ({ where }: { where: { tokenHash?: string; id?: string } }) => {
          for (const b of this.holyricsBridges.values()) {
            if (where.tokenHash && b['tokenHash'] === where.tokenHash) return b;
            if (where.id && b.id === where.id) return b;
          }
          return null;
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: Rec = {
            id: randomUUID(),
            lastSeenAt: null,
            lastHolyricsStatus: PrismaHolyricsTargetStatus.UNKNOWN,
            lastErrorMessage: null,
            agentVersion: null,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          this.holyricsBridges.set(row.id, row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const existing = this.holyricsBridges.get(where.id);
          if (!existing) throw new Error('Bridge not found');
          const next: Rec = { ...existing, ...data, updatedAt: new Date() };
          this.holyricsBridges.set(where.id, next);
          return next;
        },
      },
      holyricsBridgeTestAlert: {
        findMany: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(this.holyricsTestAlerts.values()).filter((a) => matchWhere(a, where)),
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          Array.from(this.holyricsTestAlerts.values()).find((a) => matchWhere(a, where)) ?? null,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: Rec = {
            id: randomUUID(),
            status: PrismaHolyricsTestAlertStatus.PENDING,
            displayedAt: null,
            createdAt: now,
            ...data,
          };
          this.holyricsTestAlerts.set(row.id, row);
          return row;
        },
        updateMany: async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (const [id, a] of this.holyricsTestAlerts.entries()) {
            if (matchWhere(a, where)) {
              this.holyricsTestAlerts.set(id, { ...a, ...data });
              count += 1;
            }
          }
          return { count };
        },
      },
    } as unknown as PrismaService;
  }
}

class FakeTokenVerifier implements AuthTokenVerifier {
  async verify(rawToken: string): Promise<VerifiedAuthToken> {
    const map: Record<string, VerifiedAuthToken> = {
      'tok-admin-a': {
        subject: 'sub-admin-a',
        email: 'admin-a@igreja.com',
        emailVerified: true,
        name: 'Admin A',
      },
      'tok-leader-a': {
        subject: 'sub-leader-a',
        email: 'leader-a@igreja.com',
        emailVerified: true,
        name: 'Leader A',
      },
      'tok-member-a': {
        subject: 'sub-member-a',
        email: 'member-a@igreja.com',
        emailVerified: true,
        name: 'Member A',
      },
      'tok-admin-b': {
        subject: 'sub-admin-b',
        email: 'admin-b@igreja.com',
        emailVerified: true,
        name: 'Admin B',
      },
    };
    const found = map[rawToken];
    if (!found) {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Invalid token', HttpStatus.UNAUTHORIZED);
    }
    return found;
  }
}

describe('HolyricsBridge E2E', () => {
  let app: INestApplication;
  const db = new InMemoryBridgePrisma();
  let activeChurchSlug = 'igreja-local';

  beforeAll(async () => {
    const getCfg = (key: string): string | undefined => {
      const cfg: Record<string, string> = {
        NODE_ENV: 'test',
        DEFAULT_CHURCH_SLUG: activeChurchSlug,
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_JWKS_URL: 'https://example.supabase.co/auth/v1/.well-known/jwks.json',
      };
      return cfg[key];
    };

    const modRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(db.asPrisma())
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useValue(new FakeTokenVerifier())
      .overrideProvider(ConfigService)
      .useValue({
        get: getCfg,
        getOrThrow: (key: string) => {
          const val = getCfg(key);
          if (val === undefined) throw new Error(`Missing config ${key}`);
          return val;
        },
      })
      .compile();

    app = modRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    activeChurchSlug = 'igreja-local';
    db.seed();
  });

  afterAll(async () => {
    await app.close();
  });

  it('pairs bridge, polls/acks real kids alert & test alert, rotates token, revokes, and isolates churches', async () => {
    // Member/Leader forbidden from admin CRUD
    await request(app.getHttpServer())
      .get('/api/v1/holyrics-bridge')
      .set('Authorization', 'Bearer tok-leader-a')
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/holyrics-bridge/status')
      .set('Authorization', 'Bearer tok-member-a')
      .expect(403);

    // Admin A creates bridge — plainToken returned once, only SHA-256 stored
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/holyrics-bridge')
      .set('Authorization', 'Bearer tok-admin-a')
      .send({ name: 'PC Auditório Principal' })
      .expect(201);

    const bridgeId = createRes.body.bridge.id as string;
    const token1 = createRes.body.plainToken as string;
    expect(token1.startsWith('cmv_brg_')).toBe(true);
    expect(createRes.body.bridge.tokenHash).toBeUndefined();
    expect(createRes.body.bridge.plainToken).toBeUndefined();

    const stored = db.holyricsBridges.get(bridgeId)!;
    expect(stored['tokenHash']).toBe(createHash('sha256').update(token1).digest('hex'));

    // Listing does NOT expose tokenHash or plainToken
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/holyrics-bridge')
      .set('Authorization', 'Bearer tok-admin-a')
      .expect(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].tokenHash).toBeUndefined();
    expect(listRes.body.data[0].plainToken).toBeUndefined();

    // Seed real kids alert in church A and another in church B
    const alertA = db.seedPendingKidsAlert(CHURCH_A_ID, '#01', 'Maternal');
    const alertB = db.seedPendingKidsAlert(CHURCH_B_ID, '#09', 'Berçário');

    // Leader A enqueues test alert
    const testAlertRes = await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/${bridgeId}/test-alert`)
      .set('Authorization', 'Bearer tok-leader-a')
      .send({ durationSeconds: 12 })
      .expect(201);
    const testAlertId = testAlertRes.body.id as string;

    // Bridge A polls and receives ONLY Church A real alert + its test alert
    const pollRes = await request(app.getHttpServer())
      .post('/api/v1/holyrics-bridge/agent/poll')
      .set('X-Bridge-Token', token1)
      .send({ holyricsStatus: HolyricsTargetStatus.CONNECTED, agentVersion: '0.1.0' })
      .expect(200);

    expect(pollRes.body.alerts).toHaveLength(2);
    expect(pollRes.body.alerts.map((a: { id: string }) => a.id)).toEqual(
      expect.arrayContaining([alertA, testAlertId]),
    );
    expect(pollRes.body.alerts.map((a: { id: string }) => a.id)).not.toContain(alertB);

    // Status reflects ONLINE for church A staff
    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/holyrics-bridge/status')
      .set('Authorization', 'Bearer tok-leader-a')
      .expect(200);
    expect(statusRes.body.overallState).toBe(HolyricsBridgeConnectionState.ONLINE);
    expect(statusRes.body.onlineCount).toBe(1);

    // Bridge A cannot ack Church B alert (404)
    await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/agent/alerts/${alertB}/ack`)
      .set('X-Bridge-Token', token1)
      .send({ kind: HolyricsBridgeAlertKind.KIDS_ALERT })
      .expect(404);

    // Ack real alert marks DISPLAYED + HOLYRICS_BRIDGE and is idempotent on retry
    await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/agent/alerts/${alertA}/ack`)
      .set('X-Bridge-Token', token1)
      .send({ kind: HolyricsBridgeAlertKind.KIDS_ALERT })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/agent/alerts/${alertA}/ack`)
      .set('X-Bridge-Token', token1)
      .send({ kind: HolyricsBridgeAlertKind.KIDS_ALERT })
      .expect(200);

    const updatedKidsAlert = db.kidsAlerts.get(alertA)!;
    expect(updatedKidsAlert['status']).toBe(KidsAlertStatus.DISPLAYED);
    expect(updatedKidsAlert['displayedBySource']).toBe('HOLYRICS_BRIDGE');

    // Ack test alert
    await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/agent/alerts/${testAlertId}/ack`)
      .set('X-Bridge-Token', token1)
      .send({ kind: HolyricsBridgeAlertKind.TEST_ALERT })
      .expect(200);
    expect(db.holyricsTestAlerts.get(testAlertId)!['status']).toBe(
      HolyricsTestAlertStatus.DISPLAYED,
    );

    // Admin B cannot rotate or see Church A bridge
    activeChurchSlug = 'igreja-vizinha';
    await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/${bridgeId}/rotate-token`)
      .set('Authorization', 'Bearer tok-admin-b')
      .expect(404);
    activeChurchSlug = 'igreja-local';

    // Admin A rotates token — old token returns 401 immediately
    const rotateRes = await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/${bridgeId}/rotate-token`)
      .set('Authorization', 'Bearer tok-admin-a')
      .expect(200);
    const token2 = rotateRes.body.plainToken as string;
    expect(token2).not.toBe(token1);

    await request(app.getHttpServer())
      .post('/api/v1/holyrics-bridge/agent/poll')
      .set('X-Bridge-Token', token1)
      .send({ holyricsStatus: HolyricsTargetStatus.CONNECTED })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/holyrics-bridge/agent/poll')
      .set('X-Bridge-Token', token2)
      .send({ holyricsStatus: HolyricsTargetStatus.CONNECTED })
      .expect(200);

    // Revoking bridge rejects even valid token2 with 401 and blocks test-alert with 409
    await request(app.getHttpServer())
      .patch(`/api/v1/holyrics-bridge/${bridgeId}`)
      .set('Authorization', 'Bearer tok-admin-a')
      .send({ isActive: false })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/holyrics-bridge/agent/poll')
      .set('X-Bridge-Token', token2)
      .send({ holyricsStatus: HolyricsTargetStatus.CONNECTED })
      .expect(401);

    await request(app.getHttpServer())
      .post(`/api/v1/holyrics-bridge/${bridgeId}/test-alert`)
      .set('Authorization', 'Bearer tok-admin-a')
      .send({})
      .expect(409);
  });
});

// Keep enum imports referenced strictly if needed by TS
void KidsAlertDisplayMode;
void KidsAlertReason;
void KidsCheckinStatus;
void KidsSessionStatus;
void KidsTeamRole;
