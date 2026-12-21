import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { ErrorCode, normalizeEmail } from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  Prisma,
  WorshipFunctionCategory as PrismaWorshipFunctionCategory,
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

interface StoredWorshipFunction {
  id: string;
  churchId: string;
  name: string;
  slug: string;
  category: PrismaWorshipFunctionCategory;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredWorshipTeamMember {
  id: string;
  churchId: string;
  personId: string;
  role: PrismaWorshipTeamRole;
  isActive: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredSchedule {
  id: string;
  churchId: string;
  year: number;
  month: number;
  status: PrismaWorshipScheduleStatus;
  constraintDeadlineAt: Date | null;
  notes: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredScheduleService {
  id: string;
  churchId: string;
  scheduleId: string;
  title: string;
  serviceDate: Date;
  startTime: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredServiceAssignment {
  id: string;
  churchId: string;
  serviceId: string;
  functionId: string;
  teamMemberId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredSongTag {
  id: string;
  churchId: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredSong {
  id: string;
  churchId: string;
  title: string;
  artist: string | null;
  openingLine: string | null;
  defaultKey: string | null;
  frequentKeys: string[];
  chordChartUrl: string | null;
  referenceUrl: string | null;
  lyrics: string | null;
  notes: string | null;
  isActive: boolean;
  createdByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredSongTagAssignment {
  id: string;
  churchId: string;
  songId: string;
  tagId: string;
  createdAt: Date;
}

interface StoredSongMinisterKey {
  id: string;
  churchId: string;
  songId: string;
  ministerTeamMemberId: string;
  preferredKey: string;
  lastUsedServiceDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredServiceRepertoireItem {
  id: string;
  churchId: string;
  serviceId: string;
  songId: string;
  position: number;
  musicalKey: string | null;
  ministerTeamMemberId: string | null;
  notes: string | null;
  createdByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

const LEADER_USER_ID = '550e8400-e29b-41d4-a716-446655440011';
const MINISTER_A_USER_ID = '550e8400-e29b-41d4-a716-446655440012';
const MINISTER_B_USER_ID = '550e8400-e29b-41d4-a716-446655440013';
const MEMBER_USER_ID = '550e8400-e29b-41d4-a716-446655440014';
const OUTSIDER_USER_ID = '550e8400-e29b-41d4-a716-446655440015';
const CHURCH_B_USER_ID = '550e8400-e29b-41d4-a716-446655440091';

const PERSON_LEADER_ID = '550e8400-e29b-41d4-a716-446655440021';
const PERSON_MINISTER_A_ID = '550e8400-e29b-41d4-a716-446655440022';
const PERSON_MINISTER_B_ID = '550e8400-e29b-41d4-a716-446655440023';
const PERSON_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440024';
const CHURCH_B_PERSON_ID = '550e8400-e29b-41d4-a716-446655440092';

const FN_MINISTER_ID = '550e8400-e29b-41d4-a716-446655440301';
const FN_GUITAR_ID = '550e8400-e29b-41d4-a716-446655440302';

const TEAM_LEADER_ID = '550e8400-e29b-41d4-a716-446655440401';
const TEAM_MINISTER_A_ID = '550e8400-e29b-41d4-a716-446655440402';
const TEAM_MINISTER_B_ID = '550e8400-e29b-41d4-a716-446655440403';
const TEAM_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440404';
const CHURCH_B_TEAM_ID = '550e8400-e29b-41d4-a716-446655440499';

const SCHEDULE_PUBLISHED_ID = '550e8400-e29b-41d4-a716-446655440501';
const SCHEDULE_COLLECTING_ID = '550e8400-e29b-41d4-a716-446655440502';
const CHURCH_B_SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440599';

const SERVICE_PUB_1_ID = '550e8400-e29b-41d4-a716-446655440601'; // 2026-05-03 Minister A
const SERVICE_PUB_2_ID = '550e8400-e29b-41d4-a716-446655440602'; // 2026-05-17 Minister B
const SERVICE_COLLECTING_ID = '550e8400-e29b-41d4-a716-446655440603'; // 2026-06-07 Minister A (COLLECTING)
const CHURCH_B_SERVICE_ID = '550e8400-e29b-41d4-a716-446655440699';
const CHURCH_B_SONG_ID = '550e8400-e29b-41d4-a716-446655440799';
const CHURCH_B_TAG_ID = '550e8400-e29b-41d4-a716-446655440899';

function createP2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.6.0',
  });
}

class InMemoryRepertoirePrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private people = new Map<string, StoredPerson>();
  private worshipFunctions = new Map<string, StoredWorshipFunction>();
  private worshipTeamMembers = new Map<string, StoredWorshipTeamMember>();
  private schedules = new Map<string, StoredSchedule>();
  private scheduleServices = new Map<string, StoredScheduleService>();
  private serviceAssignments = new Map<string, StoredServiceAssignment>();
  private songTags = new Map<string, StoredSongTag>();
  private songs = new Map<string, StoredSong>();
  private songTagAssignments = new Map<string, StoredSongTagAssignment>();
  private songMinisterKeys = new Map<string, StoredSongMinisterKey>();
  private repertoireItems = new Map<string, StoredServiceRepertoireItem>();

  reset(): void {
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.people.clear();
    this.worshipFunctions.clear();
    this.worshipTeamMembers.clear();
    this.schedules.clear();
    this.scheduleServices.clear();
    this.serviceAssignments.clear();
    this.songTags.clear();
    this.songs.clear();
    this.songTagAssignments.clear();
    this.songMinisterKeys.clear();
    this.repertoireItems.clear();

    const now = new Date('2026-05-01T12:00:00.000Z');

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

    const usersToSeed: Array<{ user: StoredUser; churchId: string; role: PrismaChurchRole }> = [
      {
        user: {
          id: LEADER_USER_ID,
          authUserId: 'sub-leader',
          email: 'lider@igreja.com',
          name: 'Carlos Líder',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.MEMBER,
      },
      {
        user: {
          id: MINISTER_A_USER_ID,
          authUserId: 'sub-minister-a',
          email: 'ana@igreja.com',
          name: 'Ana Ministra',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.MEMBER,
      },
      {
        user: {
          id: MINISTER_B_USER_ID,
          authUserId: 'sub-minister-b',
          email: 'bruno@igreja.com',
          name: 'Bruno Ministro',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.MEMBER,
      },
      {
        user: {
          id: MEMBER_USER_ID,
          authUserId: 'sub-member',
          email: 'lucas@igreja.com',
          name: 'Lucas Violão',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.MEMBER,
      },
      {
        user: {
          id: OUTSIDER_USER_ID,
          authUserId: 'sub-outsider',
          email: 'fora@igreja.com',
          name: 'Membro Fora',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.MEMBER,
      },
      {
        user: {
          id: CHURCH_B_USER_ID,
          authUserId: 'sub-user-b',
          email: 'admin@b.com',
          name: 'Admin B',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_B_ID,
        role: PrismaChurchRole.ADMIN,
      },
    ];

    for (const item of usersToSeed) {
      this.users.set(item.user.id, item.user);
      this.memberships.set(`${item.churchId}:${item.user.id}`, {
        id: randomUUID(),
        churchId: item.churchId,
        userId: item.user.id,
        role: item.role,
      });
    }

    this.people.set(PERSON_LEADER_ID, {
      id: PERSON_LEADER_ID,
      churchId: CHURCH_A_ID,
      userId: LEADER_USER_ID,
      fullName: 'Carlos Líder',
      displayName: 'Carlos',
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'lider@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set(PERSON_MINISTER_A_ID, {
      id: PERSON_MINISTER_A_ID,
      churchId: CHURCH_A_ID,
      userId: MINISTER_A_USER_ID,
      fullName: 'Ana Paula Souza',
      displayName: 'Ana Paula',
      gender: PrismaPersonGender.FEMALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'ana@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set(PERSON_MINISTER_B_ID, {
      id: PERSON_MINISTER_B_ID,
      churchId: CHURCH_A_ID,
      userId: MINISTER_B_USER_ID,
      fullName: 'Bruno Silva',
      displayName: 'Bruno',
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'bruno@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set(PERSON_MEMBER_ID, {
      id: PERSON_MEMBER_ID,
      churchId: CHURCH_A_ID,
      userId: MEMBER_USER_ID,
      fullName: 'Lucas Violão',
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'lucas@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set(CHURCH_B_PERSON_ID, {
      id: CHURCH_B_PERSON_ID,
      churchId: CHURCH_B_ID,
      userId: CHURCH_B_USER_ID,
      fullName: 'Admin B',
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'admin@b.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.worshipFunctions.set(FN_MINISTER_ID, {
      id: FN_MINISTER_ID,
      churchId: CHURCH_A_ID,
      name: 'Ministro de Louvor',
      slug: 'ministro-de-louvor',
      category: PrismaWorshipFunctionCategory.MINISTER,
      displayOrder: 10,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.worshipFunctions.set(FN_GUITAR_ID, {
      id: FN_GUITAR_ID,
      churchId: CHURCH_A_ID,
      name: 'Violão',
      slug: 'violao',
      category: PrismaWorshipFunctionCategory.INSTRUMENT,
      displayOrder: 30,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.worshipTeamMembers.set(TEAM_LEADER_ID, {
      id: TEAM_LEADER_ID,
      churchId: CHURCH_A_ID,
      personId: PERSON_LEADER_ID,
      role: PrismaWorshipTeamRole.LEADER,
      isActive: true,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.worshipTeamMembers.set(TEAM_MINISTER_A_ID, {
      id: TEAM_MINISTER_A_ID,
      churchId: CHURCH_A_ID,
      personId: PERSON_MINISTER_A_ID,
      role: PrismaWorshipTeamRole.MINISTER,
      isActive: true,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.worshipTeamMembers.set(TEAM_MINISTER_B_ID, {
      id: TEAM_MINISTER_B_ID,
      churchId: CHURCH_A_ID,
      personId: PERSON_MINISTER_B_ID,
      role: PrismaWorshipTeamRole.MINISTER,
      isActive: true,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.worshipTeamMembers.set(TEAM_MEMBER_ID, {
      id: TEAM_MEMBER_ID,
      churchId: CHURCH_A_ID,
      personId: PERSON_MEMBER_ID,
      role: PrismaWorshipTeamRole.MEMBER,
      isActive: true,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.worshipTeamMembers.set(CHURCH_B_TEAM_ID, {
      id: CHURCH_B_TEAM_ID,
      churchId: CHURCH_B_ID,
      personId: CHURCH_B_PERSON_ID,
      role: PrismaWorshipTeamRole.LEADER,
      isActive: true,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });

    this.schedules.set(SCHEDULE_PUBLISHED_ID, {
      id: SCHEDULE_PUBLISHED_ID,
      churchId: CHURCH_A_ID,
      year: 2026,
      month: 5,
      status: PrismaWorshipScheduleStatus.PUBLISHED,
      constraintDeadlineAt: null,
      notes: null,
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    this.schedules.set(SCHEDULE_COLLECTING_ID, {
      id: SCHEDULE_COLLECTING_ID,
      churchId: CHURCH_A_ID,
      year: 2026,
      month: 6,
      status: PrismaWorshipScheduleStatus.COLLECTING,
      constraintDeadlineAt: null,
      notes: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.schedules.set(CHURCH_B_SCHEDULE_ID, {
      id: CHURCH_B_SCHEDULE_ID,
      churchId: CHURCH_B_ID,
      year: 2026,
      month: 5,
      status: PrismaWorshipScheduleStatus.PUBLISHED,
      constraintDeadlineAt: null,
      notes: null,
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    this.scheduleServices.set(SERVICE_PUB_1_ID, {
      id: SERVICE_PUB_1_ID,
      churchId: CHURCH_A_ID,
      scheduleId: SCHEDULE_PUBLISHED_ID,
      title: 'Culto Domingo 03/05',
      serviceDate: new Date('2026-05-03T00:00:00.000Z'),
      startTime: '19:00',
      notes: 'Santa Ceia',
      createdAt: now,
      updatedAt: now,
    });
    this.scheduleServices.set(SERVICE_PUB_2_ID, {
      id: SERVICE_PUB_2_ID,
      churchId: CHURCH_A_ID,
      scheduleId: SCHEDULE_PUBLISHED_ID,
      title: 'Culto Domingo 17/05',
      serviceDate: new Date('2026-05-17T00:00:00.000Z'),
      startTime: '19:00',
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.scheduleServices.set(SERVICE_COLLECTING_ID, {
      id: SERVICE_COLLECTING_ID,
      churchId: CHURCH_A_ID,
      scheduleId: SCHEDULE_COLLECTING_ID,
      title: 'Culto Domingo 07/06',
      serviceDate: new Date('2026-06-07T00:00:00.000Z'),
      startTime: '19:00',
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.scheduleServices.set(CHURCH_B_SERVICE_ID, {
      id: CHURCH_B_SERVICE_ID,
      churchId: CHURCH_B_ID,
      scheduleId: CHURCH_B_SCHEDULE_ID,
      title: 'Culto Igreja B',
      serviceDate: new Date('2026-05-03T00:00:00.000Z'),
      startTime: '18:00',
      notes: null,
      createdAt: now,
      updatedAt: now,
    });

    this.serviceAssignments.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      serviceId: SERVICE_PUB_1_ID,
      functionId: FN_MINISTER_ID,
      teamMemberId: TEAM_MINISTER_A_ID,
      createdAt: now,
      updatedAt: now,
    });
    this.serviceAssignments.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      serviceId: SERVICE_PUB_2_ID,
      functionId: FN_MINISTER_ID,
      teamMemberId: TEAM_MINISTER_B_ID,
      createdAt: now,
      updatedAt: now,
    });
    this.serviceAssignments.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      serviceId: SERVICE_COLLECTING_ID,
      functionId: FN_MINISTER_ID,
      teamMemberId: TEAM_MINISTER_A_ID,
      createdAt: now,
      updatedAt: now,
    });

    this.songTags.set(CHURCH_B_TAG_ID, {
      id: CHURCH_B_TAG_ID,
      churchId: CHURCH_B_ID,
      name: 'Tag Igreja B',
      slug: 'tag-igreja-b',
      createdAt: now,
      updatedAt: now,
    });
    this.songs.set(CHURCH_B_SONG_ID, {
      id: CHURCH_B_SONG_ID,
      churchId: CHURCH_B_ID,
      title: 'Música Igreja B',
      artist: null,
      openingLine: null,
      defaultKey: 'C',
      frequentKeys: ['C'],
      chordChartUrl: null,
      referenceUrl: null,
      lyrics: null,
      notes: null,
      isActive: true,
      createdByUserId: CHURCH_B_USER_ID,
      createdAt: now,
      updatedAt: now,
    });
  }

  async $transaction<T>(callback: (tx: this) => Promise<T>): Promise<T> {
    return callback(this);
  }

  church = {
    findFirst: async () => [...this.churches.values()][0] ?? null,
    findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
      if (where.id) return this.churches.get(where.id) ?? null;
      if (where.slug) {
        return [...this.churches.values()].find((c) => c.slug === where.slug) ?? null;
      }
      return null;
    },
  };

  user = {
    findUnique: async ({
      where,
    }: {
      where: { authUserId?: string; email?: string; id?: string };
    }) => {
      if (where.id) return this.users.get(where.id) ?? null;
      if (where.authUserId) {
        return [...this.users.values()].find((u) => u.authUserId === where.authUserId) ?? null;
      }
      if (where.email) {
        return (
          [...this.users.values()].find(
            (u) => normalizeEmail(u.email) === normalizeEmail(where.email!),
          ) ?? null
        );
      }
      return null;
    },
    findFirst: async ({ where }: { where: { email?: string } }) => {
      for (const u of this.users.values()) {
        if (where.email && normalizeEmail(u.email) === normalizeEmail(where.email)) return u;
      }
      return null;
    },
    create: async ({
      data,
    }: {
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
        authUserId: data.authUserId ?? null,
        email: data.email,
        name: data.name,
        avatarUrl: data.avatarUrl ?? null,
        isActive: data.isActive ?? true,
      };
      this.users.set(created.id, created);
      return created;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<StoredUser> }) => {
      const existing = this.users.get(where.id)!;
      const updated = { ...existing, ...data };
      this.users.set(existing.id, updated);
      return updated;
    },
  };

  churchMembership = {
    findUnique: async ({
      where,
      include,
    }: {
      where: { churchId_userId: { churchId: string; userId: string } };
      include?: { user?: boolean; church?: boolean };
    }) => {
      const key = `${where.churchId_userId.churchId}:${where.churchId_userId.userId}`;
      const membership = this.memberships.get(key);
      if (!membership) return null;
      return {
        ...membership,
        ...(include?.user ? { user: this.users.get(membership.userId) } : {}),
        ...(include?.church ? { church: this.churches.get(membership.churchId) } : {}),
      };
    },
    upsert: async ({
      where,
      create,
    }: {
      where: { churchId_userId: { churchId: string; userId: string } };
      create: { churchId: string; userId: string; role: PrismaChurchRole };
    }) => {
      const key = `${where.churchId_userId.churchId}:${where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (existing) return existing;
      const created: StoredMembership = {
        id: randomUUID(),
        churchId: create.churchId,
        userId: create.userId,
        role: create.role,
      };
      this.memberships.set(key, created);
      return created;
    },
    findMany: async ({
      where,
      include,
    }: {
      where: { userId: string };
      include?: { church?: boolean };
    }) =>
      [...this.memberships.values()]
        .filter((m) => m.userId === where.userId)
        .map((m) => ({
          ...m,
          ...(include?.church ? { church: this.churches.get(m.churchId) } : {}),
        })),
  };

  person = {
    findFirst: async ({
      where,
    }: {
      where: { churchId: string; userId?: string; id?: string; isActive?: boolean };
    }) => {
      for (const p of this.people.values()) {
        if (p.churchId !== where.churchId) continue;
        if (where.userId !== undefined && p.userId !== where.userId) continue;
        if (where.id !== undefined && p.id !== where.id) continue;
        if (where.isActive !== undefined && p.isActive !== where.isActive) continue;
        return p;
      }
      return null;
    },
    findUnique: async (args: {
      where: {
        id?: string;
        churchId_userId?: { churchId: string; userId: string };
        churchId_email?: { churchId: string; email: string };
      };
    }) => {
      if (args.where.id) return this.people.get(args.where.id) ?? null;
      if (args.where.churchId_userId) {
        return (
          [...this.people.values()].find(
            (p) =>
              p.churchId === args.where.churchId_userId?.churchId &&
              p.userId === args.where.churchId_userId.userId,
          ) ?? null
        );
      }
      if (args.where.churchId_email) {
        return (
          [...this.people.values()].find(
            (p) =>
              p.churchId === args.where.churchId_email?.churchId &&
              p.email === args.where.churchId_email.email,
          ) ?? null
        );
      }
      return null;
    },
  };

  worshipTeamMember = {
    findUnique: async (args: {
      where: { id?: string; churchId_personId?: { churchId: string; personId: string } };
    }) => {
      if (args.where.id) return this.worshipTeamMembers.get(args.where.id) ?? null;
      if (args.where.churchId_personId) {
        return (
          [...this.worshipTeamMembers.values()].find(
            (m) =>
              m.churchId === args.where.churchId_personId?.churchId &&
              m.personId === args.where.churchId_personId.personId,
          ) ?? null
        );
      }
      return null;
    },
    findFirst: async ({
      where,
      include,
    }: {
      where: { churchId: string; personId?: string; id?: string };
      include?: { person?: unknown };
    }) => {
      for (const m of this.worshipTeamMembers.values()) {
        if (m.churchId !== where.churchId) continue;
        if (where.personId !== undefined && m.personId !== where.personId) continue;
        if (where.id !== undefined && m.id !== where.id) continue;
        return {
          ...m,
          ...(include?.person ? { person: this.people.get(m.personId) } : {}),
        };
      }
      return null;
    },
  };

  worshipScheduleService = {
    findFirst: async ({
      where,
      include,
    }: {
      where: { id: string; churchId: string };
      include?: { schedule?: boolean; assignments?: { where?: unknown; include?: unknown } };
    }) => {
      const svc = this.scheduleServices.get(where.id);
      if (!svc || svc.churchId !== where.churchId) return null;
      return this.decorateServiceForRepertoire(svc, include);
    },
    findMany: async ({
      where,
      include,
    }: {
      where: {
        churchId: string;
        schedule?: { year?: number; month?: number };
      };
      include?: { schedule?: boolean; assignments?: unknown };
    }) => {
      return [...this.scheduleServices.values()]
        .filter((svc) => {
          if (svc.churchId !== where.churchId) return false;
          if (where.schedule) {
            const sch = this.schedules.get(svc.scheduleId);
            if (!sch) return false;
            if (where.schedule.year !== undefined && sch.year !== where.schedule.year) return false;
            if (where.schedule.month !== undefined && sch.month !== where.schedule.month)
              return false;
          }
          return true;
        })
        .sort(
          (a, b) =>
            a.serviceDate.getTime() - b.serviceDate.getTime() ||
            a.startTime.localeCompare(b.startTime) ||
            a.id.localeCompare(b.id),
        )
        .map((svc) => this.decorateServiceForRepertoire(svc, include));
    },
  };

  worshipServiceAssignment = {
    count: async ({
      where,
    }: {
      where: {
        churchId: string;
        serviceId: string;
        teamMemberId: string;
        function?: { category?: PrismaWorshipFunctionCategory };
      };
    }) => {
      let count = 0;
      for (const a of this.serviceAssignments.values()) {
        if (a.churchId !== where.churchId) continue;
        if (a.serviceId !== where.serviceId) continue;
        if (a.teamMemberId !== where.teamMemberId) continue;
        if (where.function?.category) {
          const fn = this.worshipFunctions.get(a.functionId);
          if (!fn || fn.category !== where.function.category) continue;
        }
        count += 1;
      }
      return count;
    },
  };

  private countActiveAssignmentsForTag(tagId: string): number {
    return [...this.songTagAssignments.values()].filter(
      (a) => a.tagId === tagId && (this.songs.get(a.songId)?.isActive ?? false),
    ).length;
  }

  worshipSongTag = {
    findMany: async ({
      where,
      include,
    }: {
      where: { churchId: string; id?: { in: string[] } };
      include?: { assignments?: unknown; _count?: unknown };
    }) => {
      return [...this.songTags.values()]
        .filter((tag) => {
          if (tag.churchId !== where.churchId) return false;
          if (where.id?.in && !where.id.in.includes(tag.id)) return false;
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((tag) => ({
          ...tag,
          ...(include?.assignments
            ? {
                assignments: [...this.songTagAssignments.values()]
                  .filter((a) => a.tagId === tag.id)
                  .map((a) => ({
                    song: {
                      isActive: this.songs.get(a.songId)?.isActive ?? false,
                    },
                  })),
              }
            : {}),
          ...(include?._count
            ? {
                _count: {
                  assignments: this.countActiveAssignmentsForTag(tag.id),
                },
              }
            : {}),
        }));
    },
    findFirst: async ({ where }: { where: { id: string; churchId: string } }) => {
      const tag = this.songTags.get(where.id);
      return tag && tag.churchId === where.churchId ? tag : null;
    },
    createMany: async ({
      data,
    }: {
      data: Array<{ churchId: string; name: string; slug: string }>;
    }) => {
      let count = 0;
      const now = new Date();
      for (const entry of data) {
        const dup = [...this.songTags.values()].some(
          (t) => t.churchId === entry.churchId && t.slug === entry.slug,
        );
        if (dup) continue;
        const id = randomUUID();
        this.songTags.set(id, {
          id,
          churchId: entry.churchId,
          name: entry.name,
          slug: entry.slug,
          createdAt: now,
          updatedAt: now,
        });
        count += 1;
      }
      return { count };
    },
    create: async ({
      data,
      include,
    }: {
      data: { churchId: string; name: string; slug: string };
      include?: { assignments?: unknown; _count?: unknown };
    }) => {
      const dup = [...this.songTags.values()].some(
        (t) => t.churchId === data.churchId && t.slug === data.slug,
      );
      if (dup) throw createP2002();
      const now = new Date();
      const created: StoredSongTag = {
        id: randomUUID(),
        churchId: data.churchId,
        name: data.name,
        slug: data.slug,
        createdAt: now,
        updatedAt: now,
      };
      this.songTags.set(created.id, created);
      return {
        ...created,
        ...(include?.assignments ? { assignments: [] } : {}),
        ...(include?._count ? { _count: { assignments: 0 } } : {}),
      };
    },
    update: async ({
      where,
      data,
      include,
    }: {
      where: { id: string };
      data: { name: string; slug: string };
      include?: { assignments?: unknown; _count?: unknown };
    }) => {
      const existing = this.songTags.get(where.id)!;
      const dup = [...this.songTags.values()].some(
        (t) => t.id !== existing.id && t.churchId === existing.churchId && t.slug === data.slug,
      );
      if (dup) throw createP2002();
      const updated: StoredSongTag = {
        ...existing,
        name: data.name,
        slug: data.slug,
        updatedAt: new Date(),
      };
      this.songTags.set(updated.id, updated);
      return {
        ...updated,
        ...(include?.assignments
          ? {
              assignments: [...this.songTagAssignments.values()]
                .filter((a) => a.tagId === updated.id)
                .map((a) => ({
                  song: { isActive: this.songs.get(a.songId)?.isActive ?? false },
                })),
            }
          : {}),
        ...(include?._count
          ? {
              _count: {
                assignments: this.countActiveAssignmentsForTag(updated.id),
              },
            }
          : {}),
      };
    },
    delete: async ({ where }: { where: { id: string } }) => {
      this.songTags.delete(where.id);
      for (const [key, a] of this.songTagAssignments.entries()) {
        if (a.tagId === where.id) {
          this.songTagAssignments.delete(key);
        }
      }
      return { id: where.id };
    },
  };

  worshipSong = {
    findMany: async ({
      where,
    }: {
      where: {
        churchId: string;
        id?: { in: string[] };
        isActive?: boolean;
        tagAssignments?: { some: { tagId: string } };
        AND?: Array<{
          OR?: Array<Record<string, unknown>>;
        }>;
      };
    }) => {
      return [...this.songs.values()]
        .filter((song) => {
          if (song.churchId !== where.churchId) return false;
          if (where.id?.in && !where.id.in.includes(song.id)) return false;
          if (where.isActive !== undefined && song.isActive !== where.isActive) return false;
          if (where.tagAssignments?.some?.tagId) {
            const hasTag = [...this.songTagAssignments.values()].some(
              (a) => a.songId === song.id && a.tagId === where.tagAssignments!.some.tagId,
            );
            if (!hasTag) return false;
          }
          if (where.AND) {
            for (const clause of where.AND) {
              if (clause.OR) {
                const matched = clause.OR.some((cond) => {
                  if ('title' in cond) {
                    const needle = (
                      (cond.title as { contains: string }).contains ?? ''
                    ).toLowerCase();
                    return song.title.toLowerCase().includes(needle);
                  }
                  if ('artist' in cond) {
                    const needle = (
                      (cond.artist as { contains: string }).contains ?? ''
                    ).toLowerCase();
                    return (song.artist ?? '').toLowerCase().includes(needle);
                  }
                  if ('openingLine' in cond) {
                    const needle = (
                      (cond.openingLine as { contains: string }).contains ?? ''
                    ).toLowerCase();
                    return (song.openingLine ?? '').toLowerCase().includes(needle);
                  }
                  if ('defaultKey' in cond) {
                    return song.defaultKey === cond.defaultKey;
                  }
                  if ('frequentKeys' in cond) {
                    const key = (cond.frequentKeys as { has: string }).has;
                    return song.frequentKeys.includes(key);
                  }
                  return false;
                });
                if (!matched) return false;
              }
            }
          }
          return true;
        })
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR') || a.id.localeCompare(b.id))
        .map((song) => this.decorateSong(song));
    },
    findFirst: async ({
      where,
      include,
    }: {
      where: { id: string; churchId: string };
      include?: unknown;
    }) => {
      const song = this.songs.get(where.id);
      if (!song || song.churchId !== where.churchId) return null;
      return include ? this.decorateSong(song) : song;
    },
    create: async ({
      data,
    }: {
      data: Omit<StoredSong, 'id' | 'isActive' | 'createdAt' | 'updatedAt'>;
    }) => {
      const now = new Date();
      const created: StoredSong = {
        ...data,
        id: randomUUID(),
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      this.songs.set(created.id, created);
      return created;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<StoredSong> }) => {
      const existing = this.songs.get(where.id)!;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.songs.set(updated.id, updated);
      return updated;
    },
  };

  worshipSongTagAssignment = {
    createMany: async ({
      data,
    }: {
      data: Array<{ churchId: string; songId: string; tagId: string }>;
    }) => {
      const now = new Date();
      for (const item of data) {
        const id = randomUUID();
        this.songTagAssignments.set(id, { id, ...item, createdAt: now });
      }
      return { count: data.length };
    },
    deleteMany: async ({ where }: { where: { churchId: string; songId: string } }) => {
      let count = 0;
      for (const [id, item] of this.songTagAssignments.entries()) {
        if (item.churchId === where.churchId && item.songId === where.songId) {
          this.songTagAssignments.delete(id);
          count += 1;
        }
      }
      return { count };
    },
  };

  worshipSongMinisterKey = {
    upsert: async ({
      where,
      update,
      create,
    }: {
      where: {
        songId_ministerTeamMemberId: { songId: string; ministerTeamMemberId: string };
      };
      update: { preferredKey: string; lastUsedServiceDate: Date };
      create: {
        churchId: string;
        songId: string;
        ministerTeamMemberId: string;
        preferredKey: string;
        lastUsedServiceDate: Date;
      };
    }) => {
      const existing = [...this.songMinisterKeys.values()].find(
        (entry) =>
          entry.songId === where.songId_ministerTeamMemberId.songId &&
          entry.ministerTeamMemberId === where.songId_ministerTeamMemberId.ministerTeamMemberId,
      );
      if (existing) {
        const updated: StoredSongMinisterKey = {
          ...existing,
          preferredKey: update.preferredKey,
          lastUsedServiceDate: update.lastUsedServiceDate,
          updatedAt: new Date(),
        };
        this.songMinisterKeys.set(updated.id, updated);
        return updated;
      }
      const now = new Date();
      const created: StoredSongMinisterKey = {
        id: randomUUID(),
        ...create,
        createdAt: now,
        updatedAt: now,
      };
      this.songMinisterKeys.set(created.id, created);
      return created;
    },
  };

  worshipServiceRepertoireItem = {
    findMany: async ({
      where,
      orderBy,
    }: {
      where: {
        churchId: string;
        serviceId?: string | { in?: string[]; not?: string };
        service?: {
          serviceDate?: { gte: Date; lte: Date };
          schedule?: { status: PrismaWorshipScheduleStatus };
        };
      };
      orderBy?: Array<{ position?: 'asc' | 'desc' }>;
    }) => {
      const rows = [...this.repertoireItems.values()].filter((item) => {
        if (item.churchId !== where.churchId) return false;
        if (typeof where.serviceId === 'string' && item.serviceId !== where.serviceId) return false;
        if (typeof where.serviceId === 'object') {
          if (where.serviceId.in && !where.serviceId.in.includes(item.serviceId)) return false;
          if (where.serviceId.not && item.serviceId === where.serviceId.not) return false;
        }
        if (where.service) {
          const svc = this.scheduleServices.get(item.serviceId);
          if (!svc) return false;
          if (where.service.serviceDate) {
            const t = svc.serviceDate.getTime();
            if (
              t < where.service.serviceDate.gte.getTime() ||
              t > where.service.serviceDate.lte.getTime()
            ) {
              return false;
            }
          }
          if (where.service.schedule?.status) {
            const sch = this.schedules.get(svc.scheduleId);
            if (!sch || sch.status !== where.service.schedule.status) return false;
          }
        }
        return true;
      });

      const desc = orderBy?.[0]?.position === 'desc';
      rows.sort((a, b) => (desc ? b.position - a.position : a.position - b.position));

      return rows.map((item) => this.decorateRepertoireItem(item));
    },
    findFirst: async ({
      where,
    }: {
      where: { id: string; churchId: string; serviceId: string };
    }) => {
      const item = this.repertoireItems.get(where.id);
      if (!item || item.churchId !== where.churchId || item.serviceId !== where.serviceId) {
        return null;
      }
      return item;
    },
    create: async ({
      data,
    }: {
      data: Omit<StoredServiceRepertoireItem, 'id' | 'createdAt' | 'updatedAt'>;
    }) => {
      const dup = [...this.repertoireItems.values()].some(
        (item) => item.serviceId === data.serviceId && item.songId === data.songId,
      );
      if (dup) throw createP2002();
      const now = new Date();
      const created: StoredServiceRepertoireItem = {
        ...data,
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
      };
      this.repertoireItems.set(created.id, created);
      return created;
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<StoredServiceRepertoireItem>;
    }) => {
      const existing = this.repertoireItems.get(where.id)!;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.repertoireItems.set(updated.id, updated);
      return updated;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      this.repertoireItems.delete(where.id);
      return { id: where.id };
    },
  };

  private decorateServiceForRepertoire(
    svc: StoredScheduleService,
    include?: { schedule?: boolean; assignments?: unknown },
  ) {
    const schedule = this.schedules.get(svc.scheduleId)!;
    const ministerAssignments = [...this.serviceAssignments.values()]
      .filter((a) => {
        if (a.serviceId !== svc.id) return false;
        const fn = this.worshipFunctions.get(a.functionId);
        return fn?.category === PrismaWorshipFunctionCategory.MINISTER;
      })
      .map((a) => {
        const tm = this.worshipTeamMembers.get(a.teamMemberId)!;
        const person = this.people.get(tm.personId)!;
        return {
          ...a,
          teamMember: {
            id: tm.id,
            personId: tm.personId,
            person: {
              fullName: person.fullName,
              displayName: person.displayName,
            },
          },
        };
      });

    return {
      ...svc,
      ...(include?.schedule ? { schedule } : {}),
      ...(include?.assignments ? { assignments: ministerAssignments } : {}),
    };
  }

  private decorateSong(song: StoredSong) {
    const tagAssignments = [...this.songTagAssignments.values()]
      .filter((a) => a.songId === song.id)
      .map((a) => ({ tag: this.songTags.get(a.tagId)! }))
      .filter((entry) => Boolean(entry.tag));

    const ministerKeys = [...this.songMinisterKeys.values()]
      .filter((entry) => entry.songId === song.id)
      .map((entry) => {
        const tm = this.worshipTeamMembers.get(entry.ministerTeamMemberId)!;
        const person = this.people.get(tm.personId)!;
        return {
          ...entry,
          ministerTeamMember: {
            id: tm.id,
            person: {
              fullName: person.fullName,
              displayName: person.displayName,
            },
          },
        };
      });

    return {
      ...song,
      tagAssignments,
      ministerKeys,
    };
  }

  private decorateRepertoireItem(item: StoredServiceRepertoireItem) {
    const song = this.songs.get(item.songId)!;
    const svc = this.scheduleServices.get(item.serviceId)!;
    const tm = item.ministerTeamMemberId
      ? this.worshipTeamMembers.get(item.ministerTeamMemberId)
      : null;
    const person = tm ? this.people.get(tm.personId) : null;

    return {
      ...item,
      service: {
        id: svc.id,
        title: svc.title,
        serviceDate: svc.serviceDate,
        startTime: svc.startTime,
      },
      song: this.decorateSong(song),
      ministerTeamMember:
        tm && person
          ? {
              id: tm.id,
              person: {
                fullName: person.fullName,
                displayName: person.displayName,
              },
            }
          : null,
    };
  }
}

class StubAuthTokenVerifier implements AuthTokenVerifier {
  private readonly tokens: Record<string, VerifiedAuthToken> = {
    'token-leader': {
      subject: 'sub-leader',
      email: normalizeEmail('lider@igreja.com'),
      emailVerified: true,
      name: 'Carlos Líder',
    },
    'token-minister-a': {
      subject: 'sub-minister-a',
      email: normalizeEmail('ana@igreja.com'),
      emailVerified: true,
      name: 'Ana Ministra',
    },
    'token-minister-b': {
      subject: 'sub-minister-b',
      email: normalizeEmail('bruno@igreja.com'),
      emailVerified: true,
      name: 'Bruno Ministro',
    },
    'token-member': {
      subject: 'sub-member',
      email: normalizeEmail('lucas@igreja.com'),
      emailVerified: true,
      name: 'Lucas Violão',
    },
    'token-outsider': {
      subject: 'sub-outsider',
      email: normalizeEmail('fora@igreja.com'),
      emailVerified: true,
      name: 'Membro Fora',
    },
  };

  async verify(token: string): Promise<VerifiedAuthToken> {
    const match = this.tokens[token];
    if (!match) {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED);
    }
    return match;
  }
}

describe('WorshipRepertoireModule E2E', () => {
  let app: INestApplication;
  let prisma: InMemoryRepertoirePrismaService;

  beforeAll(async () => {
    prisma = new InMemoryRepertoirePrismaService();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useValue(new StubAuthTokenVerifier())
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) => {
          const testConfig: Record<string, string | number> = {
            NODE_ENV: 'test',
            PORT: 3001,
            API_PREFIX: 'api/v1',
            DATABASE_URL: 'postgresql://postgres:test@localhost:5432/postgres',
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
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    prisma.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers worship-repertoire routes in Swagger OpenAPI document', () => {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Comuniva API').setVersion('1.0').addBearerAuth().build(),
    );
    expect(doc.paths['/api/v1/worship-repertoire/tags/seed-defaults']).toBeDefined();
    expect(doc.paths['/api/v1/worship-repertoire/songs']).toBeDefined();
    expect(
      doc.paths['/api/v1/worship-repertoire/services/{serviceId}/items/reorder'],
    ).toBeDefined();
  });

  it('executes complete catalog, RBAC, COLLECTING/PUBLISHED privacy, key memory, 30d repetition and multi-church isolation', async () => {
    // 0. Outsider receives 403 across all repertoire endpoints
    await request(app.getHttpServer())
      .get('/api/v1/worship-repertoire/songs')
      .set('Authorization', 'Bearer token-outsider')
      .expect(403);

    // 1. Leader seeds 6 default tags idempotently (even with ChurchRole.MEMBER global)
    const seed1 = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/tags/seed-defaults')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(seed1.body.createdCount).toBe(6);
    expect(seed1.body.data).toHaveLength(6);

    const seed2 = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/tags/seed-defaults')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(seed2.body.createdCount).toBe(0);

    const santaCeiaTagId = (seed1.body.data as Array<{ id: string; slug: string }>).find(
      (t) => t.slug === 'santa-ceia',
    )!.id;

    // 2. Minister A creates a new tag and 2 songs (with openingLine), but CANNOT seed-defaults, update/delete tags, or archive songs
    await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/tags/seed-defaults')
      .set('Authorization', 'Bearer token-minister-a')
      .expect(403);

    const customTagRes = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/tags')
      .set('Authorization', 'Bearer token-minister-a')
      .send({ name: 'Páscoa' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/worship-repertoire/tags/${customTagRes.body.id}`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ name: 'Ressurreição' })
      .expect(403);

    const song1Res = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/songs')
      .set('Authorization', 'Bearer token-minister-a')
      .send({
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        openingLine: 'Você é bem-vindo aqui',
        defaultKey: 'G',
        frequentKeys: ['G', 'A'],
        chordChartUrl: 'https://docs.google.com/cifra-1',
        referenceUrl: 'https://youtube.com/watch?v=1',
        lyrics: 'Você é bem-vindo aqui\nA casa é Sua',
        tagIds: [santaCeiaTagId, customTagRes.body.id],
      })
      .expect(201);

    const song2Res = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/songs')
      .set('Authorization', 'Bearer token-minister-a')
      .send({
        title: 'Santo Pra Sempre',
        openingLine: 'As muitas gerações rendidas em louvor',
        defaultKey: 'D',
        frequentKeys: ['D', 'E'],
      })
      .expect(201);

    // Search by openingLine finds song2
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/worship-repertoire/songs?search=gerações')
      .set('Authorization', 'Bearer token-member')
      .expect(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].id).toBe(song2Res.body.id);

    // Minister A cannot archive song; Leader can archive & reactivate
    await request(app.getHttpServer())
      .patch(`/api/v1/worship-repertoire/songs/${song1Res.body.id}`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ isActive: false })
      .expect(403);

    // 3. COLLECTING service is hidden/blocked for non-managers, visible for Leader
    const ministerServicesRes = await request(app.getHttpServer())
      .get('/api/v1/worship-repertoire/services')
      .set('Authorization', 'Bearer token-minister-a')
      .expect(200);
    expect(
      (ministerServicesRes.body.data as Array<{ serviceId: string }>).map((s) => s.serviceId),
    ).toEqual([SERVICE_PUB_1_ID, SERVICE_PUB_2_ID]);

    await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/services/${SERVICE_COLLECTING_ID}`)
      .set('Authorization', 'Bearer token-minister-a')
      .expect(403);

    const leaderServicesRes = await request(app.getHttpServer())
      .get('/api/v1/worship-repertoire/services')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(leaderServicesRes.body.data).toHaveLength(3);

    // 4. Minister A edits own published service (03/05), adds 2 songs (key A memorized for Minister A), reorders, and cannot edit Minister B's service (17/05)
    await request(app.getHttpServer())
      .post(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ songId: song1Res.body.id, musicalKey: 'A', notes: 'Começar violão' })
      .expect(201);

    const addedSecondRes = await request(app.getHttpServer())
      .post(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ songId: song2Res.body.id, musicalKey: 'E' })
      .expect(201);

    expect(addedSecondRes.body.items).toHaveLength(2);
    const [firstItem, secondItem] = addedSecondRes.body.items as Array<{ id: string }>;

    const reorderedRes = await request(app.getHttpServer())
      .put(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items/reorder`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ itemIds: [secondItem!.id, firstItem!.id] })
      .expect(200);
    expect(reorderedRes.body.items[0].songId).toBe(song2Res.body.id);
    expect(reorderedRes.body.items[0].position).toBe(1);

    // Minister A blocked from editing Minister B's service
    await request(app.getHttpServer())
      .post(`/api/v1/worship-repertoire/services/${SERVICE_PUB_2_ID}/items`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ songId: song1Res.body.id, musicalKey: 'G' })
      .expect(403);

    // 5. Minister B adds song1 in G to service 17/05 -> non-blocking 30-day repetition alert triggers (-14 days) and BOTH minister key memories are stored independently
    const ministerBAddRes = await request(app.getHttpServer())
      .post(`/api/v1/worship-repertoire/services/${SERVICE_PUB_2_ID}/items`)
      .set('Authorization', 'Bearer token-minister-b')
      .send({ songId: song1Res.body.id, musicalKey: 'G' })
      .expect(201);

    expect(ministerBAddRes.body.items[0].recentRepetitions).toHaveLength(1);
    expect(ministerBAddRes.body.items[0].recentRepetitions[0]).toMatchObject({
      serviceId: SERVICE_PUB_1_ID,
      daysDiff: -14,
      direction: 'PAST',
    });

    const songDetailRes = await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/songs/${song1Res.body.id}`)
      .set('Authorization', 'Bearer token-member')
      .expect(200);
    expect(songDetailRes.body.ministerKeys).toHaveLength(2);
    expect(
      (
        songDetailRes.body.ministerKeys as Array<{
          ministerTeamMemberId: string;
          preferredKey: string;
        }>
      ).find((m) => m.ministerTeamMemberId === TEAM_MINISTER_A_ID)?.preferredKey,
    ).toBe('A');
    expect(
      (
        songDetailRes.body.ministerKeys as Array<{
          ministerTeamMemberId: string;
          preferredKey: string;
        }>
      ).find((m) => m.ministerTeamMemberId === TEAM_MINISTER_B_ID)?.preferredKey,
    ).toBe('G');

    // 6. Common member can view published service repertoire, cannot mutate
    const memberServiceView = await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}`)
      .set('Authorization', 'Bearer token-member')
      .expect(200);
    expect(memberServiceView.body.canEdit).toBe(false);
    expect(memberServiceView.body.items).toHaveLength(2);

    await request(app.getHttpServer())
      .delete(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items/${secondItem!.id}`)
      .set('Authorization', 'Bearer token-member')
      .expect(403);

    // 7. Minister A removes first item -> remaining item renumbered to position 1
    const afterRemoveRes = await request(app.getHttpServer())
      .delete(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items/${secondItem!.id}`)
      .set('Authorization', 'Bearer token-minister-a')
      .expect(200);
    expect(afterRemoveRes.body.items).toHaveLength(1);
    expect(afterRemoveRes.body.items[0].position).toBe(1);

    // 7b. Batch add 2 songs atomically (BL-001) and reject duplicate already in service
    const song3Res = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/songs')
      .set('Authorization', 'Bearer token-minister-a')
      .send({ title: 'Bondade de Deus', defaultKey: 'A' })
      .expect(201);
    const song4Res = await request(app.getHttpServer())
      .post('/api/v1/worship-repertoire/songs')
      .set('Authorization', 'Bearer token-minister-a')
      .send({ title: 'Ousado Amor', defaultKey: 'F#' })
      .expect(201);

    const batchRes = await request(app.getHttpServer())
      .post(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items/batch`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({
        items: [
          { songId: song3Res.body.id, musicalKey: 'G', notes: 'Abertura' },
          { songId: song4Res.body.id, musicalKey: 'E' },
        ],
      })
      .expect(201);
    expect(batchRes.body.items).toHaveLength(3);
    expect(batchRes.body.items[1]).toMatchObject({
      songId: song3Res.body.id,
      position: 2,
      musicalKey: 'G',
      notes: 'Abertura',
    });
    expect(batchRes.body.items[2]).toMatchObject({
      songId: song4Res.body.id,
      position: 3,
      musicalKey: 'E',
    });

    const song3Detail = await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/songs/${song3Res.body.id}`)
      .set('Authorization', 'Bearer token-member')
      .expect(200);
    expect(song3Detail.body.ministerKeys).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ministerTeamMemberId: TEAM_MINISTER_A_ID,
          preferredKey: 'G',
        }),
      ]),
    );

    const song4Detail = await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/songs/${song4Res.body.id}`)
      .set('Authorization', 'Bearer token-member')
      .expect(200);
    expect(song4Detail.body.ministerKeys).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ministerTeamMemberId: TEAM_MINISTER_A_ID,
          preferredKey: 'E',
        }),
      ]),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/worship-repertoire/services/${SERVICE_PUB_1_ID}/items/batch`)
      .set('Authorization', 'Bearer token-minister-a')
      .send({ items: [{ songId: song3Res.body.id, musicalKey: 'A' }] })
      .expect(409);

    // 8. Multi-church isolation (Church B resources return 404)
    await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/songs/${CHURCH_B_SONG_ID}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/worship-repertoire/services/${CHURCH_B_SERVICE_ID}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/worship-repertoire/tags/${CHURCH_B_TAG_ID}`)
      .set('Authorization', 'Bearer token-leader')
      .expect(404);
  });
});
