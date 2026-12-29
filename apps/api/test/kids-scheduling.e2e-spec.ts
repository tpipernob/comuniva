import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  KidsAnnualScheduleStatus,
  KidsAnnualScheduleTeamSetup,
  KidsGenerateOccurrencesMode,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
} from '@comuniva/shared';
import { ChurchRole as PrismaChurchRole, KidsTeamRole as PrismaKidsTeamRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/database/prisma.service';
import {
  AUTH_TOKEN_VERIFIER,
  type AuthTokenVerifier,
  type VerifiedAuthToken,
} from '../src/modules/identity/ports/auth-token-verifier.port';

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

const USER_ADMIN = '550e8400-e29b-41d4-a716-446655440010';
const USER_LEADER = '550e8400-e29b-41d4-a716-446655440011';
const USER_VOLUNTEER = '550e8400-e29b-41d4-a716-446655440012';
const USER_MEDIA = '550e8400-e29b-41d4-a716-446655440013';
const USER_PARENT = '550e8400-e29b-41d4-a716-446655440014';

const PERSON_LEADER = '550e8400-e29b-41d4-a716-446655440111';
const PERSON_VOLUNTEER = '550e8400-e29b-41d4-a716-446655440112';
const PERSON_MEDIA = '550e8400-e29b-41d4-a716-446655440113';

const TM_LEADER = '550e8400-e29b-41d4-a716-446655440211';
const TM_VOLUNTEER = '550e8400-e29b-41d4-a716-446655440212';
const TM_MEDIA = '550e8400-e29b-41d4-a716-446655440213';

const ROOM_KIDS = '550e8400-e29b-41d4-a716-446655440301';
const ROOM_MATERNAL = '550e8400-e29b-41d4-a716-446655440302';

interface Rec {
  id: string;
  [key: string]: unknown;
}

class InMemoryKidsSchedulingPrisma {
  churches = new Map<string, Rec>();
  users = new Map<string, Rec>();
  memberships = new Map<string, Rec>();
  people = new Map<string, Rec>();
  kidsTeam = new Map<string, Rec>();
  kidsRooms = new Map<string, Rec>();
  annualSchedules = new Map<string, Rec>();
  teams = new Map<string, Rec>();
  teamMembers = new Map<string, Rec>();
  occurrences = new Map<string, Rec>();
  lessons = new Map<string, Rec>();

  reset() {
    for (const m of [
      this.churches,
      this.users,
      this.memberships,
      this.people,
      this.kidsTeam,
      this.kidsRooms,
      this.annualSchedules,
      this.teams,
      this.teamMembers,
      this.occurrences,
      this.lessons,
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

    const addUser = (
      id: string,
      sub: string,
      email: string,
      name: string,
      role: PrismaChurchRole,
    ) => {
      this.users.set(id, { id, authUserId: sub, email, name, avatarUrl: null, isActive: true });
      this.memberships.set(`${CHURCH_A_ID}:${id}`, {
        id: randomUUID(),
        churchId: CHURCH_A_ID,
        userId: id,
        role,
      });
    };

    addUser(USER_ADMIN, 'sub-admin', 'admin@igreja.com', 'Admin', PrismaChurchRole.ADMIN);
    addUser(USER_LEADER, 'sub-leader', 'leader@igreja.com', 'Líder Kids', PrismaChurchRole.MEMBER);
    addUser(USER_VOLUNTEER, 'sub-vol', 'vol@igreja.com', 'Voluntária Ana', PrismaChurchRole.MEMBER);
    addUser(USER_MEDIA, 'sub-media', 'media@igreja.com', 'Operador Mídia', PrismaChurchRole.MEMBER);
    addUser(USER_PARENT, 'sub-parent', 'parent@igreja.com', 'Pai Comum', PrismaChurchRole.MEMBER);

    this.people.set(PERSON_LEADER, {
      id: PERSON_LEADER,
      churchId: CHURCH_A_ID,
      userId: USER_LEADER,
      fullName: 'Líder Kids',
      displayName: 'Líder',
      isActive: true,
    });
    this.people.set(PERSON_VOLUNTEER, {
      id: PERSON_VOLUNTEER,
      churchId: CHURCH_A_ID,
      userId: USER_VOLUNTEER,
      fullName: 'Ana Carolina Souza',
      displayName: 'Ana',
      isActive: true,
    });
    this.people.set(PERSON_MEDIA, {
      id: PERSON_MEDIA,
      churchId: CHURCH_A_ID,
      userId: USER_MEDIA,
      fullName: 'Operador Mídia',
      displayName: 'Mídia',
      isActive: true,
    });

    this.kidsTeam.set(TM_LEADER, {
      id: TM_LEADER,
      churchId: CHURCH_A_ID,
      personId: PERSON_LEADER,
      role: PrismaKidsTeamRole.LEADER,
      isActive: true,
    });
    this.kidsTeam.set(TM_VOLUNTEER, {
      id: TM_VOLUNTEER,
      churchId: CHURCH_A_ID,
      personId: PERSON_VOLUNTEER,
      role: PrismaKidsTeamRole.VOLUNTEER,
      isActive: true,
    });
    this.kidsTeam.set(TM_MEDIA, {
      id: TM_MEDIA,
      churchId: CHURCH_A_ID,
      personId: PERSON_MEDIA,
      role: PrismaKidsTeamRole.MEDIA,
      isActive: true,
    });

    this.kidsRooms.set(ROOM_KIDS, {
      id: ROOM_KIDS,
      churchId: CHURCH_A_ID,
      name: 'Kids',
      minAgeYears: 6,
      maxAgeYears: 10,
      displayOrder: 1,
      isActive: true,
    });
    this.kidsRooms.set(ROOM_MATERNAL, {
      id: ROOM_MATERNAL,
      churchId: CHURCH_A_ID,
      name: 'Maternal',
      minAgeYears: 0,
      maxAgeYears: 3,
      displayOrder: 0,
      isActive: true,
    });
  }

  private matchesWhere(row: Rec, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === 'person') {
        const p = this.people.get(String(row.personId));
        if (!p || !this.matchesWhere(p, v as Record<string, unknown>)) return false;
        continue;
      }
      if (k === 'kidsTeamMember') {
        const tm = this.kidsTeam.get(String(row.kidsTeamMemberId));
        if (!tm || !this.matchesWhere(tm, v as Record<string, unknown>)) return false;
        continue;
      }
      if (k === 'annualSchedule') {
        const s = this.annualSchedules.get(String(row.annualScheduleId));
        if (!s || !this.matchesWhere(s, v as Record<string, unknown>)) return false;
        continue;
      }
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        const cond = v as Record<string, unknown>;
        if ('in' in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(row[k])) return false;
          continue;
        }
        if ('gte' in cond) {
          const left = row[k] instanceof Date ? (row[k] as Date).getTime() : row[k];
          const right = cond.gte instanceof Date ? cond.gte.getTime() : cond.gte;
          if ((left as number) < (right as number)) return false;
        }
        if ('lte' in cond) {
          const left = row[k] instanceof Date ? (row[k] as Date).getTime() : row[k];
          const right = cond.lte instanceof Date ? cond.lte.getTime() : cond.lte;
          if ((left as number) > (right as number)) return false;
        }
        continue;
      }
      if (v instanceof Date && row[k] instanceof Date) {
        if ((row[k] as Date).getTime() !== v.getTime()) return false;
        continue;
      }
      if (row[k] !== v) return false;
    }
    return true;
  }

  private hydrateMember(m: Rec) {
    const room = this.kidsRooms.get(String(m.roomId))!;
    const tm = this.kidsTeam.get(String(m.kidsTeamMemberId))!;
    const person = this.people.get(String(tm.personId))!;
    const team = this.teams.get(String(m.teamId))!;
    return {
      ...m,
      room: { id: room.id, name: room.name, displayOrder: room.displayOrder },
      team: { id: team.id, name: team.name, colorHex: team.colorHex },
      kidsTeamMember: {
        id: tm.id,
        personId: tm.personId,
        role: tm.role,
        isActive: tm.isActive,
        person: { fullName: person.fullName, displayName: person.displayName },
      },
    };
  }

  private hydrateLesson(l: Rec) {
    const room = this.kidsRooms.get(String(l.roomId))!;
    return {
      ...l,
      room: { id: room.id, name: room.name, displayOrder: room.displayOrder },
    };
  }

  private hydrateOccurrence(o: Rec) {
    const team = o.teamId ? this.teams.get(String(o.teamId)) : null;
    const schedule = this.annualSchedules.get(String(o.annualScheduleId))!;
    const lessons = [...this.lessons.values()]
      .filter((l) => l.occurrenceId === o.id)
      .map((l) => this.hydrateLesson(l));
    return {
      ...o,
      annualSchedule: { id: schedule.id, year: schedule.year, status: schedule.status },
      team: team
        ? {
            id: team.id,
            name: team.name,
            colorHex: team.colorHex,
            members: [...this.teamMembers.values()]
              .filter((m) => m.teamId === team.id)
              .map((m) => this.hydrateMember(m)),
          }
        : null,
      lessons,
    };
  }

  private hydrateSchedule(s: Rec, includeFull = false) {
    const teams = [...this.teams.values()]
      .filter((t) => t.annualScheduleId === s.id)
      .sort((a, b) => Number(a.rotationOrder) - Number(b.rotationOrder))
      .map((t) => ({
        ...t,
        members: [...this.teamMembers.values()]
          .filter((m) => m.teamId === t.id)
          .map((m) => this.hydrateMember(m)),
      }));
    const occurrences = [...this.occurrences.values()]
      .filter((o) => o.annualScheduleId === s.id)
      .sort((a, b) =>
        (a.serviceDate as Date).toISOString().localeCompare((b.serviceDate as Date).toISOString()),
      )
      .map((o) => this.hydrateOccurrence(o));

    return {
      ...s,
      _count: { teams: teams.length, occurrences: occurrences.length },
      ...(includeFull ? { teams, occurrences } : {}),
    };
  }

  asPrisma(): PrismaService {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const client = {
      user: {
        findUnique: async ({
          where,
          include,
        }: {
          where: Record<string, unknown>;
          include?: Record<string, unknown>;
        }) => {
          const found = where.authUserId
            ? ([...self.users.values()].find((u) => u.authUserId === where.authUserId) ?? null)
            : where.id
              ? (self.users.get(String(where.id)) ?? null)
              : null;
          if (!found) return null;
          if (include?.memberships) {
            return {
              ...found,
              memberships: [...self.memberships.values()]
                .filter((m) => m.userId === found.id)
                .map((m) => ({ ...m, church: self.churches.get(String(m.churchId)) })),
            };
          }
          return found;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.users.values()].find((u) => self.matchesWhere(u, where)) ?? null,
      },
      church: {
        findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
          if (where.id) return self.churches.get(where.id) ?? null;
          if (where.slug)
            return [...self.churches.values()].find((c) => c.slug === where.slug) ?? null;
          return null;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.churches.values()].find((c) => self.matchesWhere(c, where)) ?? null,
      },
      churchMembership: {
        findUnique: async ({
          where,
        }: {
          where: { churchId_userId?: { churchId: string; userId: string } };
        }) => {
          if (where.churchId_userId) {
            return (
              self.memberships.get(
                `${where.churchId_userId.churchId}:${where.churchId_userId.userId}`,
              ) ?? null
            );
          }
          return null;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.memberships.values()].find((m) => self.matchesWhere(m, where)) ?? null,
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.memberships.values()].filter((m) => self.matchesWhere(m, where)),
      },
      person: {
        findUnique: async ({
          where,
        }: {
          where: { id?: string; churchId_userId?: { churchId: string; userId: string } };
        }) => {
          if (where.id) return self.people.get(where.id) ?? null;
          if (where.churchId_userId) {
            return (
              [...self.people.values()].find(
                (p) =>
                  p.churchId === where.churchId_userId!.churchId &&
                  p.userId === where.churchId_userId!.userId,
              ) ?? null
            );
          }
          return null;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.people.values()].find((p) => self.matchesWhere(p, where)) ?? null,
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.people.values()].filter((p) => self.matchesWhere(p, where)),
      },
      personGuardian: {
        count: async () => 0,
        findMany: async () => [],
      },
      kidsTeamMember: {
        findUnique: async ({
          where,
        }: {
          where: { churchId_personId?: { churchId: string; personId: string } };
        }) => {
          if (where.churchId_personId) {
            return (
              [...self.kidsTeam.values()].find(
                (tm) =>
                  tm.churchId === where.churchId_personId!.churchId &&
                  tm.personId === where.churchId_personId!.personId,
              ) ?? null
            );
          }
          return null;
        },
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.kidsTeam.values()].find((tm) => self.matchesWhere(tm, where)) ?? null,
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.kidsTeam.values()]
            .filter((tm) => self.matchesWhere(tm, where))
            .map((tm) => {
              const p = self.people.get(String(tm.personId))!;
              return { ...tm, person: { fullName: p.fullName, displayName: p.displayName } };
            }),
      },
      kidsRoom: {
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.kidsRooms.values()]
            .filter((r) => self.matchesWhere(r, where))
            .sort((a, b) => Number(a.displayOrder) - Number(b.displayOrder)),
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.kidsRooms.values()].find((r) => self.matchesWhere(r, where)) ?? null,
      },
      kidsAnnualSchedule: {
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.annualSchedules.values()]
            .filter((s) => self.matchesWhere(s, where))
            .sort((a, b) => Number(b.year) - Number(a.year))
            .map((s) => self.hydrateSchedule(s, false)),
        findFirst: async ({
          where,
          include,
        }: {
          where: Record<string, unknown>;
          include?: Record<string, unknown>;
        }) => {
          const found = [...self.annualSchedules.values()].find((s) => self.matchesWhere(s, where));
          if (!found) return null;
          return self.hydrateSchedule(found, Boolean(include?.teams));
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: Rec = {
            id: randomUUID(),
            publishedAt: null,
            notes: null,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          self.annualSchedules.set(row.id, row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = self.annualSchedules.get(where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return row;
        },
        delete: async ({ where }: { where: { id: string } }) => {
          self.annualSchedules.delete(where.id);
          for (const [k, v] of self.teams.entries()) {
            if (v.annualScheduleId === where.id) self.teams.delete(k);
          }
          for (const [k, v] of self.teamMembers.entries()) {
            if (v.annualScheduleId === where.id) self.teamMembers.delete(k);
          }
          for (const [k, v] of self.occurrences.entries()) {
            if (v.annualScheduleId === where.id) self.occurrences.delete(k);
          }
        },
      },
      kidsRotationTeam: {
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.teams.values()]
            .filter((t) => self.matchesWhere(t, where))
            .sort((a, b) => Number(a.rotationOrder) - Number(b.rotationOrder)),
        findFirst: async ({ where }: { where: Record<string, unknown> }) => {
          const found = [...self.teams.values()].find((t) => self.matchesWhere(t, where));
          if (!found) return null;
          return {
            ...found,
            members: [...self.teamMembers.values()]
              .filter((m) => m.teamId === found.id)
              .map((m) => self.hydrateMember(m)),
          };
        },
        count: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.teams.values()].filter((t) => self.matchesWhere(t, where)).length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: Rec = {
            id: randomUUID(),
            isActive: true,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          self.teams.set(row.id, row);
          return row;
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = self.teams.get(where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return row;
        },
        delete: async ({ where }: { where: { id: string } }) => {
          self.teams.delete(where.id);
        },
      },
      kidsRotationTeamMember: {
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.teamMembers.values()]
            .filter((m) => self.matchesWhere(m, where))
            .map((m) => self.hydrateMember(m)),
        deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
          for (const [k, v] of self.teamMembers.entries()) {
            if (self.matchesWhere(v, where)) self.teamMembers.delete(k);
          }
        },
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          const now = new Date();
          for (const item of data) {
            const row: Rec = { id: randomUUID(), createdAt: now, updatedAt: now, ...item };
            self.teamMembers.set(row.id, row);
          }
        },
      },
      kidsScheduleOccurrence: {
        findMany: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.occurrences.values()]
            .filter((o) => self.matchesWhere(o, where))
            .sort((a, b) =>
              (a.serviceDate as Date)
                .toISOString()
                .localeCompare((b.serviceDate as Date).toISOString()),
            )
            .map((o) => self.hydrateOccurrence(o)),
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.occurrences.values()].find((o) => self.matchesWhere(o, where)) ?? null,
        count: async ({ where }: { where?: Record<string, unknown> }) =>
          [...self.occurrences.values()].filter((o) => self.matchesWhere(o, where)).length,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const now = new Date();
          const row: Rec = {
            id: randomUUID(),
            startTime: null,
            notes: null,
            isExtraService: false,
            isTeamOverride: false,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          self.occurrences.set(row.id, row);
          return self.hydrateOccurrence(row);
        },
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          const now = new Date();
          for (const item of data) {
            const row: Rec = {
              id: randomUUID(),
              startTime: null,
              notes: null,
              isExtraService: false,
              isTeamOverride: false,
              createdAt: now,
              updatedAt: now,
              ...item,
            };
            self.occurrences.set(row.id, row);
          }
        },
        update: async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          const row = self.occurrences.get(where.id)!;
          Object.assign(row, data, { updatedAt: new Date() });
          return self.hydrateOccurrence(row);
        },
        delete: async ({ where }: { where: { id: string } }) => {
          self.occurrences.delete(where.id);
          for (const [k, v] of self.lessons.entries()) {
            if (v.occurrenceId === where.id) self.lessons.delete(k);
          }
        },
        deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
          for (const [k, v] of self.occurrences.entries()) {
            if (self.matchesWhere(v, where)) {
              self.occurrences.delete(k);
              for (const [lk, lv] of self.lessons.entries()) {
                if (lv.occurrenceId === k) self.lessons.delete(lk);
              }
            }
          }
        },
      },
      kidsScheduleRoomLesson: {
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          [...self.lessons.values()].find((l) => self.matchesWhere(l, where)) ?? null,
        upsert: async ({
          where,
          create,
          update,
        }: {
          where: { occurrenceId_roomId: { occurrenceId: string; roomId: string } };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const key = where.occurrenceId_roomId;
          const existing = [...self.lessons.values()].find(
            (l) => l.occurrenceId === key.occurrenceId && l.roomId === key.roomId,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return self.hydrateLesson(existing);
          }
          const now = new Date();
          const row: Rec = { id: randomUUID(), createdAt: now, updatedAt: now, ...create };
          self.lessons.set(row.id, row);
          return self.hydrateLesson(row);
        },
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          const now = new Date();
          for (const item of data) {
            const row: Rec = { id: randomUUID(), createdAt: now, updatedAt: now, ...item };
            self.lessons.set(row.id, row);
          }
        },
      },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(client),
    };
    return client as unknown as PrismaService;
  }
}

const tokenVerifier: AuthTokenVerifier = {
  async verify(token: string): Promise<VerifiedAuthToken> {
    const map: Record<string, VerifiedAuthToken> = {
      'tok-admin': {
        subject: 'sub-admin',
        email: 'admin@igreja.com',
        emailVerified: true,
        name: 'Admin',
      },
      'tok-leader': {
        subject: 'sub-leader',
        email: 'leader@igreja.com',
        emailVerified: true,
        name: 'Líder',
      },
      'tok-vol': { subject: 'sub-vol', email: 'vol@igreja.com', emailVerified: true, name: 'Ana' },
      'tok-media': {
        subject: 'sub-media',
        email: 'media@igreja.com',
        emailVerified: true,
        name: 'Mídia',
      },
      'tok-parent': {
        subject: 'sub-parent',
        email: 'parent@igreja.com',
        emailVerified: true,
        name: 'Pai',
      },
    };
    const found = map[token];
    if (!found) throw new Error('Invalid token');
    return found;
  },
};

describe('KidsSchedulingController (e2e)', () => {
  let app: INestApplication;
  const db = new InMemoryKidsSchedulingPrisma();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(db.asPrisma())
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useValue(tokenVerifier)
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) => {
          const cfg: Record<string, unknown> = {
            NODE_ENV: 'test',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            SUPABASE_URL: 'https://fake.supabase.co',
            SUPABASE_JWKS_URL: 'https://fake.supabase.co/auth/v1/.well-known/jwks.json',
          };
          return cfg[key];
        },
        getOrThrow: (key: string) => {
          const cfg: Record<string, unknown> = {
            NODE_ENV: 'test',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            SUPABASE_URL: 'https://fake.supabase.co',
            SUPABASE_JWKS_URL: 'https://fake.supabase.co/auth/v1/.well-known/jwks.json',
          };
          return cfg[key];
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    db.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces RBAC: blocks MEDIA and non-team PARENT, restricts VOLUNTEER to PUBLISHED read-only', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-media')
      .expect(HttpStatus.FORBIDDEN);

    await request(app.getHttpServer())
      .get('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-parent')
      .expect(HttpStatus.FORBIDDEN);

    const created = await request(app.getHttpServer())
      .post('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-leader')
      .send({ year: 2026, teamSetup: KidsAnnualScheduleTeamSetup.PRESET_DEFAULT })
      .expect(HttpStatus.CREATED);

    expect(created.body.status).toBe(KidsAnnualScheduleStatus.DRAFT);
    expect(created.body.teams).toHaveLength(3);

    // Volunteer cannot see DRAFT year
    const volList = await request(app.getHttpServer())
      .get('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-vol')
      .expect(HttpStatus.OK);
    expect(volList.body.data).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/kids-scheduling/years/${created.body.id}`)
      .set('Authorization', 'Bearer tok-vol')
      .expect(HttpStatus.NOT_FOUND);

    // Publish and confirm volunteer can read
    await request(app.getHttpServer())
      .post(`/api/v1/kids-scheduling/years/${created.body.id}/publish`)
      .set('Authorization', 'Bearer tok-leader')
      .expect(HttpStatus.OK);

    const volListAfter = await request(app.getHttpServer())
      .get('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-vol')
      .expect(HttpStatus.OK);
    expect(volListAfter.body.data).toHaveLength(1);
    expect(volListAfter.body.canManage).toBe(false);

    // Volunteer still cannot edit
    await request(app.getHttpServer())
      .patch(`/api/v1/kids-scheduling/years/${created.body.id}`)
      .set('Authorization', 'Bearer tok-vol')
      .send({ title: 'Tentativa' })
      .expect(HttpStatus.FORBIDDEN);
  });

  it('supports member assignment (rejecting MEDIA), generation preserving lessons, NO_KIDS shift, clone, upcoming and by-date', async () => {
    const yearRes = await request(app.getHttpServer())
      .post('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-admin')
      .send({ year: 2027, teamSetup: KidsAnnualScheduleTeamSetup.PRESET_DEFAULT })
      .expect(HttpStatus.CREATED);

    const yearId = yearRes.body.id as string;
    const blueId = yearRes.body.teams[0].id as string;
    const redId = yearRes.body.teams[1].id as string;

    // Rejects MEDIA
    await request(app.getHttpServer())
      .put(`/api/v1/kids-scheduling/years/${yearId}/teams/${blueId}/members`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        members: [{ roomId: ROOM_KIDS, kidsTeamMemberId: TM_MEDIA, displayOrder: 0 }],
      })
      .expect(HttpStatus.BAD_REQUEST);

    // Assigns volunteer & leader
    await request(app.getHttpServer())
      .put(`/api/v1/kids-scheduling/years/${yearId}/teams/${blueId}/members`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        members: [{ roomId: ROOM_KIDS, kidsTeamMemberId: TM_VOLUNTEER, displayOrder: 0 }],
      })
      .expect(HttpStatus.OK);

    await request(app.getHttpServer())
      .put(`/api/v1/kids-scheduling/years/${yearId}/teams/${redId}/members`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        members: [{ roomId: ROOM_KIDS, kidsTeamMemberId: TM_LEADER, displayOrder: 0 }],
      })
      .expect(HttpStatus.OK);

    // Generate January 2027 Sundays
    const genRes = await request(app.getHttpServer())
      .post(`/api/v1/kids-scheduling/years/${yearId}/occurrences/generate`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        slots: [{ dayOfWeek: 0, title: 'Culto Domingo' }],
        startingTeamId: blueId,
        mode: KidsGenerateOccurrencesMode.FILL_MISSING,
      })
      .expect(HttpStatus.OK);

    expect(genRes.body.occurrences.length).toBeGreaterThanOrEqual(4);
    const firstOccId = genRes.body.occurrences[0].id as string;
    const secondOccId = genRes.body.occurrences[1].id as string;

    // Save lesson on first occurrence
    await request(app.getHttpServer())
      .put(`/api/v1/kids-scheduling/years/${yearId}/occurrences/${firstOccId}/lessons/${ROOM_KIDS}`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        lessonTitle: 'As muralhas caíram',
        materialStatus: KidsLessonMaterialStatus.DELIVERED,
      })
      .expect(HttpStatus.OK);

    // Regenerate with REPLACE_RANGE and confirm lesson is preserved
    const regenRes = await request(app.getHttpServer())
      .post(`/api/v1/kids-scheduling/years/${yearId}/occurrences/generate`)
      .set('Authorization', 'Bearer tok-leader')
      .send({
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        slots: [{ dayOfWeek: 0, title: 'Culto Domingo' }],
        startingTeamId: blueId,
        mode: KidsGenerateOccurrencesMode.REPLACE_RANGE,
      })
      .expect(HttpStatus.OK);

    const newFirst = regenRes.body.occurrences[0];
    expect(newFirst.lessons).toHaveLength(1);
    expect(newFirst.lessons[0].lessonTitle).toBe('As muralhas caíram');
    expect(newFirst.lessons[0].materialStatus).toBe(KidsLessonMaterialStatus.DELIVERED);

    // Mark second occurrence NO_KIDS with shift
    const shifted = await request(app.getHttpServer())
      .patch(
        `/api/v1/kids-scheduling/years/${yearId}/occurrences/${regenRes.body.occurrences[1].id}`,
      )
      .set('Authorization', 'Bearer tok-leader')
      .send({
        status: KidsRotationOccurrenceStatus.NO_KIDS,
        shiftSubsequentTeams: true,
      })
      .expect(HttpStatus.OK);
    expect(shifted.body.occurrences[1].status).toBe(KidsRotationOccurrenceStatus.NO_KIDS);
    expect(shifted.body.occurrences[1].teamId).toBeNull();
    expect(shifted.body.occurrences[2].teamId).not.toBe(secondOccId);

    // Publish and check /me/upcoming and /by-date
    await request(app.getHttpServer())
      .post(`/api/v1/kids-scheduling/years/${yearId}/publish`)
      .set('Authorization', 'Bearer tok-leader')
      .expect(HttpStatus.OK);

    const upcoming = await request(app.getHttpServer())
      .get('/api/v1/kids-scheduling/me/upcoming')
      .set('Authorization', 'Bearer tok-vol')
      .expect(HttpStatus.OK);
    expect(upcoming.body.assignments.length).toBeGreaterThanOrEqual(1);
    expect(upcoming.body.assignments[0].rooms[0].otherTeamsPeers).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Líder' })]),
    );

    const byDate = await request(app.getHttpServer())
      .get(`/api/v1/kids-scheduling/by-date?date=${newFirst.serviceDate}`)
      .set('Authorization', 'Bearer tok-vol')
      .expect(HttpStatus.OK);
    expect(byDate.body.occurrences).toHaveLength(1);
    expect(byDate.body.occurrences[0].teamName).toBe('Equipe Azul');

    // Clone to 2028
    const cloned = await request(app.getHttpServer())
      .post('/api/v1/kids-scheduling/years')
      .set('Authorization', 'Bearer tok-admin')
      .send({
        year: 2028,
        teamSetup: KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS,
        cloneFromYearId: yearId,
      })
      .expect(HttpStatus.CREATED);
    expect(cloned.body.teams).toHaveLength(3);
    expect(cloned.body.teams[0].members).toHaveLength(1);
  });
});
