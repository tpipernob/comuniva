import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import {
  ErrorCode,
  ScheduleSlotSource,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSlotGender,
  normalizeEmail,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  Prisma,
  WorshipConstraintSeverity as PrismaWorshipConstraintSeverity,
  WorshipConstraintType as PrismaWorshipConstraintType,
  WorshipFunctionCategory as PrismaWorshipFunctionCategory,
  WorshipPairMode as PrismaWorshipPairMode,
  WorshipScheduleStatus as PrismaWorshipScheduleStatus,
  WorshipSkillPriority as PrismaWorshipSkillPriority,
  WorshipSlotGender as PrismaWorshipSlotGender,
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

interface StoredWorshipMemberSkill {
  id: string;
  churchId: string;
  teamMemberId: string;
  functionId: string;
  priority: PrismaWorshipSkillPriority;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredWorshipAllowedCombination {
  id: string;
  churchId: string;
  teamMemberId: string;
  functionAId: string;
  functionBId: string;
  createdAt: Date;
}

interface StoredDefaultSlot {
  id: string;
  churchId: string;
  functionId: string;
  vocalGender: PrismaWorshipSlotGender;
  requiredCount: number;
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

interface StoredServiceSlot {
  id: string;
  churchId: string;
  serviceId: string;
  functionId: string;
  vocalGender: PrismaWorshipSlotGender;
  requiredCount: number;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredScheduleConstraint {
  id: string;
  churchId: string;
  scheduleId: string;
  teamMemberId: string;
  type: PrismaWorshipConstraintType;
  severity: PrismaWorshipConstraintSeverity;
  serviceId: string | null;
  maxServices: number | null;
  targetTeamMemberId: string | null;
  pairMode: PrismaWorshipPairMode | null;
  reason: string | null;
  createdByUserId: string | null;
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

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

const WORSHIP_LEADER_USER_ID = '550e8400-e29b-41d4-a716-446655440011';
const WORSHIP_MEMBER_USER_ID = '550e8400-e29b-41d4-a716-446655440012';
const OUTSIDER_USER_ID = '550e8400-e29b-41d4-a716-446655440013';
const CHURCH_B_USER_ID = '550e8400-e29b-41d4-a716-446655440091';

const PERSON_LEADER_ID = '550e8400-e29b-41d4-a716-446655440021';
const PERSON_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440022';
const PERSON_VOCAL_F_ID = '550e8400-e29b-41d4-a716-446655440023';
const PERSON_OUTSIDER_ID = '550e8400-e29b-41d4-a716-446655440024';
const CHURCH_B_PERSON_ID = '550e8400-e29b-41d4-a716-446655440092';

const FN_MINISTER_ID = '550e8400-e29b-41d4-a716-446655440301';
const FN_VOCAL_ID = '550e8400-e29b-41d4-a716-446655440302';
const FN_GUITAR_ID = '550e8400-e29b-41d4-a716-446655440303';
const CHURCH_B_FN_ID = '550e8400-e29b-41d4-a716-446655440399';

const MEMBER_LEADER_ID = '550e8400-e29b-41d4-a716-446655440401';
const MEMBER_GUITAR_ID = '550e8400-e29b-41d4-a716-446655440402';
const MEMBER_VOCAL_F_ID = '550e8400-e29b-41d4-a716-446655440403';
const CHURCH_B_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440499';
const CHURCH_B_SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440599';
const CHURCH_B_SERVICE_ID = '550e8400-e29b-41d4-a716-446655440699';

function createP2002(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.6.0',
  });
}

class InMemorySchedulingPrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private people = new Map<string, StoredPerson>();
  private worshipFunctions = new Map<string, StoredWorshipFunction>();
  private worshipTeamMembers = new Map<string, StoredWorshipTeamMember>();
  private worshipMemberSkills = new Map<string, StoredWorshipMemberSkill>();
  private worshipAllowedCombinations = new Map<string, StoredWorshipAllowedCombination>();
  private defaultSlots = new Map<string, StoredDefaultSlot>();
  private schedules = new Map<string, StoredSchedule>();
  private scheduleServices = new Map<string, StoredScheduleService>();
  private serviceSlots = new Map<string, StoredServiceSlot>();
  private scheduleConstraints = new Map<string, StoredScheduleConstraint>();
  private serviceAssignments = new Map<string, StoredServiceAssignment>();

  reset(): void {
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.people.clear();
    this.worshipFunctions.clear();
    this.worshipTeamMembers.clear();
    this.worshipMemberSkills.clear();
    this.worshipAllowedCombinations.clear();
    this.defaultSlots.clear();
    this.schedules.clear();
    this.scheduleServices.clear();
    this.serviceSlots.clear();
    this.scheduleConstraints.clear();
    this.serviceAssignments.clear();

    const now = new Date('2026-12-17T17:00:00.000Z');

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
          id: WORSHIP_LEADER_USER_ID,
          authUserId: 'sub-worship-leader',
          email: 'lider.louvor@igreja.com',
          name: 'Carlos Líder',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.MEMBER,
      },
      {
        user: {
          id: WORSHIP_MEMBER_USER_ID,
          authUserId: 'sub-worship-member',
          email: 'membro.louvor@igreja.com',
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
          email: 'admin.b@outra.com',
          name: 'Admin Igreja B',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_B_ID,
        role: PrismaChurchRole.ADMIN,
      },
    ];

    for (const entry of usersToSeed) {
      this.users.set(entry.user.id, entry.user);
      this.memberships.set(`${entry.churchId}:${entry.user.id}`, {
        id: randomUUID(),
        churchId: entry.churchId,
        userId: entry.user.id,
        role: entry.role,
      });
    }

    const peopleToSeed: StoredPerson[] = [
      {
        id: PERSON_LEADER_ID,
        churchId: CHURCH_A_ID,
        userId: WORSHIP_LEADER_USER_ID,
        fullName: 'Carlos Líder',
        displayName: 'Carlão',
        gender: PrismaPersonGender.MALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'lider.louvor@igreja.com',
        phone: null,
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: PERSON_MEMBER_ID,
        churchId: CHURCH_A_ID,
        userId: WORSHIP_MEMBER_USER_ID,
        fullName: 'Lucas Membro',
        displayName: 'Lucas',
        gender: PrismaPersonGender.MALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'membro.louvor@igreja.com',
        phone: null,
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: PERSON_VOCAL_F_ID,
        churchId: CHURCH_A_ID,
        userId: null,
        fullName: 'Ana Vocal',
        displayName: 'Ana',
        gender: PrismaPersonGender.FEMALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: null,
        phone: null,
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: PERSON_OUTSIDER_ID,
        churchId: CHURCH_A_ID,
        userId: OUTSIDER_USER_ID,
        fullName: 'Membro Fora',
        displayName: null,
        gender: PrismaPersonGender.MALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'fora@igreja.com',
        phone: null,
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: CHURCH_B_PERSON_ID,
        churchId: CHURCH_B_ID,
        userId: CHURCH_B_USER_ID,
        fullName: 'Pessoa B',
        displayName: null,
        gender: PrismaPersonGender.FEMALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'admin.b@outra.com',
        phone: null,
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ];
    for (const p of peopleToSeed) {
      this.people.set(p.id, p);
    }

    const functionsToSeed: StoredWorshipFunction[] = [
      {
        id: FN_MINISTER_ID,
        churchId: CHURCH_A_ID,
        name: 'Ministro de Louvor',
        slug: 'ministro-de-louvor',
        category: PrismaWorshipFunctionCategory.MINISTER,
        displayOrder: 10,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: FN_VOCAL_ID,
        churchId: CHURCH_A_ID,
        name: 'Vocal',
        slug: 'vocal',
        category: PrismaWorshipFunctionCategory.VOCAL,
        displayOrder: 20,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: FN_GUITAR_ID,
        churchId: CHURCH_A_ID,
        name: 'Violão',
        slug: 'violao',
        category: PrismaWorshipFunctionCategory.INSTRUMENT,
        displayOrder: 30,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: CHURCH_B_FN_ID,
        churchId: CHURCH_B_ID,
        name: 'Violão',
        slug: 'violao',
        category: PrismaWorshipFunctionCategory.INSTRUMENT,
        displayOrder: 30,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ];
    for (const fn of functionsToSeed) {
      this.worshipFunctions.set(fn.id, fn);
    }

    const membersToSeed: StoredWorshipTeamMember[] = [
      {
        id: MEMBER_LEADER_ID,
        churchId: CHURCH_A_ID,
        personId: PERSON_LEADER_ID,
        role: PrismaWorshipTeamRole.LEADER,
        isActive: true,
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: MEMBER_GUITAR_ID,
        churchId: CHURCH_A_ID,
        personId: PERSON_MEMBER_ID,
        role: PrismaWorshipTeamRole.MEMBER,
        isActive: true,
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: MEMBER_VOCAL_F_ID,
        churchId: CHURCH_A_ID,
        personId: PERSON_VOCAL_F_ID,
        role: PrismaWorshipTeamRole.MEMBER,
        isActive: true,
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: CHURCH_B_MEMBER_ID,
        churchId: CHURCH_B_ID,
        personId: CHURCH_B_PERSON_ID,
        role: PrismaWorshipTeamRole.LEADER,
        isActive: true,
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
    ];
    for (const m of membersToSeed) {
      this.worshipTeamMembers.set(m.id, m);
    }

    const skillsToSeed: Array<{
      churchId: string;
      teamMemberId: string;
      functionId: string;
      priority: PrismaWorshipSkillPriority;
    }> = [
      {
        churchId: CHURCH_A_ID,
        teamMemberId: MEMBER_LEADER_ID,
        functionId: FN_MINISTER_ID,
        priority: PrismaWorshipSkillPriority.PRIMARY,
      },
      {
        churchId: CHURCH_A_ID,
        teamMemberId: MEMBER_GUITAR_ID,
        functionId: FN_GUITAR_ID,
        priority: PrismaWorshipSkillPriority.PRIMARY,
      },
      {
        churchId: CHURCH_A_ID,
        teamMemberId: MEMBER_VOCAL_F_ID,
        functionId: FN_VOCAL_ID,
        priority: PrismaWorshipSkillPriority.PRIMARY,
      },
      {
        churchId: CHURCH_B_ID,
        teamMemberId: CHURCH_B_MEMBER_ID,
        functionId: CHURCH_B_FN_ID,
        priority: PrismaWorshipSkillPriority.PRIMARY,
      },
    ];
    for (const sk of skillsToSeed) {
      const id = randomUUID();
      this.worshipMemberSkills.set(id, { id, ...sk, createdAt: now, updatedAt: now });
    }

    this.schedules.set(CHURCH_B_SCHEDULE_ID, {
      id: CHURCH_B_SCHEDULE_ID,
      churchId: CHURCH_B_ID,
      year: 2026,
      month: 5,
      status: PrismaWorshipScheduleStatus.COLLECTING,
      constraintDeadlineAt: null,
      notes: 'Escala Igreja B',
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    this.scheduleServices.set(CHURCH_B_SERVICE_ID, {
      id: CHURCH_B_SERVICE_ID,
      churchId: CHURCH_B_ID,
      scheduleId: CHURCH_B_SCHEDULE_ID,
      title: 'Culto B',
      serviceDate: new Date(Date.UTC(2026, 4, 3)),
      startTime: '19:00',
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  church = {
    findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
      if (where.id) return this.churches.get(where.id) ?? null;
      if (where.slug) {
        return Array.from(this.churches.values()).find((c) => c.slug === where.slug) ?? null;
      }
      return null;
    },
  };

  user = {
    findUnique: async ({
      where,
    }: {
      where: { authUserId?: string; id?: string; email?: string };
    }) => {
      for (const u of this.users.values()) {
        if (where.authUserId && u.authUserId === where.authUserId) return u;
        if (where.id && u.id === where.id) return u;
        if (where.email && normalizeEmail(u.email) === normalizeEmail(where.email)) return u;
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
      this.users.set(updated.id, updated);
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
    }) => {
      return [...this.memberships.values()]
        .filter((m) => m.userId === where.userId)
        .map((m) => ({
          ...m,
          ...(include?.church ? { church: this.churches.get(m.churchId) } : {}),
        }));
    },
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
          Array.from(this.people.values()).find(
            (p) =>
              p.churchId === args.where.churchId_userId?.churchId &&
              p.userId === args.where.churchId_userId.userId,
          ) ?? null
        );
      }
      if (args.where.churchId_email) {
        return (
          Array.from(this.people.values()).find(
            (p) =>
              p.churchId === args.where.churchId_email?.churchId &&
              p.email === args.where.churchId_email.email,
          ) ?? null
        );
      }
      return null;
    },
  };

  worshipFunction = {
    findMany: async ({
      where,
    }: {
      where: { churchId: string; isActive?: boolean; id?: { in: string[] } };
    }) => {
      return [...this.worshipFunctions.values()]
        .filter((fn) => {
          if (fn.churchId !== where.churchId) return false;
          if (where.isActive !== undefined && fn.isActive !== where.isActive) return false;
          if (where.id?.in && !where.id.in.includes(fn.id)) return false;
          return true;
        })
        .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    },
    findFirst: async ({ where }: { where: { id: string; churchId: string } }) => {
      const fn = this.worshipFunctions.get(where.id);
      return fn && fn.churchId === where.churchId ? fn : null;
    },
  };

  worshipTeamMember = {
    findUnique: async (args: {
      where: { id?: string; churchId_personId?: { churchId: string; personId: string } };
    }) => {
      if (args.where.id) return this.worshipTeamMembers.get(args.where.id) ?? null;
      if (args.where.churchId_personId) {
        return (
          Array.from(this.worshipTeamMembers.values()).find(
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
      where: { churchId: string; personId?: string; id?: string; isActive?: boolean };
      include?: { person?: unknown };
    }) => {
      for (const m of this.worshipTeamMembers.values()) {
        if (m.churchId !== where.churchId) continue;
        if (where.personId !== undefined && m.personId !== where.personId) continue;
        if (where.id !== undefined && m.id !== where.id) continue;
        if (where.isActive !== undefined && m.isActive !== where.isActive) continue;
        return {
          ...m,
          ...(include?.person ? { person: this.people.get(m.personId) } : {}),
        };
      }
      return null;
    },
    findMany: async ({
      where,
    }: {
      where: {
        churchId: string;
        isActive?: boolean;
        id?: { in: string[] };
        person?: { isActive?: boolean };
      };
    }) => {
      return [...this.worshipTeamMembers.values()]
        .filter((m) => {
          if (m.churchId !== where.churchId) return false;
          if (where.isActive !== undefined && m.isActive !== where.isActive) return false;
          if (where.id?.in && !where.id.in.includes(m.id)) return false;
          const person = this.people.get(m.personId);
          if (where.person?.isActive !== undefined && person?.isActive !== where.person.isActive) {
            return false;
          }
          return true;
        })
        .map((m) => ({
          ...m,
          person: this.people.get(m.personId)!,
          skills: [...this.worshipMemberSkills.values()]
            .filter((s) => s.teamMemberId === m.id)
            .map((s) => ({ ...s, function: this.worshipFunctions.get(s.functionId)! })),
          allowedCombinations: [...this.worshipAllowedCombinations.values()]
            .filter((c) => c.teamMemberId === m.id)
            .map((c) => ({
              ...c,
              functionA: this.worshipFunctions.get(c.functionAId)!,
              functionB: this.worshipFunctions.get(c.functionBId)!,
            })),
        }));
    },
  };

  worshipDefaultSlot = {
    findMany: async ({ where }: { where: { churchId: string } }) => {
      return [...this.defaultSlots.values()]
        .filter((s) => s.churchId === where.churchId)
        .map((s) => ({ ...s, function: this.worshipFunctions.get(s.functionId)! }))
        .filter((s) => s.function.isActive)
        .sort((a, b) => a.function.displayOrder - b.function.displayOrder);
    },
    deleteMany: async ({ where }: { where: { churchId: string } }) => {
      let count = 0;
      for (const [id, s] of this.defaultSlots.entries()) {
        if (s.churchId === where.churchId) {
          this.defaultSlots.delete(id);
          count += 1;
        }
      }
      return { count };
    },
    createMany: async ({
      data,
    }: {
      data: Array<{
        churchId: string;
        functionId: string;
        vocalGender: PrismaWorshipSlotGender;
        requiredCount: number;
      }>;
    }) => {
      const now = new Date();
      for (const item of data) {
        const id = randomUUID();
        this.defaultSlots.set(id, { id, ...item, createdAt: now, updatedAt: now });
      }
      return { count: data.length };
    },
  };

  private hydrateService(svc: StoredScheduleService) {
    const slots = [...this.serviceSlots.values()]
      .filter((sl) => sl.serviceId === svc.id)
      .map((sl) => ({ ...sl, function: this.worshipFunctions.get(sl.functionId)! }))
      .sort((a, b) => a.function.displayOrder - b.function.displayOrder);

    const assignments = [...this.serviceAssignments.values()]
      .filter((a) => a.serviceId === svc.id)
      .map((a) => {
        const fn = this.worshipFunctions.get(a.functionId)!;
        const member = this.worshipTeamMembers.get(a.teamMemberId)!;
        const person = this.people.get(member.personId)!;
        return {
          ...a,
          function: fn,
          teamMember: { id: member.id, personId: person.id, person },
        };
      })
      .sort((a, b) => a.function.displayOrder - b.function.displayOrder);

    return { ...svc, slots, assignments };
  }

  private hydrateConstraint(c: StoredScheduleConstraint) {
    const owner = this.worshipTeamMembers.get(c.teamMemberId)!;
    const ownerPerson = this.people.get(owner.personId)!;
    const target = c.targetTeamMemberId
      ? this.worshipTeamMembers.get(c.targetTeamMemberId)
      : undefined;
    const targetPerson = target ? this.people.get(target.personId) : undefined;
    const svc = c.serviceId ? (this.scheduleServices.get(c.serviceId) ?? null) : null;

    return {
      ...c,
      teamMember: { id: owner.id, person: ownerPerson },
      targetTeamMember: target && targetPerson ? { id: target.id, person: targetPerson } : null,
      service: svc,
    };
  }

  worshipSchedule = {
    findMany: async ({ where }: { where: { churchId: string; year?: number } }) => {
      return [...this.schedules.values()]
        .filter(
          (s) =>
            s.churchId === where.churchId && (where.year === undefined || s.year === where.year),
        )
        .sort((a, b) => b.year - a.year || b.month - a.month)
        .map((s) => ({
          ...s,
          services: [...this.scheduleServices.values()]
            .filter((svc) => svc.scheduleId === s.id)
            .map((svc) => this.hydrateService(svc)),
          constraints: [...this.scheduleConstraints.values()]
            .filter((c) => c.scheduleId === s.id)
            .map((c) => this.hydrateConstraint(c)),
        }));
    },
    findFirst: async ({
      where,
      include,
    }: {
      where: { id?: string; churchId: string; year?: number; month?: number };
      include?: unknown;
    }) => {
      for (const s of this.schedules.values()) {
        if (s.churchId !== where.churchId) continue;
        if (where.id !== undefined && s.id !== where.id) continue;
        if (where.year !== undefined && s.year !== where.year) continue;
        if (where.month !== undefined && s.month !== where.month) continue;
        if (!include) return s;
        return {
          ...s,
          services: [...this.scheduleServices.values()]
            .filter((svc) => svc.scheduleId === s.id)
            .sort(
              (a, b) =>
                a.serviceDate.getTime() - b.serviceDate.getTime() ||
                a.startTime.localeCompare(b.startTime),
            )
            .map((svc) => this.hydrateService(svc)),
          constraints: [...this.scheduleConstraints.values()]
            .filter((c) => c.scheduleId === s.id)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .map((c) => this.hydrateConstraint(c)),
        };
      }
      return null;
    },
    create: async ({
      data,
    }: {
      data: {
        churchId: string;
        year: number;
        month: number;
        status: PrismaWorshipScheduleStatus;
        constraintDeadlineAt: Date | null;
        notes: string | null;
      };
    }) => {
      const now = new Date();
      const created: StoredSchedule = {
        id: randomUUID(),
        ...data,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.schedules.set(created.id, created);
      return created;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<StoredSchedule> }) => {
      const existing = this.schedules.get(where.id)!;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.schedules.set(where.id, updated);
      return updated;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      this.schedules.delete(where.id);
      for (const [svcId, svc] of this.scheduleServices.entries()) {
        if (svc.scheduleId === where.id) {
          this.scheduleServices.delete(svcId);
          for (const [slId, sl] of this.serviceSlots.entries()) {
            if (sl.serviceId === svcId) this.serviceSlots.delete(slId);
          }
          for (const [aId, a] of this.serviceAssignments.entries()) {
            if (a.serviceId === svcId) this.serviceAssignments.delete(aId);
          }
        }
      }
      for (const [cId, c] of this.scheduleConstraints.entries()) {
        if (c.scheduleId === where.id) this.scheduleConstraints.delete(cId);
      }
      return { id: where.id };
    },
  };

  worshipScheduleService = {
    findFirst: async ({
      where,
    }: {
      where: { id: string; churchId: string; scheduleId?: string };
    }) => {
      const svc = this.scheduleServices.get(where.id);
      if (!svc || svc.churchId !== where.churchId) return null;
      if (where.scheduleId !== undefined && svc.scheduleId !== where.scheduleId) return null;
      return svc;
    },
    findMany: async ({
      where,
    }: {
      where: { churchId: string; scheduleId?: string; id?: { in: string[] } };
    }) => {
      return [...this.scheduleServices.values()]
        .filter((s) => {
          if (s.churchId !== where.churchId) return false;
          if (where.scheduleId !== undefined && s.scheduleId !== where.scheduleId) return false;
          if (where.id?.in && !where.id.in.includes(s.id)) return false;
          return true;
        })
        .sort(
          (a, b) =>
            a.serviceDate.getTime() - b.serviceDate.getTime() ||
            a.startTime.localeCompare(b.startTime) ||
            a.id.localeCompare(b.id),
        );
    },
    create: async ({
      data,
    }: {
      data: {
        churchId: string;
        scheduleId: string;
        title: string;
        serviceDate: Date;
        startTime: string;
        notes: string | null;
      };
    }) => {
      const now = new Date();
      const created: StoredScheduleService = {
        id: randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      this.scheduleServices.set(created.id, created);
      return created;
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<StoredScheduleService>;
    }) => {
      const existing = this.scheduleServices.get(where.id)!;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.scheduleServices.set(where.id, updated);
      return updated;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      this.scheduleServices.delete(where.id);
      for (const [slId, sl] of this.serviceSlots.entries()) {
        if (sl.serviceId === where.id) this.serviceSlots.delete(slId);
      }
      for (const [aId, a] of this.serviceAssignments.entries()) {
        if (a.serviceId === where.id) this.serviceAssignments.delete(aId);
      }
      for (const [cId, c] of this.scheduleConstraints.entries()) {
        if (c.serviceId === where.id) this.scheduleConstraints.delete(cId);
      }
      return { id: where.id };
    },
  };

  worshipServiceSlot = {
    deleteMany: async ({ where }: { where: { serviceId: string } }) => {
      let count = 0;
      for (const [id, sl] of this.serviceSlots.entries()) {
        if (sl.serviceId === where.serviceId) {
          this.serviceSlots.delete(id);
          count += 1;
        }
      }
      return { count };
    },
    createMany: async ({
      data,
    }: {
      data: Array<{
        churchId: string;
        serviceId: string;
        functionId: string;
        vocalGender: PrismaWorshipSlotGender;
        requiredCount: number;
      }>;
    }) => {
      const now = new Date();
      for (const item of data) {
        const id = randomUUID();
        this.serviceSlots.set(id, { id, ...item, createdAt: now, updatedAt: now });
      }
      return { count: data.length };
    },
  };

  worshipScheduleConstraint = {
    findMany: async ({
      where,
    }: {
      where: {
        churchId: string;
        scheduleId: string;
        teamMemberId?: string;
        type?: PrismaWorshipConstraintType;
        severity?: PrismaWorshipConstraintSeverity;
        serviceId?: string | { in: string[] };
      };
    }) => {
      return [...this.scheduleConstraints.values()]
        .filter((c) => {
          if (c.churchId !== where.churchId || c.scheduleId !== where.scheduleId) return false;
          if (where.teamMemberId && c.teamMemberId !== where.teamMemberId) return false;
          if (where.type && c.type !== where.type) return false;
          if (where.severity && c.severity !== where.severity) return false;
          if (where.serviceId !== undefined) {
            if (typeof where.serviceId === 'string') {
              if (c.serviceId !== where.serviceId) return false;
            } else if (!c.serviceId || !where.serviceId.in.includes(c.serviceId)) {
              return false;
            }
          }
          return true;
        })
        .map((c) => this.hydrateConstraint(c));
    },
    findFirst: async ({
      where,
    }: {
      where: { id: string; churchId: string; scheduleId: string };
    }) => {
      const c = this.scheduleConstraints.get(where.id);
      if (!c || c.churchId !== where.churchId || c.scheduleId !== where.scheduleId) return null;
      return c;
    },
    create: async ({
      data,
    }: {
      data: Omit<StoredScheduleConstraint, 'id' | 'createdAt' | 'updatedAt'>;
    }) => {
      for (const existing of this.scheduleConstraints.values()) {
        if (
          existing.scheduleId !== data.scheduleId ||
          existing.teamMemberId !== data.teamMemberId
        ) {
          continue;
        }
        if (
          data.type === PrismaWorshipConstraintType.UNAVAILABLE_SERVICE &&
          existing.type === data.type &&
          existing.serviceId === data.serviceId
        ) {
          throw createP2002();
        }
        if (
          data.type === PrismaWorshipConstraintType.MAX_SERVICES_PER_MONTH &&
          existing.type === data.type
        ) {
          throw createP2002();
        }
        if (
          data.type === PrismaWorshipConstraintType.PAIR_WITH_MEMBER &&
          existing.type === data.type &&
          existing.targetTeamMemberId === data.targetTeamMemberId
        ) {
          throw createP2002();
        }
      }
      const now = new Date();
      const created: StoredScheduleConstraint = {
        id: randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      this.scheduleConstraints.set(created.id, created);
      return this.hydrateConstraint(created);
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<StoredScheduleConstraint>;
    }) => {
      const existing = this.scheduleConstraints.get(where.id)!;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.scheduleConstraints.set(where.id, updated);
      return this.hydrateConstraint(updated);
    },
    delete: async ({ where }: { where: { id: string } }) => {
      this.scheduleConstraints.delete(where.id);
      return { id: where.id };
    },
  };

  worshipServiceAssignment = {
    findFirst: async ({
      where,
    }: {
      where: { id: string; churchId: string; serviceId: string };
    }) => {
      const a = this.serviceAssignments.get(where.id);
      if (!a || a.churchId !== where.churchId || a.serviceId !== where.serviceId) return null;
      return a;
    },
    deleteMany: async ({ where }: { where: { churchId: string; serviceId: { in: string[] } } }) => {
      let count = 0;
      for (const [id, a] of this.serviceAssignments.entries()) {
        if (a.churchId === where.churchId && where.serviceId.in.includes(a.serviceId)) {
          this.serviceAssignments.delete(id);
          count += 1;
        }
      }
      return { count };
    },
    createMany: async ({
      data,
    }: {
      data: Array<{
        churchId: string;
        serviceId: string;
        functionId: string;
        teamMemberId: string;
      }>;
    }) => {
      const now = new Date();
      for (const item of data) {
        const id = randomUUID();
        this.serviceAssignments.set(id, { id, ...item, createdAt: now, updatedAt: now });
      }
      return { count: data.length };
    },
    create: async ({
      data,
    }: {
      data: {
        churchId: string;
        serviceId: string;
        functionId: string;
        teamMemberId: string;
      };
    }) => {
      for (const existing of this.serviceAssignments.values()) {
        if (
          existing.serviceId === data.serviceId &&
          existing.functionId === data.functionId &&
          existing.teamMemberId === data.teamMemberId
        ) {
          throw createP2002();
        }
      }
      const now = new Date();
      const created: StoredServiceAssignment = {
        id: randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      this.serviceAssignments.set(created.id, created);
      return created;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      this.serviceAssignments.delete(where.id);
      return { id: where.id };
    },
    count: async () => 0,
  };
}

class StubAuthTokenVerifier implements AuthTokenVerifier {
  async verify(token: string): Promise<VerifiedAuthToken> {
    if (token === 'token-worship-leader') {
      return {
        subject: 'sub-worship-leader',
        email: 'lider.louvor@igreja.com',
        emailVerified: true,
        name: 'Carlos Líder',
      };
    }
    if (token === 'token-worship-member') {
      return {
        subject: 'sub-worship-member',
        email: 'membro.louvor@igreja.com',
        emailVerified: true,
        name: 'Lucas Violão',
      };
    }
    if (token === 'token-outsider') {
      return {
        subject: 'sub-outsider',
        email: 'fora@igreja.com',
        emailVerified: true,
        name: 'Membro Fora',
      };
    }
    throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED);
  }
}

describe('WorshipSchedulingModule (E2E)', () => {
  let app: INestApplication;
  let prisma: InMemorySchedulingPrismaService;
  let openApiDoc: { paths: Record<string, unknown> };

  beforeAll(async () => {
    prisma = new InMemorySchedulingPrismaService();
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
    const swaggerConfig = new DocumentBuilder().setTitle('Comuniva').setVersion('1.0').build();
    openApiDoc = SwaggerModule.createDocument(app, swaggerConfig) as {
      paths: Record<string, unknown>;
    };
    await app.init();
  });

  beforeEach(() => {
    prisma.reset();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('registers worship-scheduling routes in OpenAPI and denies outsiders with 403', async () => {
    expect(openApiDoc.paths['/api/v1/worship-scheduling/schedules']).toBeDefined();
    expect(openApiDoc.paths['/api/v1/worship-scheduling/schedules/{id}/generate']).toBeDefined();

    await request(app.getHttpServer())
      .get('/api/v1/worship-scheduling/schedules')
      .set('Authorization', 'Bearer token-outsider')
      .expect(403);
  });

  it('runs complete scheduling lifecycle: default slots, batch month, constraints, COLLECTING privacy, solver A/B/C, free manual edits, publish, and multi-church isolation', async () => {
    // 1. WorshipTeamRole.LEADER (even with global ChurchRole.MEMBER) sets default slots
    const defaultSlotsRes = await request(app.getHttpServer())
      .put('/api/v1/worship-scheduling/default-slots')
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        slots: [
          { functionId: FN_MINISTER_ID, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 },
          { functionId: FN_VOCAL_ID, vocalGender: WorshipSlotGender.MALE, requiredCount: 1 },
          { functionId: FN_VOCAL_ID, vocalGender: WorshipSlotGender.FEMALE, requiredCount: 1 },
          { functionId: FN_GUITAR_ID, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 },
        ],
      })
      .expect(200);
    expect(defaultSlotsRes.body.data).toHaveLength(4);

    // 2. Creates May 2026 schedule with Sunday 19:00 batch recurrence
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/worship-scheduling/schedules')
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        year: 2026,
        month: 5,
        constraintDeadlineAt: '2026-04-25T23:59:00.000Z',
        notes: 'Mês de missões',
        slotSource: ScheduleSlotSource.DEFAULT,
        recurrences: [{ weekday: 0, startTime: '19:00', title: 'Culto Domingo Noite' }],
      })
      .expect(201);

    const scheduleId = createRes.body.schedule.id as string;
    const services = createRes.body.services as Array<{ id: string; serviceDate: string }>;
    expect(services).toHaveLength(5);

    // 3. Member adds own UNAVAILABLE_SERVICE constraint, but gets 403 trying to add for another member
    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints`)
      .set('Authorization', 'Bearer token-worship-member')
      .send({
        type: WorshipConstraintType.UNAVAILABLE_SERVICE,
        severity: WorshipConstraintSeverity.HARD,
        serviceId: services[0]!.id,
        reason: 'Viagem em família',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints`)
      .set('Authorization', 'Bearer token-worship-member')
      .send({
        teamMemberId: MEMBER_VOCAL_F_ID,
        type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
        severity: WorshipConstraintSeverity.SOFT,
        maxServices: 2,
      })
      .expect(403);

    // 4. Leader adds PAIR_WITH_MEMBER constraint on behalf of Ana Vocal
    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        teamMemberId: MEMBER_VOCAL_F_ID,
        type: WorshipConstraintType.PAIR_WITH_MEMBER,
        severity: WorshipConstraintSeverity.SOFT,
        targetTeamMemberId: MEMBER_GUITAR_ID,
        pairMode: WorshipPairMode.DEPENDENCY,
        reason: 'Carona',
      })
      .expect(201);

    // 5. Solver generates Option A respecting Minister MALE -> VOCAL MALE deduction and HARD unavailability
    const genRes = await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/generate`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({})
      .expect(200);

    const optA = genRes.body.options[0] as {
      optionKey: string;
      assignments: Array<{ serviceId: string; functionId: string; teamMemberId: string }>;
    };
    expect(optA.optionKey).toBe('A');
    // Lucas is unavailable on services[0]
    expect(
      optA.assignments.some(
        (a) => a.serviceId === services[0]!.id && a.teamMemberId === MEMBER_GUITAR_ID,
      ),
    ).toBe(false);

    // 6. Leader applies Option A; while COLLECTING, common member CANNOT see assignments or leader constraints
    await request(app.getHttpServer())
      .put(`/api/v1/worship-scheduling/schedules/${scheduleId}/assignments`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({ assignments: optA.assignments })
      .expect(200);

    const memberDraftView = await request(app.getHttpServer())
      .get(`/api/v1/worship-scheduling/schedules/${scheduleId}`)
      .set('Authorization', 'Bearer token-worship-member')
      .expect(200);
    expect(memberDraftView.body.services[0].assignments).toEqual([]);
    expect(memberDraftView.body.diagnostics).toBeNull();
    expect(memberDraftView.body.constraints).toHaveLength(1);

    // 7. Leader adds manual conflicting assignment freely -> succeeds with non-blocking HARD alert
    const manualRes = await request(app.getHttpServer())
      .post(
        `/api/v1/worship-scheduling/schedules/${scheduleId}/services/${services[0]!.id}/assignments`,
      )
      .set('Authorization', 'Bearer token-worship-leader')
      .send({ functionId: FN_GUITAR_ID, teamMemberId: MEMBER_GUITAR_ID })
      .expect(201);
    expect(
      manualRes.body.diagnostics.hardViolations.some(
        (v: { code: string }) => v.code === 'UNAVAILABLE_HARD',
      ),
    ).toBe(true);

    // 8. Publish schedule -> member now sees assignments; DELETE while PUBLISHED returns 409; Church B gets 404
    await request(app.getHttpServer())
      .patch(`/api/v1/worship-scheduling/schedules/${scheduleId}`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({ status: WorshipScheduleStatus.PUBLISHED })
      .expect(200);

    const memberPubView = await request(app.getHttpServer())
      .get(`/api/v1/worship-scheduling/schedules/${scheduleId}`)
      .set('Authorization', 'Bearer token-worship-member')
      .expect(200);
    expect(memberPubView.body.services[0].assignments.length).toBeGreaterThan(0);

    await request(app.getHttpServer())
      .delete(`/api/v1/worship-scheduling/schedules/${scheduleId}`)
      .set('Authorization', 'Bearer token-worship-leader')
      .expect(409);

    await request(app.getHttpServer())
      .get(`/api/v1/worship-scheduling/schedules/${CHURCH_B_SCHEDULE_ID}`)
      .set('Authorization', 'Bearer token-worship-leader')
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        teamMemberId: CHURCH_B_MEMBER_ID,
        type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
        severity: WorshipConstraintSeverity.HARD,
        maxServices: 1,
      })
      .expect(404);
  });

  it('supports batch creation of UNAVAILABLE_SERVICE constraints with RBAC, 409 conflict, and 404 isolation', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/worship-scheduling/schedules')
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        year: 2026,
        month: 6,
        slotSource: ScheduleSlotSource.DEFAULT,
        recurrences: [{ weekday: 0, startTime: '19:00', title: 'Culto Domingo' }],
      })
      .expect(201);

    const scheduleId = createRes.body.schedule.id as string;
    const services = createRes.body.services as Array<{ id: string }>;
    expect(services.length).toBeGreaterThanOrEqual(3);

    // 1. Common member creates batch unavailability for multiple services (201)
    const memberBatchRes = await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints/batch`)
      .set('Authorization', 'Bearer token-worship-member')
      .send({
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [services[0]!.id, services[1]!.id],
        reason: 'Viagem',
      })
      .expect(201);
    expect(memberBatchRes.body.data).toHaveLength(2);

    // 2. Common member trying to create batch for another member -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints/batch`)
      .set('Authorization', 'Bearer token-worship-member')
      .send({
        teamMemberId: MEMBER_LEADER_ID,
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [services[2]!.id],
      })
      .expect(403);

    // 3. Re-sending a mix of existing + new service -> 409 with NO partial creation
    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints/batch`)
      .set('Authorization', 'Bearer token-worship-member')
      .send({
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [services[1]!.id, services[2]!.id],
      })
      .expect(409);

    const listAfterConflict = await request(app.getHttpServer())
      .get(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints`)
      .set('Authorization', 'Bearer token-worship-member')
      .expect(200);
    expect(listAfterConflict.body.data).toHaveLength(2);

    // 4. Leader creates batch for another member (201)
    const leaderBatchRes = await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints/batch`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        teamMemberId: MEMBER_VOCAL_F_ID,
        severity: WorshipConstraintSeverity.SOFT,
        serviceIds: [services[0]!.id, services[2]!.id],
      })
      .expect(201);
    expect(leaderBatchRes.body.data).toHaveLength(2);

    // 5. Foreign church serviceId -> 404
    await request(app.getHttpServer())
      .post(`/api/v1/worship-scheduling/schedules/${scheduleId}/constraints/batch`)
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        teamMemberId: MEMBER_VOCAL_F_ID,
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [CHURCH_B_SERVICE_ID],
      })
      .expect(404);
  });
});
