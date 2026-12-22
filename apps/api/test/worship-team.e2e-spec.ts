import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import {
  ErrorCode,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipTeamRole,
  normalizeEmail,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  Prisma,
  WorshipFunctionCategory as PrismaWorshipFunctionCategory,
  WorshipSkillPriority as PrismaWorshipSkillPriority,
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

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

const ADMIN_A_ID = '550e8400-e29b-41d4-a716-446655440010';
const WORSHIP_LEADER_USER_ID = '550e8400-e29b-41d4-a716-446655440011';
const WORSHIP_MEMBER_USER_ID = '550e8400-e29b-41d4-a716-446655440012';
const OUTSIDER_USER_ID = '550e8400-e29b-41d4-a716-446655440013';
const CHURCH_B_USER_ID = '550e8400-e29b-41d4-a716-446655440091';

const PERSON_LEADER_ID = '550e8400-e29b-41d4-a716-446655440021';
const PERSON_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440022';
const PERSON_OUTSIDER_ID = '550e8400-e29b-41d4-a716-446655440023';
const PERSON_ELIGIBLE_ID = '550e8400-e29b-41d4-a716-446655440024';
const CHURCH_B_PERSON_ID = '550e8400-e29b-41d4-a716-446655440092';
const CHURCH_B_FUNC_ID = '550e8400-e29b-41d4-a716-446655440093';
const CHURCH_B_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440094';

class InMemoryWorshipTeamPrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private people = new Map<string, StoredPerson>();
  private worshipFunctions = new Map<string, StoredWorshipFunction>();
  private worshipTeamMembers = new Map<string, StoredWorshipTeamMember>();
  private worshipMemberSkills = new Map<string, StoredWorshipMemberSkill>();
  private worshipAllowedCombinations = new Map<string, StoredWorshipAllowedCombination>();

  reset(): void {
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.people.clear();
    this.worshipFunctions.clear();
    this.worshipTeamMembers.clear();
    this.worshipMemberSkills.clear();
    this.worshipAllowedCombinations.clear();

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
          id: ADMIN_A_ID,
          authUserId: 'sub-admin-a',
          email: 'admin@igreja.com',
          name: 'Admin Igreja A',
          avatarUrl: null,
          isActive: true,
        },
        churchId: CHURCH_A_ID,
        role: PrismaChurchRole.ADMIN,
      },
      {
        user: {
          id: WORSHIP_LEADER_USER_ID,
          authUserId: 'sub-worship-leader',
          email: 'lider.louvor@igreja.com',
          name: 'Líder Louvor',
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
          name: 'Membro Louvor',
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
        fullName: 'Carlos Líder Louvor',
        displayName: 'Carlão',
        gender: PrismaPersonGender.MALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'lider.louvor@igreja.com',
        phone: '11999991111',
        notes: 'Nota de people',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: PERSON_MEMBER_ID,
        churchId: CHURCH_A_ID,
        userId: WORSHIP_MEMBER_USER_ID,
        fullName: 'Ana Vocal',
        displayName: 'Aninha',
        gender: PrismaPersonGender.FEMALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'membro.louvor@igreja.com',
        phone: '11999992222',
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: PERSON_OUTSIDER_ID,
        churchId: CHURCH_A_ID,
        userId: OUTSIDER_USER_ID,
        fullName: 'Paulo Fora do Louvor',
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
        id: PERSON_ELIGIBLE_ID,
        churchId: CHURCH_A_ID,
        userId: null,
        fullName: 'Beatriz Tecladista',
        displayName: 'Bia',
        gender: PrismaPersonGender.FEMALE,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: 'bia@igreja.com',
        phone: '11988880000',
        notes: 'Nota secreta people',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: CHURCH_B_PERSON_ID,
        churchId: CHURCH_B_ID,
        userId: CHURCH_B_USER_ID,
        fullName: 'Pessoa Igreja B',
        displayName: 'B',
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

    for (const person of peopleToSeed) {
      this.people.set(person.id, person);
    }

    this.worshipFunctions.set(CHURCH_B_FUNC_ID, {
      id: CHURCH_B_FUNC_ID,
      churchId: CHURCH_B_ID,
      name: 'Violão B',
      slug: 'violao-b',
      category: PrismaWorshipFunctionCategory.INSTRUMENT,
      displayOrder: 10,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.worshipTeamMembers.set(CHURCH_B_MEMBER_ID, {
      id: CHURCH_B_MEMBER_ID,
      churchId: CHURCH_B_ID,
      personId: CHURCH_B_PERSON_ID,
      role: PrismaWorshipTeamRole.LEADER,
      isActive: true,
      notes: 'Segredo B',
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
        id?: { in: string[] };
        OR?: Array<{ fullName?: { contains: string }; displayName?: { contains: string } }>;
      };
    }) => {
      const search =
        args.where?.OR?.[0]?.fullName?.contains?.toLowerCase() ??
        args.where?.OR?.[1]?.displayName?.contains?.toLowerCase();

      return Array.from(this.people.values())
        .filter((p) => (args.where?.churchId ? p.churchId === args.where.churchId : true))
        .filter((p) =>
          args.where?.isActive !== undefined ? p.isActive === args.where.isActive : true,
        )
        .filter((p) => (args.where?.id?.in ? args.where.id.in.includes(p.id) : true))
        .filter((p) =>
          search
            ? p.fullName.toLowerCase().includes(search) ||
              (p.displayName?.toLowerCase().includes(search) ?? false)
            : true,
        )
        .sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id));
    },
    findFirst: async (args: { where: { id: string; churchId: string } }) => {
      const found = this.people.get(args.where.id);
      if (!found || found.churchId !== args.where.churchId) return null;
      return found;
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

  readonly worshipFunction = {
    findMany: async (args: {
      where?: {
        churchId?: string;
        isActive?: boolean;
        id?: { in: string[] };
      };
    }) => {
      return Array.from(this.worshipFunctions.values())
        .filter((fn) => (args.where?.churchId ? fn.churchId === args.where.churchId : true))
        .filter((fn) =>
          args.where?.isActive !== undefined ? fn.isActive === args.where.isActive : true,
        )
        .filter((fn) => (args.where?.id?.in ? args.where.id.in.includes(fn.id) : true))
        .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    },
    findFirst: async (args: { where: { id: string; churchId: string } }) => {
      const fn = this.worshipFunctions.get(args.where.id);
      if (!fn || fn.churchId !== args.where.churchId) return null;
      return fn;
    },
    create: async (args: {
      data: {
        churchId: string;
        name: string;
        slug: string;
        category: PrismaWorshipFunctionCategory;
        displayOrder?: number;
        isActive?: boolean;
      };
    }) => {
      const duplicate = Array.from(this.worshipFunctions.values()).find(
        (fn) => fn.churchId === args.data.churchId && fn.slug === args.data.slug,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError('Duplicate slug', {
          code: 'P2002',
          clientVersion: '6.19.3',
          meta: { target: ['church_id', 'slug'] },
        });
      }
      const now = new Date();
      const created: StoredWorshipFunction = {
        id: randomUUID(),
        churchId: args.data.churchId,
        name: args.data.name,
        slug: args.data.slug,
        category: args.data.category,
        displayOrder: args.data.displayOrder ?? 0,
        isActive: args.data.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      };
      this.worshipFunctions.set(created.id, created);
      return created;
    },
    createMany: async (args: {
      data: Array<{
        churchId: string;
        name: string;
        slug: string;
        category: PrismaWorshipFunctionCategory;
        displayOrder?: number;
        isActive?: boolean;
      }>;
      skipDuplicates?: boolean;
    }) => {
      let count = 0;
      const now = new Date();
      for (const row of args.data) {
        const duplicate = Array.from(this.worshipFunctions.values()).find(
          (fn) => fn.churchId === row.churchId && fn.slug === row.slug,
        );
        if (duplicate) {
          if (args.skipDuplicates) continue;
          throw new Prisma.PrismaClientKnownRequestError('Duplicate slug', {
            code: 'P2002',
            clientVersion: '6.19.3',
            meta: { target: ['church_id', 'slug'] },
          });
        }
        const created: StoredWorshipFunction = {
          id: randomUUID(),
          churchId: row.churchId,
          name: row.name,
          slug: row.slug,
          category: row.category,
          displayOrder: row.displayOrder ?? 0,
          isActive: row.isActive ?? true,
          createdAt: now,
          updatedAt: now,
        };
        this.worshipFunctions.set(created.id, created);
        count += 1;
      }
      return { count };
    },
    update: async (args: {
      where: { id: string };
      data: Partial<
        Pick<StoredWorshipFunction, 'name' | 'slug' | 'category' | 'displayOrder' | 'isActive'>
      >;
    }) => {
      const existing = this.worshipFunctions.get(args.where.id)!;
      const nextSlug = args.data.slug ?? existing.slug;
      const duplicate = Array.from(this.worshipFunctions.values()).find(
        (fn) => fn.id !== existing.id && fn.churchId === existing.churchId && fn.slug === nextSlug,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError('Duplicate slug', {
          code: 'P2002',
          clientVersion: '6.19.3',
          meta: { target: ['church_id', 'slug'] },
        });
      }
      const updated: StoredWorshipFunction = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.worshipFunctions.set(updated.id, updated);
      return updated;
    },
  };

  readonly worshipTeamMember = {
    findUnique: async (args: {
      where: { churchId_personId: { churchId: string; personId: string } };
    }) => {
      return (
        Array.from(this.worshipTeamMembers.values()).find(
          (m) =>
            m.churchId === args.where.churchId_personId.churchId &&
            m.personId === args.where.churchId_personId.personId,
        ) ?? null
      );
    },
    findFirst: async (args: {
      where: {
        id?: string;
        personId?: string;
        churchId: string;
        isActive?: boolean;
        person?: { isActive?: boolean };
      };
      include?: unknown;
    }) => {
      const found = args.where.id
        ? this.worshipTeamMembers.get(args.where.id)
        : Array.from(this.worshipTeamMembers.values()).find(
            (m) => m.churchId === args.where.churchId && m.personId === args.where.personId,
          );
      if (!found || found.churchId !== args.where.churchId) return null;
      if (args.where.personId && found.personId !== args.where.personId) return null;
      if (args.where.isActive !== undefined && found.isActive !== args.where.isActive) return null;
      const person = this.people.get(found.personId)!;
      if (
        args.where.person?.isActive !== undefined &&
        person.isActive !== args.where.person.isActive
      ) {
        return null;
      }
      return args.include ? this.hydrateMember(found) : found;
    },
    findMany: async (args: {
      where?: {
        churchId?: string;
        isActive?: boolean;
        role?: PrismaWorshipTeamRole;
        skills?: { some?: { functionId?: string } };
        person?: {
          isActive?: boolean;
          OR?: Array<{ fullName?: { contains: string }; displayName?: { contains: string } }>;
        };
      };
      include?: unknown;
    }) => {
      const search =
        args.where?.person?.OR?.[0]?.fullName?.contains?.toLowerCase() ??
        args.where?.person?.OR?.[1]?.displayName?.contains?.toLowerCase();

      return Array.from(this.worshipTeamMembers.values())
        .filter((m) => (args.where?.churchId ? m.churchId === args.where.churchId : true))
        .filter((m) =>
          args.where?.isActive !== undefined ? m.isActive === args.where.isActive : true,
        )
        .filter((m) => (args.where?.role ? m.role === args.where.role : true))
        .filter((m) => {
          const fnId = args.where?.skills?.some?.functionId;
          if (!fnId) return true;
          return Array.from(this.worshipMemberSkills.values()).some(
            (s) => s.teamMemberId === m.id && s.functionId === fnId,
          );
        })
        .filter((m) => {
          const person = this.people.get(m.personId)!;
          if (
            args.where?.person?.isActive !== undefined &&
            person.isActive !== args.where.person.isActive
          ) {
            return false;
          }
          if (search) {
            return (
              person.fullName.toLowerCase().includes(search) ||
              (person.displayName?.toLowerCase().includes(search) ?? false)
            );
          }
          return true;
        })
        .map((m) => (args.include ? this.hydrateMember(m) : m))
        .sort((a, b) => {
          const pA = this.people.get(a.personId)!;
          const pB = this.people.get(b.personId)!;
          return pA.fullName.localeCompare(pB.fullName) || a.id.localeCompare(b.id);
        });
    },
    create: async (args: {
      data: {
        churchId: string;
        personId: string;
        role: PrismaWorshipTeamRole;
        isActive: boolean;
        notes: string | null;
      };
    }) => {
      const duplicate = Array.from(this.worshipTeamMembers.values()).find(
        (m) => m.churchId === args.data.churchId && m.personId === args.data.personId,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError('Duplicate member', {
          code: 'P2002',
          clientVersion: '6.19.3',
          meta: { target: ['church_id', 'person_id'] },
        });
      }
      const now = new Date();
      const created: StoredWorshipTeamMember = {
        id: randomUUID(),
        churchId: args.data.churchId,
        personId: args.data.personId,
        role: args.data.role,
        isActive: args.data.isActive,
        notes: args.data.notes,
        createdAt: now,
        updatedAt: now,
      };
      this.worshipTeamMembers.set(created.id, created);
      return created;
    },
    update: async (args: {
      where: { id: string };
      data: Partial<Pick<StoredWorshipTeamMember, 'role' | 'isActive' | 'notes'>>;
    }) => {
      const existing = this.worshipTeamMembers.get(args.where.id)!;
      const updated: StoredWorshipTeamMember = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      this.worshipTeamMembers.set(updated.id, updated);
      return updated;
    },
  };

  readonly worshipMemberSkill = {
    createMany: async (args: {
      data: Array<{
        churchId: string;
        teamMemberId: string;
        functionId: string;
        priority: PrismaWorshipSkillPriority;
      }>;
    }) => {
      const now = new Date();
      for (const row of args.data) {
        const created: StoredWorshipMemberSkill = {
          id: randomUUID(),
          churchId: row.churchId,
          teamMemberId: row.teamMemberId,
          functionId: row.functionId,
          priority: row.priority,
          createdAt: now,
          updatedAt: now,
        };
        this.worshipMemberSkills.set(created.id, created);
      }
      return { count: args.data.length };
    },
    deleteMany: async (args: { where: { teamMemberId: string; churchId: string } }) => {
      let count = 0;
      for (const [id, skill] of this.worshipMemberSkills.entries()) {
        if (
          skill.teamMemberId === args.where.teamMemberId &&
          skill.churchId === args.where.churchId
        ) {
          this.worshipMemberSkills.delete(id);
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly worshipMemberAllowedCombination = {
    createMany: async (args: {
      data: Array<{
        churchId: string;
        teamMemberId: string;
        functionAId: string;
        functionBId: string;
      }>;
    }) => {
      const now = new Date();
      for (const row of args.data) {
        if (!(row.functionAId < row.functionBId)) {
          throw new Error('CHECK constraint violation: function_a_id < function_b_id');
        }
        const created: StoredWorshipAllowedCombination = {
          id: randomUUID(),
          churchId: row.churchId,
          teamMemberId: row.teamMemberId,
          functionAId: row.functionAId,
          functionBId: row.functionBId,
          createdAt: now,
        };
        this.worshipAllowedCombinations.set(created.id, created);
      }
      return { count: args.data.length };
    },
    deleteMany: async (args: {
      where: {
        teamMemberId: string;
        churchId: string;
        OR?: Array<{
          functionAId?: { notIn: string[] };
          functionBId?: { notIn: string[] };
        }>;
      };
    }) => {
      let count = 0;
      for (const [id, combo] of this.worshipAllowedCombinations.entries()) {
        if (
          combo.teamMemberId !== args.where.teamMemberId ||
          combo.churchId !== args.where.churchId
        ) {
          continue;
        }
        if (args.where.OR) {
          const notInA = args.where.OR[0]?.functionAId?.notIn;
          const notInB = args.where.OR[1]?.functionBId?.notIn;
          const matchesOr =
            (notInA ? !notInA.includes(combo.functionAId) : false) ||
            (notInB ? !notInB.includes(combo.functionBId) : false);
          if (!matchesOr) continue;
        }
        this.worshipAllowedCombinations.delete(id);
        count += 1;
      }
      return { count };
    },
  };

  private hydrateMember(member: StoredWorshipTeamMember) {
    const person = this.people.get(member.personId)!;
    const skills = Array.from(this.worshipMemberSkills.values())
      .filter((s) => s.teamMemberId === member.id)
      .map((s) => ({
        ...s,
        function: this.worshipFunctions.get(s.functionId)!,
      }))
      .sort(
        (a, b) =>
          a.function.displayOrder - b.function.displayOrder ||
          a.function.name.localeCompare(b.function.name),
      );
    const allowedCombinations = Array.from(this.worshipAllowedCombinations.values())
      .filter((c) => c.teamMemberId === member.id)
      .map((c) => ({
        ...c,
        functionA: this.worshipFunctions.get(c.functionAId)!,
        functionB: this.worshipFunctions.get(c.functionBId)!,
      }))
      .sort(
        (a, b) =>
          a.functionA.displayOrder - b.functionA.displayOrder ||
          a.functionB.displayOrder - b.functionB.displayOrder,
      );

    return {
      ...member,
      person,
      skills,
      allowedCombinations,
    };
  }
}

describe('Worship Team Module (E2E)', () => {
  let app: INestApplication;
  let fakePrisma: InMemoryWorshipTeamPrismaService;
  let openApiPaths: string[];

  const tokens = new Map<string, VerifiedAuthToken>([
    [
      'token-admin',
      {
        subject: 'sub-admin-a',
        email: normalizeEmail('admin@igreja.com'),
        emailVerified: true,
        name: 'Admin Igreja A',
      },
    ],
    [
      'token-worship-leader',
      {
        subject: 'sub-worship-leader',
        email: normalizeEmail('lider.louvor@igreja.com'),
        emailVerified: true,
        name: 'Líder Louvor',
      },
    ],
    [
      'token-worship-member',
      {
        subject: 'sub-worship-member',
        email: normalizeEmail('membro.louvor@igreja.com'),
        emailVerified: true,
        name: 'Membro Louvor',
      },
    ],
    [
      'token-outsider',
      {
        subject: 'sub-outsider',
        email: normalizeEmail('fora@igreja.com'),
        emailVerified: true,
        name: 'Membro Fora',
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

    fakePrisma = new InMemoryWorshipTeamPrismaService();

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

  it('registers worship-team OpenAPI routes and enforces idempotent seed-defaults', async () => {
    expect(openApiPaths).toEqual(
      expect.arrayContaining([
        '/api/v1/worship-team/me',
        '/api/v1/worship-team/functions',
        '/api/v1/worship-team/functions/seed-defaults',
        '/api/v1/worship-team/functions/{id}',
        '/api/v1/worship-team/eligible-people',
        '/api/v1/worship-team/members',
        '/api/v1/worship-team/members/{id}',
      ]),
    );

    const firstSeed = await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions/seed-defaults')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(firstSeed.body.createdCount).toBe(8);
    expect(firstSeed.body.data).toHaveLength(8);

    const secondSeed = await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions/seed-defaults')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(secondSeed.body.createdCount).toBe(0);
    expect(secondSeed.body.data).toHaveLength(8);
  });

  it('allows WorshipTeamRole.LEADER (with global ChurchRole.MEMBER) to manage worship team without accessing /people', async () => {
    const seedRes = await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions/seed-defaults')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    const ministerFn = seedRes.body.data.find(
      (f: { slug: string }) => f.slug === 'ministro-de-louvor',
    );
    const violaoFn = seedRes.body.data.find((f: { slug: string }) => f.slug === 'violao');

    await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-admin')
      .send({
        personId: PERSON_LEADER_ID,
        role: WorshipTeamRole.LEADER,
        notes: 'Líder do ministério',
        skills: [
          { functionId: ministerFn.id, priority: WorshipSkillPriority.PRIMARY },
          { functionId: violaoFn.id, priority: WorshipSkillPriority.SECONDARY },
        ],
        allowedCombinations: [{ functionAId: violaoFn.id, functionBId: ministerFn.id }],
      })
      .expect(201);

    // Worship leader still cannot access general church /people directory
    await request(app.getHttpServer())
      .get('/api/v1/people')
      .set('Authorization', 'Bearer token-worship-leader')
      .expect(403);

    // Worship leader CAN manage functions, see eligible people (without PII), and add members
    const customFnRes = await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions')
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        name: 'Cajón',
        category: WorshipFunctionCategory.INSTRUMENT,
        displayOrder: 90,
      })
      .expect(201);

    expect(customFnRes.body.slug).toBe('cajon');

    const eligibleRes = await request(app.getHttpServer())
      .get('/api/v1/worship-team/eligible-people')
      .set('Authorization', 'Bearer token-worship-leader')
      .expect(200);

    expect(eligibleRes.body.data.some((p: { id: string }) => p.id === PERSON_ELIGIBLE_ID)).toBe(
      true,
    );
    expect('email' in eligibleRes.body.data[0]).toBe(false);
    expect('notes' in eligibleRes.body.data[0]).toBe(false);

    await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-worship-leader')
      .send({
        personId: PERSON_ELIGIBLE_ID,
        role: WorshipTeamRole.MEMBER,
        skills: [{ functionId: customFnRes.body.id, priority: WorshipSkillPriority.PRIMARY }],
      })
      .expect(201);
  });

  it('enforces read-only access without notes for regular worship members and 403 for outsiders', async () => {
    const seedRes = await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions/seed-defaults')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    const vocalFn = seedRes.body.data.find((f: { slug: string }) => f.slug === 'vocal');
    const violaoFn = seedRes.body.data.find((f: { slug: string }) => f.slug === 'violao');

    await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-admin')
      .send({
        personId: PERSON_MEMBER_ID,
        role: WorshipTeamRole.MEMBER,
        notes: 'Nota administrativa confidencial',
        skills: [{ functionId: vocalFn.id, priority: WorshipSkillPriority.PRIMARY }],
      })
      .expect(201);

    const inactiveCreated = await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-admin')
      .send({
        personId: PERSON_ELIGIBLE_ID,
        role: WorshipTeamRole.MEMBER,
        notes: 'Inativo',
        skills: [{ functionId: violaoFn.id, priority: WorshipSkillPriority.PRIMARY }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/worship-team/members/${inactiveCreated.body.id}`)
      .set('Authorization', 'Bearer token-admin')
      .send({ isActive: false })
      .expect(200);

    // Outsider
    const outsiderMe = await request(app.getHttpServer())
      .get('/api/v1/worship-team/me')
      .set('Authorization', 'Bearer token-outsider')
      .expect(200);
    expect(outsiderMe.body).toEqual({ membership: null, canManage: false });

    await request(app.getHttpServer())
      .get('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-outsider')
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/worship-team/functions')
      .set('Authorization', 'Bearer token-outsider')
      .expect(403);

    // Regular worship member
    const memberMe = await request(app.getHttpServer())
      .get('/api/v1/worship-team/me')
      .set('Authorization', 'Bearer token-worship-member')
      .expect(200);
    expect(memberMe.body.canManage).toBe(false);
    expect(memberMe.body.membership?.personId).toBe(PERSON_MEMBER_ID);
    expect('notes' in memberMe.body.membership).toBe(false);

    const membersRes = await request(app.getHttpServer())
      .get('/api/v1/worship-team/members?isActive=false')
      .set('Authorization', 'Bearer token-worship-member')
      .expect(200);
    expect(membersRes.body.data).toHaveLength(1);
    expect('notes' in membersRes.body.data[0]).toBe(false);

    await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions')
      .set('Authorization', 'Bearer token-worship-member')
      .send({ name: 'Flauta', category: WorshipFunctionCategory.INSTRUMENT })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/worship-team/eligible-people')
      .set('Authorization', 'Bearer token-worship-member')
      .expect(403);

    // Regular active member CAN update own skills & combinations via PATCH /me (without notes/role changes)
    const selfUpdateRes = await request(app.getHttpServer())
      .patch('/api/v1/worship-team/me')
      .set('Authorization', 'Bearer token-worship-member')
      .send({
        skills: [
          { functionId: vocalFn.id, priority: WorshipSkillPriority.PRIMARY },
          { functionId: violaoFn.id, priority: WorshipSkillPriority.SECONDARY },
        ],
        allowedCombinations: [{ functionAId: violaoFn.id, functionBId: vocalFn.id }],
      })
      .expect(200);

    expect(selfUpdateRes.body.role).toBe(WorshipTeamRole.MEMBER);
    expect('notes' in selfUpdateRes.body).toBe(false);
    expect(selfUpdateRes.body.skills).toHaveLength(2);
    expect(selfUpdateRes.body.allowedCombinations).toHaveLength(1);

    // Outsider cannot PATCH /me
    await request(app.getHttpServer())
      .patch('/api/v1/worship-team/me')
      .set('Authorization', 'Bearer token-outsider')
      .send({
        skills: [{ functionId: vocalFn.id, priority: WorshipSkillPriority.PRIMARY }],
      })
      .expect(403);
  });

  it('canonicalizes combinations, removes orphan combinations on skill removal, and enforces multi-church isolation', async () => {
    const seedRes = await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions/seed-defaults')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    const fn1 = seedRes.body.data[0];
    const fn2 = seedRes.body.data[1];
    const [minId, maxId] = fn1.id < fn2.id ? [fn1.id, fn2.id] : [fn2.id, fn1.id];

    // Duplicate slug -> 409
    await request(app.getHttpServer())
      .post('/api/v1/worship-team/functions')
      .set('Authorization', 'Bearer token-admin')
      .send({ name: 'Violao', category: WorshipFunctionCategory.INSTRUMENT })
      .expect(409);

    // Invalid self-combination -> 422
    await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-admin')
      .send({
        personId: PERSON_MEMBER_ID,
        role: WorshipTeamRole.MINISTER,
        skills: [{ functionId: minId, priority: WorshipSkillPriority.PRIMARY }],
        allowedCombinations: [{ functionAId: minId, functionBId: minId }],
      })
      .expect(422);

    // Valid reversed pair -> stored canonically (minId, maxId)
    const createdMember = await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-admin')
      .send({
        personId: PERSON_MEMBER_ID,
        role: WorshipTeamRole.MINISTER,
        skills: [
          { functionId: minId, priority: WorshipSkillPriority.PRIMARY },
          { functionId: maxId, priority: WorshipSkillPriority.SECONDARY },
        ],
        allowedCombinations: [{ functionAId: maxId, functionBId: minId }],
      })
      .expect(201);

    expect(createdMember.body.allowedCombinations).toHaveLength(1);
    expect(createdMember.body.allowedCombinations[0].functionAId).toBe(minId);
    expect(createdMember.body.allowedCombinations[0].functionBId).toBe(maxId);

    // Remove maxId from skills -> orphan combination removed atomically
    const updatedMember = await request(app.getHttpServer())
      .patch(`/api/v1/worship-team/members/${createdMember.body.id}`)
      .set('Authorization', 'Bearer token-admin')
      .send({
        skills: [{ functionId: minId, priority: WorshipSkillPriority.PRIMARY }],
      })
      .expect(200);

    expect(updatedMember.body.skills).toHaveLength(1);
    expect(updatedMember.body.allowedCombinations).toHaveLength(0);

    // Cross-church isolation -> 404
    await request(app.getHttpServer())
      .patch(`/api/v1/worship-team/functions/${CHURCH_B_FUNC_ID}`)
      .set('Authorization', 'Bearer token-admin')
      .send({ isActive: false })
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/worship-team/members/${CHURCH_B_MEMBER_ID}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(404);

    await request(app.getHttpServer())
      .post('/api/v1/worship-team/members')
      .set('Authorization', 'Bearer token-admin')
      .send({
        personId: CHURCH_B_PERSON_ID,
        role: WorshipTeamRole.MEMBER,
      })
      .expect(404);
  });
});
