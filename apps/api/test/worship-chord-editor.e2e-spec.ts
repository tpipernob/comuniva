import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ErrorCode } from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  WorshipScheduleStatus as PrismaWorshipScheduleStatus,
  WorshipTeamRole as PrismaWorshipTeamRole,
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

interface StoredRecord {
  id: string;
  [key: string]: unknown;
}

class InMemoryChordEditorPrisma {
  churches: StoredRecord[] = [];
  users: StoredRecord[] = [];
  memberships: StoredRecord[] = [];
  people: StoredRecord[] = [];
  worshipFunctions: StoredRecord[] = [];
  worshipTeamMembers: StoredRecord[] = [];
  worshipSchedules: StoredRecord[] = [];
  worshipScheduleServices: StoredRecord[] = [];
  worshipServiceAssignments: StoredRecord[] = [];
  worshipSongs: StoredRecord[] = [];
  worshipServiceRepertoireItems: StoredRecord[] = [];
  worshipSongCharts: StoredRecord[] = [];
  worshipSongChartRevisions: StoredRecord[] = [];
  worshipSongChartCustomizations: StoredRecord[] = [];
  worshipSongTablatures: StoredRecord[] = [];

  private hydrateChart(chart: StoredRecord | undefined) {
    if (!chart) return null;
    const updatedByUser = this.users.find((u) => u.id === chart.updatedByUserId) ?? null;
    return {
      ...chart,
      updatedByUser: updatedByUser ? { id: updatedByUser.id, name: updatedByUser.name } : null,
    };
  }

  private hydrateSong(song: StoredRecord) {
    const chart = this.worshipSongCharts.find((c) => c.songId === song.id);
    return {
      ...song,
      chordChart: this.hydrateChart(chart),
    };
  }

  church = {
    findUnique: async ({ where }: { where: { id?: string; slug?: string } }) =>
      this.churches.find(
        (c) => (where.id && c.id === where.id) || (where.slug && c.slug === where.slug),
      ) ?? null,
  };

  user = {
    findUnique: async ({
      where,
    }: {
      where: { authUserId?: string; email?: string; id?: string };
    }) => {
      const found =
        this.users.find(
          (u) =>
            (where.id && u.id === where.id) ||
            (where.authUserId && u.authUserId === where.authUserId) ||
            (where.email && u.email === where.email),
        ) ?? null;
      if (!found) return null;
      const memberships = this.memberships
        .filter((m) => m.userId === found.id)
        .map((m) => ({
          ...m,
          church: this.churches.find((c) => c.id === m.churchId) ?? null,
        }));
      return { ...found, memberships };
    },
  };

  person = {
    findFirst: async ({
      where,
    }: {
      where: { churchId?: string; userId?: string; email?: string };
    }) =>
      this.people.find(
        (p) =>
          (!where.churchId || p.churchId === where.churchId) &&
          (!where.userId || p.userId === where.userId) &&
          (!where.email || p.email === where.email),
      ) ?? null,
    findUnique: async ({
      where,
    }: {
      where: {
        id?: string;
        churchId_userId?: { churchId: string; userId: string };
        churchId_email?: { churchId: string; email: string };
      };
    }) =>
      this.people.find(
        (p) =>
          (where.id && p.id === where.id) ||
          (where.churchId_userId &&
            p.churchId === where.churchId_userId.churchId &&
            p.userId === where.churchId_userId.userId) ||
          (where.churchId_email &&
            p.churchId === where.churchId_email.churchId &&
            p.email === where.churchId_email.email),
      ) ?? null,
  };

  worshipTeamMember = {
    findFirst: async ({ where }: { where: { churchId?: string; personId?: string } }) =>
      this.worshipTeamMembers.find(
        (m) =>
          (!where.churchId || m.churchId === where.churchId) &&
          (!where.personId || m.personId === where.personId),
      ) ?? null,
    findUnique: async ({
      where,
    }: {
      where: {
        id?: string;
        churchId_personId?: { churchId: string; personId: string };
      };
    }) =>
      this.worshipTeamMembers.find(
        (m) =>
          (where.id && m.id === where.id) ||
          (where.churchId_personId &&
            m.churchId === where.churchId_personId.churchId &&
            m.personId === where.churchId_personId.personId),
      ) ?? null,
  };

  worshipScheduleService = {
    findFirst: async ({ where }: { where: { id?: string; churchId?: string } }) => {
      const service =
        this.worshipScheduleServices.find(
          (s) =>
            (!where.id || s.id === where.id) && (!where.churchId || s.churchId === where.churchId),
        ) ?? null;
      if (!service) return null;
      const schedule = this.worshipSchedules.find((sc) => sc.id === service.scheduleId) ?? null;
      const assignments = this.worshipServiceAssignments
        .filter((a) => a.serviceId === service.id)
        .map((a) => {
          const fn = this.worshipFunctions.find((f) => f.id === a.functionId);
          const tm = this.worshipTeamMembers.find((m) => m.id === a.teamMemberId);
          const person = tm ? this.people.find((p) => p.id === tm.personId) : null;
          return {
            ...a,
            function: fn,
            teamMember: tm ? { ...tm, person } : null,
          };
        });
      return {
        ...service,
        schedule,
        assignments,
      };
    },
  };

  worshipSong = {
    findFirst: async ({
      where,
    }: {
      where: { id?: string; churchId?: string; isActive?: boolean };
    }) => {
      const found =
        this.worshipSongs.find(
          (s) =>
            (!where.id || s.id === where.id) &&
            (!where.churchId || s.churchId === where.churchId) &&
            (where.isActive === undefined || s.isActive === where.isActive),
        ) ?? null;
      return found ? this.hydrateSong(found) : null;
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const idx = this.worshipSongs.findIndex((s) => s.id === where.id);
      if (idx === -1) throw new Error('Song not found');
      this.worshipSongs[idx] = { ...this.worshipSongs[idx]!, ...data, updatedAt: new Date() };
      return this.worshipSongs[idx];
    },
  };

  worshipServiceRepertoireItem = {
    findMany: async ({ where }: { where: { churchId?: string; serviceId?: string } }) =>
      this.worshipServiceRepertoireItems
        .filter(
          (item) =>
            (!where.churchId || item.churchId === where.churchId) &&
            (!where.serviceId || item.serviceId === where.serviceId),
        )
        .sort((a, b) => Number(a.position) - Number(b.position))
        .map((item) => {
          const song = this.worshipSongs.find((s) => s.id === item.songId)!;
          return {
            ...item,
            song: this.hydrateSong(song),
          };
        }),
  };

  worshipSongChart = {
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: { songId: string };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const idx = this.worshipSongCharts.findIndex((c) => c.songId === where.songId);
      const now = new Date();
      if (idx === -1) {
        const record: StoredRecord = {
          id: randomUUID(),
          ...create,
          createdAt: now,
          updatedAt: now,
        };
        this.worshipSongCharts.push(record);
        return this.hydrateChart(record);
      }
      const next: StoredRecord = {
        ...this.worshipSongCharts[idx]!,
        ...update,
        updatedAt: now,
      };
      this.worshipSongCharts[idx] = next;
      return this.hydrateChart(next);
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const idx = this.worshipSongCharts.findIndex((c) => c.id === where.id);
      if (idx === -1) throw new Error('Chart not found');
      const next: StoredRecord = {
        ...this.worshipSongCharts[idx]!,
        ...data,
        updatedAt: new Date(),
      };
      this.worshipSongCharts[idx] = next;
      return this.hydrateChart(next);
    },
  };

  worshipSongChartRevision = {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const record: StoredRecord = {
        id: randomUUID(),
        ...data,
        createdAt: new Date(),
      };
      this.worshipSongChartRevisions.push(record);
      return record;
    },
    findFirst: async ({ where }: { where: { id?: string; chartId?: string; churchId?: string } }) =>
      this.worshipSongChartRevisions.find(
        (r) =>
          (!where.id || r.id === where.id) &&
          (!where.chartId || r.chartId === where.chartId) &&
          (!where.churchId || r.churchId === where.churchId),
      ) ?? null,
    findMany: async ({
      where,
      skip = 0,
      take,
    }: {
      where: { churchId?: string; chartId?: string };
      skip?: number;
      take?: number;
    }) => {
      let rows = this.worshipSongChartRevisions
        .filter(
          (r) =>
            (!where.churchId || r.churchId === where.churchId) &&
            (!where.chartId || r.chartId === where.chartId),
        )
        .sort((a, b) => Number(b.version) - Number(a.version));
      if (skip) rows = rows.slice(skip);
      if (take !== undefined) rows = rows.slice(0, take);
      return rows.map((r) => {
        const editedByUser = this.users.find((u) => u.id === r.editedByUserId) ?? null;
        return {
          ...r,
          editedByUser: editedByUser ? { id: editedByUser.id, name: editedByUser.name } : null,
        };
      });
    },
    deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
      const ids = new Set(where.id.in);
      const before = this.worshipSongChartRevisions.length;
      this.worshipSongChartRevisions = this.worshipSongChartRevisions.filter((r) => !ids.has(r.id));
      return { count: before - this.worshipSongChartRevisions.length };
    },
  };

  worshipSongChartCustomization = {
    findFirst: async ({
      where,
    }: {
      where: { churchId?: string; songId?: string; userId?: string };
    }) =>
      this.worshipSongChartCustomizations.find(
        (c) =>
          (!where.churchId || c.churchId === where.churchId) &&
          (!where.songId || c.songId === where.songId) &&
          (!where.userId || c.userId === where.userId),
      ) ?? null,
    findMany: async ({
      where,
    }: {
      where: { churchId?: string; userId?: string; songId?: { in: string[] } };
    }) => {
      const allowedSongs = where.songId?.in ? new Set(where.songId.in) : null;
      return this.worshipSongChartCustomizations.filter(
        (c) =>
          (!where.churchId || c.churchId === where.churchId) &&
          (!where.userId || c.userId === where.userId) &&
          (!allowedSongs || allowedSongs.has(String(c.songId))),
      );
    },
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: { churchId_songId_userId: { churchId: string; songId: string; userId: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const key = where.churchId_songId_userId;
      const existing = this.worshipSongChartCustomizations.find(
        (c) => c.churchId === key.churchId && c.songId === key.songId && c.userId === key.userId,
      );
      if (existing) {
        Object.assign(existing, update, { updatedAt: new Date() });
        return existing;
      }
      const created: StoredRecord = {
        id: randomUUID(),
        ...create,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.worshipSongChartCustomizations.push(created);
      return created;
    },
    deleteMany: async ({
      where,
    }: {
      where: { churchId?: string; songId?: string; userId?: string };
    }) => {
      const before = this.worshipSongChartCustomizations.length;
      this.worshipSongChartCustomizations = this.worshipSongChartCustomizations.filter(
        (c) =>
          !(
            (!where.churchId || c.churchId === where.churchId) &&
            (!where.songId || c.songId === where.songId) &&
            (!where.userId || c.userId === where.userId)
          ),
      );
      return { count: before - this.worshipSongChartCustomizations.length };
    },
  };

  private hydrateTablature(tab: StoredRecord) {
    const updatedByUser = this.users.find((u) => u.id === tab.updatedByUserId) ?? null;
    return {
      ...tab,
      updatedByUser: updatedByUser ? { id: updatedByUser.id, name: updatedByUser.name } : null,
    };
  }

  worshipSongTablature = {
    findFirst: async ({
      where,
    }: {
      where: { id?: string; churchId?: string; songId?: string };
    }) => {
      const found =
        this.worshipSongTablatures.find(
          (t) =>
            (!where.id || t.id === where.id) &&
            (!where.churchId || t.churchId === where.churchId) &&
            (!where.songId || t.songId === where.songId),
        ) ?? null;
      return found ? this.hydrateTablature(found) : null;
    },
    findMany: async ({
      where,
    }: {
      where: { churchId?: string; songId?: string | { in: string[] } };
    }) => {
      const allowedSongs =
        typeof where.songId === 'object' && where.songId !== null && 'in' in where.songId
          ? new Set(where.songId.in)
          : null;
      const singleSongId = typeof where.songId === 'string' ? where.songId : null;

      return this.worshipSongTablatures
        .filter(
          (t) =>
            (!where.churchId || t.churchId === where.churchId) &&
            (!singleSongId || t.songId === singleSongId) &&
            (!allowedSongs || allowedSongs.has(String(t.songId))),
        )
        .sort((a, b) => {
          const orderDiff = Number(a.displayOrder) - Number(b.displayOrder);
          if (orderDiff !== 0) return orderDiff;
          return (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime();
        })
        .map((t) => this.hydrateTablature(t));
    },
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const now = new Date();
      const record: StoredRecord = {
        id: randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      this.worshipSongTablatures.push(record);
      return this.hydrateTablature(record);
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const idx = this.worshipSongTablatures.findIndex((t) => t.id === where.id);
      if (idx === -1) throw new Error('Tablature not found');
      const next: StoredRecord = {
        ...this.worshipSongTablatures[idx]!,
        ...data,
        updatedAt: new Date(),
      };
      this.worshipSongTablatures[idx] = next;
      return this.hydrateTablature(next);
    },
    deleteMany: async ({
      where,
    }: {
      where: { id?: string; churchId?: string; songId?: string };
    }) => {
      const before = this.worshipSongTablatures.length;
      this.worshipSongTablatures = this.worshipSongTablatures.filter(
        (t) =>
          !(
            (!where.id || t.id === where.id) &&
            (!where.churchId || t.churchId === where.churchId) &&
            (!where.songId || t.songId === where.songId)
          ),
      );
      return { count: before - this.worshipSongTablatures.length };
    },
  };

  $transaction = async <T>(cb: (client: InMemoryChordEditorPrisma) => Promise<T>): Promise<T> =>
    cb(this);
}

describe('WorshipChordEditorModule (e2e)', () => {
  let app: INestApplication;
  let prisma: InMemoryChordEditorPrisma;

  const churchAId = randomUUID();
  const churchBId = randomUUID();
  const leaderUserId = randomUUID();
  const memberUserId = randomUUID();
  const outsiderUserId = randomUUID();
  const otherChurchUserId = randomUUID();
  const songAId = randomUUID();
  const songBId = randomUUID();
  const collectingServiceId = randomUUID();
  const publishedServiceId = randomUUID();

  const tokenMap = new Map<string, VerifiedAuthToken>();

  beforeAll(async () => {
    prisma = new InMemoryChordEditorPrisma();

    prisma.churches.push(
      { id: churchAId, name: 'Igreja A', slug: 'igreja-a', timezone: 'America/Sao_Paulo' },
      { id: churchBId, name: 'Igreja B', slug: 'igreja-b', timezone: 'America/Sao_Paulo' },
    );

    const makeUser = (
      id: string,
      authUserId: string,
      email: string,
      name: string,
      churchId: string,
      role: PrismaChurchRole,
    ) => {
      prisma.users.push({ id, authUserId, email, name, avatarUrl: null, isActive: true });
      prisma.memberships.push({ id: randomUUID(), churchId, userId: id, role });
      tokenMap.set(authUserId, { subject: authUserId, email, emailVerified: true, name });
    };

    makeUser(
      leaderUserId,
      'tok-leader',
      'leader@a.com',
      'Líder A',
      churchAId,
      PrismaChurchRole.ADMIN,
    );
    makeUser(
      memberUserId,
      'tok-member',
      'member@a.com',
      'Membro A',
      churchAId,
      PrismaChurchRole.MEMBER,
    );
    makeUser(
      outsiderUserId,
      'tok-outsider',
      'outsider@a.com',
      'Fora A',
      churchAId,
      PrismaChurchRole.MEMBER,
    );
    makeUser(
      otherChurchUserId,
      'tok-other',
      'leader@b.com',
      'Líder B',
      churchBId,
      PrismaChurchRole.ADMIN,
    );

    const memberPersonId = randomUUID();
    prisma.people.push({
      id: memberPersonId,
      churchId: churchAId,
      userId: memberUserId,
      fullName: 'Membro Louvor',
      displayName: 'Membro',
      isActive: true,
    });
    prisma.worshipTeamMembers.push({
      id: randomUUID(),
      churchId: churchAId,
      personId: memberPersonId,
      role: PrismaWorshipTeamRole.MEMBER,
      isActive: true,
    });

    prisma.worshipSongs.push(
      {
        id: songAId,
        churchId: churchAId,
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        defaultKey: null,
        frequentKeys: [],
        referenceUrl: null,
        isActive: true,
      },
      {
        id: songBId,
        churchId: churchBId,
        title: 'Canção Igreja B',
        artist: null,
        defaultKey: 'C',
        frequentKeys: [],
        referenceUrl: null,
        isActive: true,
      },
    );

    const collectingSchedId = randomUUID();
    const publishedSchedId = randomUUID();
    prisma.worshipSchedules.push(
      {
        id: collectingSchedId,
        churchId: churchAId,
        year: 2026,
        month: 12,
        status: PrismaWorshipScheduleStatus.COLLECTING,
      },
      {
        id: publishedSchedId,
        churchId: churchAId,
        year: 2027,
        month: 1,
        status: PrismaWorshipScheduleStatus.PUBLISHED,
      },
    );

    prisma.worshipScheduleServices.push(
      {
        id: collectingServiceId,
        churchId: churchAId,
        scheduleId: collectingSchedId,
        title: 'Culto Coletando',
        serviceDate: new Date('2026-12-27T00:00:00.000Z'),
        startTime: '19:00',
      },
      {
        id: publishedServiceId,
        churchId: churchAId,
        scheduleId: publishedSchedId,
        title: 'Culto Publicado',
        serviceDate: new Date('2027-01-03T00:00:00.000Z'),
        startTime: '19:00',
      },
    );

    prisma.worshipServiceRepertoireItems.push({
      id: randomUUID(),
      churchId: churchAId,
      serviceId: publishedServiceId,
      songId: songAId,
      position: 1,
      musicalKey: 'A',
      notes: 'Subir meio tom no final',
    });

    const verifier: AuthTokenVerifier = {
      verify: async (token: string) => {
        const match = tokenMap.get(token);
        if (!match) {
          throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido', HttpStatus.UNAUTHORIZED);
        }
        return match;
      },
    };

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
          if (key === 'DEFAULT_CHURCH_SLUG') return 'igreja-a';
          if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
          if (key === 'SUPABASE_JWKS_URL')
            return 'https://example.supabase.co/auth/v1/.well-known/jwks.json';
          return undefined;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('denies outsider access with 403', async () => {
    await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-outsider')
      .expect(403);
  });

  it('enforces multi-church isolation returning 404', async () => {
    await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songBId}`)
      .set('Authorization', 'Bearer tok-leader')
      .expect(404);
  });

  it('allows worship MEMBER to create, update, hit 409 conflict, prune to 10 revisions, restore, and sync', async () => {
    const createRes = await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-member')
      .send({
        contentChordPro: '[G]Essa casa é [D]sua casa',
        originalKey: 'G',
        bpm: 72,
        timeSignature: '4/4',
        capo: 0,
        referenceUrl: 'https://youtube.com/watch?v=test-ref',
        syncDefaultKey: true,
      })
      .expect(200);

    expect(createRes.body.chart.version).toBe(1);
    expect(createRes.body.song.defaultKey).toBe('G');
    expect(createRes.body.song.referenceUrl).toBe('https://youtube.com/watch?v=test-ref');

    // Stale version conflict
    const conflictRes = await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        contentChordPro: '[G]Conflito',
        expectedVersion: 99,
      })
      .expect(409);

    expect(
      conflictRes.body.error?.details?.currentVersion ?? conflictRes.body.details?.currentVersion,
    ).toBe(1);

    // Save up to version 12 to test 10-revision retention
    for (let v = 2; v <= 12; v += 1) {
      await request(app.getHttpServer())
        .put(`/worship-charts/songs/${songAId}`)
        .set('Authorization', 'Bearer tok-member')
        .send({
          contentChordPro: `[G]Versão ${v}`,
          originalKey: 'G',
          expectedVersion: v - 1,
        })
        .expect(200);
    }

    const revRes = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}/revisions`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);

    expect(revRes.body.data).toHaveLength(10);
    expect(revRes.body.data[0].version).toBe(12);
    expect(revRes.body.data[9].version).toBe(3);

    const oldestKept = revRes.body.data[9];
    const restoreRes = await request(app.getHttpServer())
      .post(`/worship-charts/songs/${songAId}/revisions/${oldestKept.id}/restore`)
      .set('Authorization', 'Bearer tok-member')
      .send({ expectedVersion: 12 })
      .expect(200);

    expect(restoreRes.body.chart.version).toBe(13);
    expect(restoreRes.body.chart.contentChordPro).toBe('[G]Versão 3');
  });

  it('protects COLLECTING service charts for non-managers and serves PUBLISHED charts', async () => {
    await request(app.getHttpServer())
      .get(`/worship-charts/services/${collectingServiceId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(403);

    await request(app.getHttpServer())
      .get(`/worship-charts/services/${collectingServiceId}`)
      .set('Authorization', 'Bearer tok-leader')
      .expect(200);

    const pubRes = await request(app.getHttpServer())
      .get(`/worship-charts/services/${publishedServiceId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);

    expect(pubRes.body.items).toHaveLength(1);
    expect(pubRes.body.items[0].musicalKey).toBe('A');
    expect(pubRes.body.items[0].chart).not.toBeNull();
  });

  it('blocks SSRF targets on import-url', async () => {
    await request(app.getHttpServer())
      .post('/worship-charts/import-url')
      .set('Authorization', 'Bearer tok-member')
      .send({ url: 'http://127.0.0.1/secret' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/worship-charts/import-url')
      .set('Authorization', 'Bearer tok-member')
      .send({ url: 'http://169.254.169.254/latest/meta-data' })
      .expect(400);
  });

  it('persists personal customizations isolated per user, flags isOutdated on chart edits, and deletes idempotently', async () => {
    const customConfig = {
      sectionOrder: ['refrao#1'],
      sections: {
        'refrao#1': {
          highlight: 'amber',
          note: 'Repetir 2x',
        },
        'verso#2': {
          hidden: true,
        },
      },
    };

    // Outsider blocked
    await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}/customization`)
      .set('Authorization', 'Bearer tok-outsider')
      .send({ config: customConfig })
      .expect(403);

    // Other church song returns 404
    await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songBId}/customization`)
      .set('Authorization', 'Bearer tok-leader')
      .send({ config: customConfig })
      .expect(404);

    // Member saves personal customization (chart currently at version 13)
    const putRes = await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}/customization`)
      .set('Authorization', 'Bearer tok-member')
      .send({ config: customConfig })
      .expect(200);

    expect(putRes.body.userId).toBe(memberUserId);
    expect(putRes.body.baseChartVersion).toBe(13);
    expect(putRes.body.isOutdated).toBe(false);

    // Member sees their customization
    const memberGet = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(memberGet.body.customization.config.sections['refrao#1'].note).toBe('Repetir 2x');
    expect(memberGet.body.customization.isOutdated).toBe(false);

    // Leader does NOT see member's customization
    const leaderGet = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-leader')
      .expect(200);
    expect(leaderGet.body.customization).toBeNull();

    // Leader updates canonical chart to version 14
    await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        contentChordPro: '[G]Versão 14 atualizada',
        originalKey: 'G',
        expectedVersion: 13,
      })
      .expect(200);

    // Member now sees isOutdated: true on song and service endpoints
    const memberOutdatedSong = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(memberOutdatedSong.body.customization.isOutdated).toBe(true);

    const memberOutdatedSvc = await request(app.getHttpServer())
      .get(`/worship-charts/services/${publishedServiceId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(memberOutdatedSvc.body.items[0].customization.isOutdated).toBe(true);

    // Member acknowledges ("Manter assim")
    const ackRes = await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}/customization`)
      .set('Authorization', 'Bearer tok-member')
      .send({ config: customConfig })
      .expect(200);
    expect(ackRes.body.baseChartVersion).toBe(14);
    expect(ackRes.body.isOutdated).toBe(false);

    // Idempotent delete
    await request(app.getHttpServer())
      .delete(`/worship-charts/songs/${songAId}/customization`)
      .set('Authorization', 'Bearer tok-member')
      .expect(204);
    await request(app.getHttpServer())
      .delete(`/worship-charts/songs/${songAId}/customization`)
      .set('Authorization', 'Bearer tok-member')
      .expect(204);

    const afterDelete = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(afterDelete.body.customization).toBeNull();
    expect(afterDelete.body.chart.version).toBe(14);
  });

  it('supports full tablature CRUD, reordering, batch loading on service charts, RBAC and church isolation without changing chart version', async () => {
    const tabPayload = {
      instrument: 'GUITAR_6',
      tuning: 'STANDARD',
      part: 'INTRO',
      baseKey: 'G',
      notes: 'Delay pontuado 1/8',
      content: {
        version: 1,
        columns: [
          { type: 'step', notes: { '0': { fret: 3 }, '1': { fret: 0 } } },
          { type: 'bar' },
          { type: 'step', notes: { '0': { fret: 5, technique: 'h' } } },
        ],
      },
    };

    // Outsider blocked
    await request(app.getHttpServer())
      .post(`/worship-charts/songs/${songAId}/tablatures`)
      .set('Authorization', 'Bearer tok-outsider')
      .send(tabPayload)
      .expect(403);

    // Other church song returns 404
    await request(app.getHttpServer())
      .post(`/worship-charts/songs/${songBId}/tablatures`)
      .set('Authorization', 'Bearer tok-leader')
      .send(tabPayload)
      .expect(404);

    // Member creates tab 1 (Guitarra Intro)
    const create1 = await request(app.getHttpServer())
      .post(`/worship-charts/songs/${songAId}/tablatures`)
      .set('Authorization', 'Bearer tok-member')
      .send(tabPayload)
      .expect(201);
    expect(create1.body.instrument).toBe('GUITAR_6');
    expect(create1.body.displayOrder).toBe(0);

    // Leader creates tab 2 (Baixo 4c Riff)
    const create2 = await request(app.getHttpServer())
      .post(`/worship-charts/songs/${songAId}/tablatures`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        instrument: 'BASS_4',
        tuning: 'DROP_D',
        part: 'CUSTOM',
        partLabel: 'Groove da Ponte',
        content: {
          version: 1,
          columns: [{ type: 'step', notes: { '3': { fret: 0 } } }],
        },
      })
      .expect(201);
    expect(create2.body.displayOrder).toBe(1);

    // Reorder puts tab 2 first
    const reordered = await request(app.getHttpServer())
      .put(`/worship-charts/songs/${songAId}/tablatures/reorder`)
      .set('Authorization', 'Bearer tok-member')
      .send({ tablatureIds: [create2.body.id, create1.body.id] })
      .expect(200);
    expect(reordered.body.data.map((t: { id: string }) => t.id)).toEqual([
      create2.body.id,
      create1.body.id,
    ]);

    // Update tab 1 notes
    const updated = await request(app.getHttpServer())
      .patch(`/worship-charts/songs/${songAId}/tablatures/${create1.body.id}`)
      .set('Authorization', 'Bearer tok-leader')
      .send({ notes: 'Drive leve + delay' })
      .expect(200);
    expect(updated.body.notes).toBe('Drive leve + delay');

    // Song detail returns both tabs in order AND chart version remains untouched (still 14)
    const songRes = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(songRes.body.chart.version).toBe(14);
    expect(songRes.body.tablatures).toHaveLength(2);
    expect(songRes.body.tablatures[0].id).toBe(create2.body.id);

    // Service charts batch-loads tablatures in the same round-trip
    const serviceRes = await request(app.getHttpServer())
      .get(`/worship-charts/services/${publishedServiceId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(serviceRes.body.items[0].tablatures).toHaveLength(2);

    // Delete tab 2
    await request(app.getHttpServer())
      .delete(`/worship-charts/songs/${songAId}/tablatures/${create2.body.id}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(204);

    const afterDelete = await request(app.getHttpServer())
      .get(`/worship-charts/songs/${songAId}`)
      .set('Authorization', 'Bearer tok-member')
      .expect(200);
    expect(afterDelete.body.tablatures).toHaveLength(1);
    expect(afterDelete.body.tablatures[0].id).toBe(create1.body.id);
  });
});
