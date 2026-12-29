import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ErrorCode,
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  PersonGender,
  getZonedDateParts,
  normalizeEmail,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  GuardianRelationship as PrismaGuardianRelationship,
  KidsAlertDisplayMode as PrismaKidsAlertDisplayMode,
  KidsAlertReason as PrismaKidsAlertReason,
  KidsAlertStatus as PrismaKidsAlertStatus,
  KidsCheckinStatus as PrismaKidsCheckinStatus,
  KidsSessionStatus as PrismaKidsSessionStatus,
  KidsTeamRole as PrismaKidsTeamRole,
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

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

interface Rec {
  id: string;
  [k: string]: unknown;
}

class InMemoryKidsPrisma {
  churches = new Map<string, Rec>();
  users = new Map<string, Rec>();
  memberships = new Map<string, Rec>();
  people = new Map<string, Rec>();
  personGuardians = new Map<string, Rec>();
  kidsSettings = new Map<string, Rec>();
  kidsTeam = new Map<string, Rec>();
  kidsRooms = new Map<string, Rec>();
  kidsProfiles = new Map<string, Rec>();
  kidsServiceSchedules = new Map<string, Rec>();
  kidsSessions = new Map<string, Rec>();
  kidsCheckins = new Map<string, Rec>();
  kidsAlerts = new Map<string, Rec>();

  reset(): void {
    for (const m of [
      this.churches,
      this.users,
      this.memberships,
      this.people,
      this.personGuardians,
      this.kidsSettings,
      this.kidsTeam,
      this.kidsRooms,
      this.kidsProfiles,
      this.kidsServiceSchedules,
      this.kidsSessions,
      this.kidsCheckins,
      this.kidsAlerts,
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
      authUserId: string,
      email: string,
      name: string,
      role: PrismaChurchRole,
      churchId = CHURCH_A_ID,
    ) => {
      this.users.set(id, { id, authUserId, email, name, avatarUrl: null, isActive: true });
      this.memberships.set(`${churchId}:${id}`, {
        id: randomUUID(),
        churchId,
        userId: id,
        role,
      });
    };

    addUser(
      '550e8400-e29b-41d4-a716-446655440010',
      'sub-admin',
      'admin@igreja.com',
      'Admin',
      PrismaChurchRole.ADMIN,
    );
    addUser(
      '550e8400-e29b-41d4-a716-446655440011',
      'sub-leader',
      'leader@igreja.com',
      'Líder',
      PrismaChurchRole.MEMBER,
    );
    addUser(
      '550e8400-e29b-41d4-a716-446655440012',
      'sub-vol',
      'vol@igreja.com',
      'Voluntária',
      PrismaChurchRole.MEMBER,
    );
    addUser(
      '550e8400-e29b-41d4-a716-446655440013',
      'sub-media',
      'media@igreja.com',
      'Mídia',
      PrismaChurchRole.MEMBER,
    );
    addUser(
      '550e8400-e29b-41d4-a716-446655440014',
      'sub-parent',
      'pai@igreja.com',
      'Pai',
      PrismaChurchRole.MEMBER,
    );
    addUser(
      '550e8400-e29b-41d4-a716-446655440091',
      'sub-b',
      'b@outra.com',
      'Admin B',
      PrismaChurchRole.ADMIN,
      CHURCH_B_ID,
    );

    const now = new Date();
    this.people.set('550e8400-e29b-41d4-a716-446655440021', {
      id: '550e8400-e29b-41d4-a716-446655440021',
      churchId: CHURCH_A_ID,
      userId: '550e8400-e29b-41d4-a716-446655440011',
      fullName: 'Líder Infantil',
      displayName: 'Líder',
      gender: PrismaPersonGender.FEMALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'leader@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.kidsTeam.set('550e8400-e29b-41d4-a716-446655440081', {
      id: '550e8400-e29b-41d4-a716-446655440081',
      churchId: CHURCH_A_ID,
      personId: '550e8400-e29b-41d4-a716-446655440021',
      role: PrismaKidsTeamRole.LEADER,
      isActive: true,
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set('550e8400-e29b-41d4-a716-446655440022', {
      id: '550e8400-e29b-41d4-a716-446655440022',
      churchId: CHURCH_A_ID,
      userId: '550e8400-e29b-41d4-a716-446655440012',
      fullName: 'Voluntária Clara',
      displayName: 'Clara',
      gender: PrismaPersonGender.FEMALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'vol@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set('550e8400-e29b-41d4-a716-446655440023', {
      id: '550e8400-e29b-41d4-a716-446655440023',
      churchId: CHURCH_A_ID,
      userId: '550e8400-e29b-41d4-a716-446655440013',
      fullName: 'Operador Mídia',
      displayName: 'Mídia',
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'media@igreja.com',
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.people.set('550e8400-e29b-41d4-a716-446655440024', {
      id: '550e8400-e29b-41d4-a716-446655440024',
      churchId: CHURCH_A_ID,
      userId: '550e8400-e29b-41d4-a716-446655440014',
      fullName: 'Carlos Pai',
      displayName: 'Carlos',
      gender: PrismaPersonGender.MALE,
      birthDate: new Date(Date.UTC(1990, 0, 1)),
      affiliation: PrismaPersonAffiliation.CHURCH,
      email: 'pai@igreja.com',
      phone: '(11) 99999-1111',
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    this.kidsRooms.set('550e8400-e29b-41d4-a716-446655440095', {
      id: '550e8400-e29b-41d4-a716-446655440095',
      churchId: CHURCH_B_ID,
      name: 'Sala B',
      slug: 'sala-b',
      minAgeYears: 0,
      maxAgeYears: 5,
      displayOrder: 10,
      capacity: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  async checkHealth(): Promise<boolean> {
    return true;
  }

  async $transaction<T>(cb: (tx: this) => Promise<T>): Promise<T> {
    return cb(this);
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
        const email = normalizeEmail(args.where.email);
        return Array.from(this.users.values()).find((u) => u.email === email) ?? null;
      }
      return null;
    },
    create: async (args: { data: Record<string, unknown> }) => {
      const created = { id: randomUUID(), isActive: true, ...args.data };
      this.users.set(created.id, created);
      return created;
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next = { ...this.users.get(args.where.id)!, ...args.data };
      this.users.set(next.id, next);
      return next;
    },
  };

  readonly churchMembership = {
    findUnique: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
    }) => {
      return (
        this.memberships.get(
          `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`,
        ) ?? null
      );
    },
    upsert: async (args: {
      where: { churchId_userId: { churchId: string; userId: string } };
      create: { churchId: string; userId: string; role: PrismaChurchRole };
    }) => {
      const key = `${args.where.churchId_userId.churchId}:${args.where.churchId_userId.userId}`;
      const existing = this.memberships.get(key);
      if (existing) return existing;
      const created = { id: randomUUID(), ...args.create };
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
        birthDate?: Date;
      };
      include?: { guardianLinks?: unknown };
    }) => {
      return Array.from(this.people.values())
        .filter((p) => {
          if (args.where?.churchId && p.churchId !== args.where.churchId) return false;
          if (args.where?.isActive !== undefined && p.isActive !== args.where.isActive)
            return false;
          if (args.where?.id?.in && !args.where.id.in.includes(p.id)) return false;
          if (args.where?.birthDate) {
            if (!p.birthDate) return false;
            if (
              (p.birthDate as Date).toISOString().slice(0, 10) !==
              args.where.birthDate.toISOString().slice(0, 10)
            ) {
              return false;
            }
          }
          return true;
        })
        .map((p) => ({
          ...p,
          ...(args.include?.guardianLinks ? { guardianLinks: [] } : {}),
        }));
    },
    findFirst: async (args: { where: { id: string; churchId: string } }) => {
      const found = this.people.get(args.where.id);
      return found && found.churchId === args.where.churchId ? found : null;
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
      if (args.where.churchId_email?.email) {
        const { churchId, email } = args.where.churchId_email;
        return (
          Array.from(this.people.values()).find(
            (p) => p.churchId === churchId && p.email === email,
          ) ?? null
        );
      }
      return null;
    },
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        displayName: null,
        gender: null,
        birthDate: null,
        affiliation: PrismaPersonAffiliation.CHURCH,
        email: null,
        phone: null,
        notes: null,
        userId: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.people.set(created.id, created);
      return { ...created, user: null };
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next = { ...this.people.get(args.where.id)!, ...args.data, updatedAt: new Date() };
      this.people.set(next.id, next);
      return next;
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
        dependentPersonId?: string | { in: string[] };
        guardianPersonId?: string;
      };
    }) => {
      return Array.from(this.personGuardians.values())
        .filter((g) => {
          if (args.where?.churchId && g.churchId !== args.where.churchId) return false;
          if (typeof args.where?.dependentPersonId === 'string') {
            if (g.dependentPersonId !== args.where.dependentPersonId) return false;
          } else if (args.where?.dependentPersonId?.in) {
            if (!args.where.dependentPersonId.in.includes(g.dependentPersonId as string)) {
              return false;
            }
          }
          if (args.where?.guardianPersonId && g.guardianPersonId !== args.where.guardianPersonId) {
            return false;
          }
          return true;
        })
        .map((g) => ({
          ...g,
          dependentPerson: this.people.get(g.dependentPersonId as string)!,
          guardianPerson: this.people.get(g.guardianPersonId as string)!,
        }));
    },
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        relationship: PrismaGuardianRelationship.PARENT,
        isPrimary: false,
        canPickup: true,
        notes: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.personGuardians.set(created.id, created);
      return {
        ...created,
        dependentPerson: this.people.get(created.dependentPersonId as string)!,
        guardianPerson: this.people.get(created.guardianPersonId as string)!,
      };
    },
    findFirst: async (args: {
      where: { id?: string; churchId?: string; dependentPersonId?: string };
    }) => {
      return (
        Array.from(this.personGuardians.values()).find((g) => {
          if (args.where.id && g.id !== args.where.id) return false;
          if (args.where.churchId && g.churchId !== args.where.churchId) return false;
          if (
            args.where.dependentPersonId &&
            g.dependentPersonId !== args.where.dependentPersonId
          ) {
            return false;
          }
          return true;
        }) ?? null
      );
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next: Rec = {
        ...this.personGuardians.get(args.where.id)!,
        ...args.data,
        updatedAt: new Date(),
      };
      this.personGuardians.set(next.id, next);
      return {
        ...next,
        dependentPerson: this.people.get(next.dependentPersonId as string)!,
        guardianPerson: this.people.get(next.guardianPersonId as string)!,
      };
    },
  };

  readonly kidsChurchSettings = {
    findUnique: async (args: { where: { churchId: string } }) =>
      this.kidsSettings.get(args.where.churchId) ?? null,
    upsert: async (args: {
      where: { churchId: string };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const existing = this.kidsSettings.get(args.where.churchId);
      const now = new Date();
      const next: Rec = existing
        ? { ...existing, ...args.update, updatedAt: now }
        : {
            id: randomUUID(),
            alertDisplayMode: PrismaKidsAlertDisplayMode.CODE_ONLY,
            alertPrefix: 'Ministério Infantil',
            alertDefaultDurationSeconds: 20,
            createdAt: now,
            updatedAt: now,
            ...args.create,
          };
      this.kidsSettings.set(args.where.churchId, next);
      return next;
    },
  };

  readonly kidsTeamMember = {
    findUnique: async (args: {
      where: { churchId_personId: { churchId: string; personId: string } };
    }) => {
      return (
        Array.from(this.kidsTeam.values()).find(
          (m) =>
            m.churchId === args.where.churchId_personId.churchId &&
            m.personId === args.where.churchId_personId.personId,
        ) ?? null
      );
    },
    findFirst: async (args: { where: { id: string; churchId: string } }) => {
      const found = this.kidsTeam.get(args.where.id);
      return found && found.churchId === args.where.churchId ? found : null;
    },
    findMany: async (args: { where: { churchId: string } }) =>
      Array.from(this.kidsTeam.values()).filter((m) => m.churchId === args.where.churchId),
    create: async (args: { data: Record<string, unknown> }) => {
      const dup = Array.from(this.kidsTeam.values()).find(
        (m) => m.churchId === args.data.churchId && m.personId === args.data.personId,
      );
      if (dup) {
        throw new Prisma.PrismaClientKnownRequestError('Dup', {
          code: 'P2002',
          clientVersion: '6.0.0',
        });
      }
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        role: PrismaKidsTeamRole.VOLUNTEER,
        isActive: true,
        notes: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsTeam.set(created.id, created);
      return created;
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next = { ...this.kidsTeam.get(args.where.id)!, ...args.data, updatedAt: new Date() };
      this.kidsTeam.set(next.id, next);
      return next;
    },
  };

  readonly kidsRoom = {
    findUnique: async (args: { where: { churchId_slug: { churchId: string; slug: string } } }) =>
      Array.from(this.kidsRooms.values()).find(
        (r) =>
          r.churchId === args.where.churchId_slug.churchId &&
          r.slug === args.where.churchId_slug.slug,
      ) ?? null,
    findFirst: async (args: { where: { id: string; churchId: string; isActive?: boolean } }) => {
      const found = this.kidsRooms.get(args.where.id);
      if (!found || found.churchId !== args.where.churchId) return null;
      if (args.where.isActive !== undefined && found.isActive !== args.where.isActive) return null;
      return found;
    },
    findMany: async (args: { where: { churchId: string; isActive?: boolean } }) =>
      Array.from(this.kidsRooms.values()).filter((r) => {
        if (r.churchId !== args.where.churchId) return false;
        if (args.where.isActive !== undefined && r.isActive !== args.where.isActive) return false;
        return true;
      }),
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        displayOrder: 0,
        capacity: null,
        notes: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsRooms.set(created.id, created);
      return created;
    },
    createMany: async (args: {
      data: Array<Record<string, unknown>>;
      skipDuplicates?: boolean;
    }) => {
      let count = 0;
      for (const item of args.data) {
        const dup = Array.from(this.kidsRooms.values()).find(
          (r) => r.churchId === item.churchId && r.slug === item.slug,
        );
        if (dup) {
          if (args.skipDuplicates) continue;
          throw new Prisma.PrismaClientKnownRequestError('Dup', {
            code: 'P2002',
            clientVersion: '6.0.0',
          });
        }
        const now = new Date();
        const created: Rec = {
          id: randomUUID(),
          displayOrder: 0,
          capacity: null,
          notes: null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
          ...item,
        };
        this.kidsRooms.set(created.id, created);
        count += 1;
      }
      return { count };
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next = { ...this.kidsRooms.get(args.where.id)!, ...args.data, updatedAt: new Date() };
      this.kidsRooms.set(next.id, next);
      return next;
    },
  };

  readonly kidsChildProfile = {
    findUnique: async (args: {
      where: { churchId_childPersonId: { churchId: string; childPersonId: string } };
    }) =>
      this.kidsProfiles.get(
        `${args.where.churchId_childPersonId.churchId}:${args.where.churchId_childPersonId.childPersonId}`,
      ) ?? null,
    findMany: async (args: { where: { churchId: string; childPersonId?: { in: string[] } } }) =>
      Array.from(this.kidsProfiles.values()).filter((p) => {
        if (p.churchId !== args.where.churchId) return false;
        if (args.where.childPersonId?.in) {
          return args.where.childPersonId.in.includes(p.childPersonId as string);
        }
        return true;
      }),
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        allergies: null,
        medicalNotes: null,
        specialNeeds: null,
        defaultRoomId: null,
        internalNotes: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsProfiles.set(`${created.churchId}:${created.childPersonId}`, created);
      return created;
    },
    upsert: async (args: {
      where: { churchId_childPersonId: { churchId: string; childPersonId: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const key = `${args.where.churchId_childPersonId.churchId}:${args.where.churchId_childPersonId.childPersonId}`;
      const existing = this.kidsProfiles.get(key);
      const now = new Date();
      const next: Rec = existing
        ? { ...existing, ...args.update, updatedAt: now }
        : {
            id: randomUUID(),
            allergies: null,
            medicalNotes: null,
            specialNeeds: null,
            defaultRoomId: null,
            internalNotes: null,
            createdAt: now,
            updatedAt: now,
            ...args.create,
          };
      this.kidsProfiles.set(key, next);
      return next;
    },
  };

  readonly kidsServiceSchedule = {
    findFirst: async (args: { where: { id?: string; churchId?: string; isActive?: boolean } }) =>
      Array.from(this.kidsServiceSchedules.values()).find((s) => {
        if (args.where.id && s.id !== args.where.id) return false;
        if (args.where.churchId && s.churchId !== args.where.churchId) return false;
        if (args.where.isActive !== undefined && s.isActive !== args.where.isActive) return false;
        return true;
      }) ?? null,
    findMany: async (args: { where: { churchId: string; isActive?: boolean } }) =>
      Array.from(this.kidsServiceSchedules.values()).filter((s) => {
        if (s.churchId !== args.where.churchId) return false;
        if (args.where.isActive !== undefined && s.isActive !== args.where.isActive) return false;
        return true;
      }),
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        isActive: true,
        displayOrder: 0,
        notes: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsServiceSchedules.set(created.id, created);
      return created;
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const existing = this.kidsServiceSchedules.get(args.where.id)!;
      const next: Rec = { ...existing, ...args.data, updatedAt: new Date() };
      this.kidsServiceSchedules.set(next.id, next);
      return next;
    },
    delete: async (args: { where: { id: string } }) => {
      const existing = this.kidsServiceSchedules.get(args.where.id)!;
      this.kidsServiceSchedules.delete(args.where.id);
      return existing;
    },
  };

  readonly kidsCheckinSession = {
    findFirst: async (args: {
      where: {
        id?: string;
        churchId: string;
        scheduleId?: string;
        sessionDate?: Date;
      };
    }) => {
      return (
        Array.from(this.kidsSessions.values()).find((s) => {
          if (s.churchId !== args.where.churchId) return false;
          if (args.where.id && s.id !== args.where.id) return false;
          if (args.where.scheduleId && s.scheduleId !== args.where.scheduleId) return false;
          if (
            args.where.sessionDate &&
            (s.sessionDate as Date).toISOString().slice(0, 10) !==
              args.where.sessionDate.toISOString().slice(0, 10)
          ) {
            return false;
          }
          return true;
        }) ?? null
      );
    },
    findMany: async (args: {
      where: {
        churchId: string;
        status?: PrismaKidsSessionStatus;
        isHiddenFromHistory?: boolean;
        scheduleId?: string | { in: string[] };
        sessionDate?: Date | { gte: Date };
        scheduledCloseAt?: { lte: Date };
      };
    }) =>
      Array.from(this.kidsSessions.values()).filter((s) => {
        if (s.churchId !== args.where.churchId) return false;
        if (args.where.status && s.status !== args.where.status) return false;
        if (
          args.where.isHiddenFromHistory !== undefined &&
          s.isHiddenFromHistory !== args.where.isHiddenFromHistory
        ) {
          return false;
        }
        if (typeof args.where.scheduleId === 'string') {
          if (s.scheduleId !== args.where.scheduleId) return false;
        } else if (args.where.scheduleId?.in) {
          if (!args.where.scheduleId.in.includes(s.scheduleId as string)) return false;
        }
        if (args.where.sessionDate instanceof Date) {
          if (
            (s.sessionDate as Date).toISOString().slice(0, 10) !==
            args.where.sessionDate.toISOString().slice(0, 10)
          ) {
            return false;
          }
        } else if (args.where.sessionDate?.gte) {
          if ((s.sessionDate as Date) < args.where.sessionDate.gte) return false;
        }
        if (args.where.scheduledCloseAt?.lte) {
          if (
            !(s.scheduledCloseAt instanceof Date) ||
            s.scheduledCloseAt > args.where.scheduledCloseAt.lte
          ) {
            return false;
          }
        }
        return true;
      }),
    create: async (args: { data: Record<string, unknown> }) => {
      const scheduleId = (args.data.scheduleId as string | null) ?? null;
      const sessionDate = args.data.sessionDate as Date;
      const churchId = args.data.churchId as string;
      if (scheduleId) {
        const dup = Array.from(this.kidsSessions.values()).find(
          (s) =>
            s.churchId === churchId &&
            s.scheduleId === scheduleId &&
            (s.sessionDate as Date).toISOString().slice(0, 10) ===
              sessionDate.toISOString().slice(0, 10),
        );
        if (dup) {
          throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
            code: 'P2002',
            clientVersion: '6.0.0',
          });
        }
      }
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        scheduleId: null,
        startTime: null,
        autoCloseTime: null,
        scheduledCloseAt: null,
        safetyCloseAt: null,
        openedAutomatically: false,
        closeReason: null,
        isHiddenFromHistory: false,
        extendedMinutesTotal: 0,
        status: PrismaKidsSessionStatus.OPEN,
        nextPickupNumber: 1,
        notes: null,
        closedAt: null,
        closedByUserId: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsSessions.set(created.id, created);
      return created;
    },
    update: async (args: {
      where: { id: string };
      data: {
        nextPickupNumber?: { increment: number };
        extendedMinutesTotal?: { increment: number };
        [k: string]: unknown;
      };
    }) => {
      const existing = this.kidsSessions.get(args.where.id)!;
      const next: Rec = { ...existing, ...args.data, updatedAt: new Date() };
      if (args.data.nextPickupNumber && typeof args.data.nextPickupNumber === 'object') {
        next.nextPickupNumber =
          (existing.nextPickupNumber as number) + args.data.nextPickupNumber.increment;
      }
      if (args.data.extendedMinutesTotal && typeof args.data.extendedMinutesTotal === 'object') {
        next.extendedMinutesTotal =
          ((existing.extendedMinutesTotal as number) ?? 0) +
          args.data.extendedMinutesTotal.increment;
      }
      this.kidsSessions.set(next.id, next);
      return next;
    },
    delete: async (args: { where: { id: string } }) => {
      const existing = this.kidsSessions.get(args.where.id)!;
      this.kidsSessions.delete(args.where.id);
      for (const [id, c] of this.kidsCheckins.entries()) {
        if (c.sessionId === args.where.id) this.kidsCheckins.delete(id);
      }
      for (const [id, a] of this.kidsAlerts.entries()) {
        if (a.sessionId === args.where.id) this.kidsAlerts.delete(id);
      }
      return existing;
    },
  };

  readonly kidsCheckin = {
    findFirst: async (args: {
      where: {
        id?: string;
        churchId?: string;
        sessionId?: string;
        childPersonId?: string;
        status?: PrismaKidsCheckinStatus;
      };
    }) => {
      return (
        Array.from(this.kidsCheckins.values()).find((c) => {
          if (args.where.id && c.id !== args.where.id) return false;
          if (args.where.churchId && c.churchId !== args.where.churchId) return false;
          if (args.where.sessionId && c.sessionId !== args.where.sessionId) return false;
          if (args.where.childPersonId && c.childPersonId !== args.where.childPersonId)
            return false;
          if (args.where.status && c.status !== args.where.status) return false;
          return true;
        }) ?? null
      );
    },
    findMany: async (args: {
      where: {
        churchId: string;
        sessionId?: string | { in: string[] };
        status?: PrismaKidsCheckinStatus;
      };
    }) =>
      Array.from(this.kidsCheckins.values()).filter((c) => {
        if (c.churchId !== args.where.churchId) return false;
        if (typeof args.where.sessionId === 'string') {
          if (c.sessionId !== args.where.sessionId) return false;
        } else if (args.where.sessionId?.in) {
          if (!args.where.sessionId.in.includes(c.sessionId as string)) return false;
        }
        if (args.where.status && c.status !== args.where.status) return false;
        return true;
      }),
    count: async (args: {
      where: { churchId: string; sessionId: string; status: PrismaKidsCheckinStatus };
    }) =>
      Array.from(this.kidsCheckins.values()).filter(
        (c) =>
          c.churchId === args.where.churchId &&
          c.sessionId === args.where.sessionId &&
          c.status === args.where.status,
      ).length,
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        status: PrismaKidsCheckinStatus.CHECKED_IN,
        droppedOffByPersonId: null,
        droppedOffByName: null,
        checkedInAt: now,
        checkedOutByPersonId: null,
        checkedOutByName: null,
        checkedOutByUserId: null,
        checkedOutAt: null,
        checkinNotes: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsCheckins.set(created.id, created);
      return created;
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next = {
        ...this.kidsCheckins.get(args.where.id)!,
        ...args.data,
        updatedAt: new Date(),
      };
      this.kidsCheckins.set(next.id, next);
      return next;
    },
  };

  readonly kidsParentAlert = {
    findFirst: async (args: {
      where: {
        id?: string;
        churchId?: string;
        checkinId?: string;
        OR?: Array<{ status?: PrismaKidsAlertStatus; triggeredAt?: { gte: Date } }>;
        status?: { in: PrismaKidsAlertStatus[] };
      };
    }) => {
      const found = Array.from(this.kidsAlerts.values()).find((a) => {
        if (args.where.id && a.id !== args.where.id) return false;
        if (args.where.churchId && a.churchId !== args.where.churchId) return false;
        if (args.where.checkinId && a.checkinId !== args.where.checkinId) return false;
        if (
          args.where.status?.in &&
          !args.where.status.in.includes(a.status as PrismaKidsAlertStatus)
        ) {
          return false;
        }
        if (args.where.OR) {
          return args.where.OR.some((clause) => {
            if (clause.status && a.status !== clause.status) return false;
            if (clause.triggeredAt?.gte && (a.triggeredAt as Date) < clause.triggeredAt.gte) {
              return false;
            }
            return true;
          });
        }
        return true;
      });
      if (!found) return null;
      return {
        ...found,
        room: { name: this.kidsRooms.get(found.roomId as string)?.name ?? 'Sala' },
      };
    },
    findMany: async (args: {
      where: {
        churchId: string;
        sessionId?: string | { in: string[] };
        status?: PrismaKidsAlertStatus | { in: PrismaKidsAlertStatus[] };
      };
    }) =>
      Array.from(this.kidsAlerts.values())
        .filter((a) => {
          if (a.churchId !== args.where.churchId) return false;
          if (typeof args.where.sessionId === 'string') {
            if (a.sessionId !== args.where.sessionId) return false;
          } else if (args.where.sessionId?.in) {
            if (!args.where.sessionId.in.includes(a.sessionId as string)) return false;
          }
          if (typeof args.where.status === 'string') {
            if (a.status !== args.where.status) return false;
          } else if (args.where.status?.in) {
            if (!args.where.status.in.includes(a.status as PrismaKidsAlertStatus)) return false;
          }
          return true;
        })
        .map((a) => ({
          ...a,
          room: { name: this.kidsRooms.get(a.roomId as string)?.name ?? 'Sala' },
        })),
    count: async (args: {
      where: {
        churchId: string;
        sessionId?: string;
        status?: PrismaKidsAlertStatus | { in: PrismaKidsAlertStatus[] };
      };
    }) =>
      Array.from(this.kidsAlerts.values()).filter((a) => {
        if (a.churchId !== args.where.churchId) return false;
        if (args.where.sessionId && a.sessionId !== args.where.sessionId) return false;
        if (typeof args.where.status === 'string') {
          if (a.status !== args.where.status) return false;
        } else if (args.where.status?.in) {
          if (!args.where.status.in.includes(a.status as PrismaKidsAlertStatus)) return false;
        }
        return true;
      }).length,
    create: async (args: { data: Record<string, unknown> }) => {
      const now = new Date();
      const created: Rec = {
        id: randomUUID(),
        reason: PrismaKidsAlertReason.OTHER,
        internalNote: null,
        status: PrismaKidsAlertStatus.PENDING,
        triggeredAt: now,
        displayedAt: null,
        displayedBySource: null,
        resolvedAt: null,
        resolvedByUserId: null,
        createdAt: now,
        updatedAt: now,
        ...args.data,
      };
      this.kidsAlerts.set(created.id, created);
      return {
        ...created,
        room: { name: this.kidsRooms.get(created.roomId as string)?.name ?? 'Sala' },
      };
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      const next: Rec = {
        ...this.kidsAlerts.get(args.where.id)!,
        ...args.data,
        updatedAt: new Date(),
      };
      this.kidsAlerts.set(next.id, next);
      return {
        ...next,
        room: { name: this.kidsRooms.get(next.roomId as string)?.name ?? 'Sala' },
      };
    },
    updateMany: async (args: {
      where: {
        churchId: string;
        checkinId?: string;
        status?: { in: PrismaKidsAlertStatus[] };
      };
      data: Record<string, unknown>;
    }) => {
      let count = 0;
      for (const [id, alert] of this.kidsAlerts.entries()) {
        if (alert.churchId !== args.where.churchId) continue;
        if (args.where.checkinId && alert.checkinId !== args.where.checkinId) continue;
        if (
          args.where.status?.in &&
          !args.where.status.in.includes(alert.status as PrismaKidsAlertStatus)
        ) {
          continue;
        }
        this.kidsAlerts.set(id, { ...alert, ...args.data, updatedAt: new Date() });
        count += 1;
      }
      return { count };
    },
  };
}

class FakeTokenVerifier implements AuthTokenVerifier {
  private readonly tokens: Record<string, VerifiedAuthToken> = {
    'token-admin': {
      subject: 'sub-admin',
      email: 'admin@igreja.com',
      name: 'Admin',
      emailVerified: true,
    },
    'token-leader': {
      subject: 'sub-leader',
      email: 'leader@igreja.com',
      name: 'Líder',
      emailVerified: true,
    },
    'token-vol': {
      subject: 'sub-vol',
      email: 'vol@igreja.com',
      name: 'Voluntária',
      emailVerified: true,
    },
    'token-media': {
      subject: 'sub-media',
      email: 'media@igreja.com',
      name: 'Mídia',
      emailVerified: true,
    },
    'token-parent': {
      subject: 'sub-parent',
      email: 'pai@igreja.com',
      name: 'Pai',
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

describe('KidsCheckinModule (E2E)', () => {
  let app: INestApplication;
  let prisma: InMemoryKidsPrisma;

  beforeAll(async () => {
    prisma = new InMemoryKidsPrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useClass(FakeTokenVerifier)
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
    prisma.reset();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('runs complete Sunday lifecycle with ADMIN privacy settings, parent care, visitor express, alert cooldown, MEDIA redaction, checkout, and multi-church isolation', async () => {
    // 1. Non-ADMIN cannot edit alert privacy settings
    await request(app.getHttpServer())
      .patch('/api/v1/kids/settings')
      .set('Authorization', 'Bearer token-leader')
      .send({ alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME })
      .expect(403);

    // 2. ADMIN sets CODE_AND_FIRST_NAME
    const settingsRes = await request(app.getHttpServer())
      .patch('/api/v1/kids/settings')
      .set('Authorization', 'Bearer token-admin')
      .send({
        alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
        alertPrefix: 'Infantil',
        alertDefaultDurationSeconds: 25,
      })
      .expect(200);
    expect(settingsRes.body.alertDisplayMode).toBe(KidsAlertDisplayMode.CODE_AND_FIRST_NAME);

    // 3. Leader seeds 4 default rooms idempotently
    const seed1 = await request(app.getHttpServer())
      .post('/api/v1/kids/rooms/seed-defaults')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(seed1.body.createdCount).toBe(4);
    const jardimRoom = seed1.body.rooms.find((r: { slug: string }) => r.slug === 'jardim');

    const seed2 = await request(app.getHttpServer())
      .post('/api/v1/kids/rooms/seed-defaults')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);
    expect(seed2.body.createdCount).toBe(0);

    // 4. Leader adds VOLUNTEER and MEDIA to kids team
    await request(app.getHttpServer())
      .post('/api/v1/kids/team')
      .set('Authorization', 'Bearer token-leader')
      .send({ personId: '550e8400-e29b-41d4-a716-446655440022', role: KidsTeamRole.VOLUNTEER })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/kids/team')
      .set('Authorization', 'Bearer token-leader')
      .send({ personId: '550e8400-e29b-41d4-a716-446655440023', role: KidsTeamRole.MEDIA })
      .expect(201);

    // 5. Parent registers child and fills allergies via /kids/me/children/:id/care
    const depRes = await request(app.getHttpServer())
      .post('/api/v1/people/me/dependents')
      .set('Authorization', 'Bearer token-parent')
      .send({
        fullName: 'Pedro Henrique Silva',
        displayName: 'Pedro',
        birthDate: '2022-05-10',
        gender: PersonGender.MALE,
      })
      .expect(201);
    const childId = depRes.body.dependentPersonId as string;

    const careRes = await request(app.getHttpServer())
      .put(`/api/v1/kids/me/children/${childId}/care`)
      .set('Authorization', 'Bearer token-parent')
      .send({ allergies: 'Amendoim', medicalNotes: 'Evitar corantes' })
      .expect(200);
    expect(careRes.body.allergies).toBe('Amendoim');
    expect(careRes.body).not.toHaveProperty('internalNotes');

    // 6. Volunteer opens Sunday session
    const sessionRes = await request(app.getHttpServer())
      .post('/api/v1/kids/sessions')
      .set('Authorization', 'Bearer token-vol')
      .send({ title: 'Culto Domingo Manhã', sessionDate: '2026-12-20', startTime: '09:30' })
      .expect(201);
    const sessionId = sessionRes.body.id as string;

    // 6b. Children search returns only children (no adults) even before any check-in
    const initialChildrenRes = await request(app.getHttpServer())
      .get(`/api/v1/kids/children?sessionId=${sessionId}`)
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(
      initialChildrenRes.body.data.map((c: { childPersonId: string }) => c.childPersonId),
    ).toEqual([childId]);

    const guardianSearchRes = await request(app.getHttpServer())
      .get(`/api/v1/kids/children?search=Carlos&sessionId=${sessionId}`)
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(
      guardianSearchRes.body.data.map((c: { childPersonId: string }) => c.childPersonId),
    ).toEqual([childId]);

    // 7. Volunteer checks in registered child (#01) and blocks duplicate check-in
    const c1 = await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${sessionId}/checkins`)
      .set('Authorization', 'Bearer token-vol')
      .send({ childPersonId: childId, roomId: jardimRoom.id })
      .expect(201);
    expect(c1.body.pickupCode).toBe('01');
    expect(c1.body.care.allergies).toBe('Amendoim');

    await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${sessionId}/checkins`)
      .set('Authorization', 'Bearer token-vol')
      .send({ childPersonId: childId, roomId: jardimRoom.id })
      .expect(409);

    // 8. Volunteer does quick visitor check-in (#02)
    const c2 = await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${sessionId}/quick-visitor-checkin`)
      .set('Authorization', 'Bearer token-vol')
      .send({
        childFullName: 'Sofia Costa',
        childApproximateAgeYears: 4,
        allergies: 'Lactose',
        guardianFullName: 'Fernanda Costa',
        guardianPhone: '11988887777',
        roomId: jardimRoom.id,
      })
      .expect(201);
    expect(c2.body.pickupCode).toBe('02');
    expect(c2.body.childAffiliation).toBe(PersonAffiliation.VISITOR);

    // 8b. Children search now includes registered + visitor children, never adults/guardians
    const afterVisitorChildrenRes = await request(app.getHttpServer())
      .get(`/api/v1/kids/children?sessionId=${sessionId}`)
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    const afterVisitorNames = afterVisitorChildrenRes.body.data.map(
      (c: { fullName: string }) => c.fullName,
    );
    expect(afterVisitorNames).toHaveLength(2);
    expect(afterVisitorNames).toEqual(
      expect.arrayContaining(['Pedro Henrique Silva', 'Sofia Costa']),
    );
    expect(afterVisitorNames).not.toContain('Fernanda Costa');
    expect(afterVisitorNames).not.toContain('Carlos Pai');
    expect(afterVisitorNames).not.toContain('Voluntária Clara');
    expect(afterVisitorNames).not.toContain('Operador Mídia');

    // 8c. Editing registered child (CHURCH) check-in is blocked with 422; editing visitor succeeds (200)
    await request(app.getHttpServer())
      .patch(`/api/v1/kids/checkins/${c1.body.id}/visitor`)
      .set('Authorization', 'Bearer token-vol')
      .send({ childFullName: 'Pedro Editado' })
      .expect(422);

    const primariosRoom = seed1.body.rooms.find((r: { slug: string }) => r.slug === 'primarios');
    const editedVisitorRes = await request(app.getHttpServer())
      .patch(`/api/v1/kids/checkins/${c2.body.id}/visitor`)
      .set('Authorization', 'Bearer token-vol')
      .send({
        childFullName: 'Sofia Costa Editada',
        guardianPhone: '11977776666',
        allergies: 'Sem lactose',
        roomId: primariosRoom.id,
        checkinNotes: 'Ajuste de cadastro',
      })
      .expect(200);
    expect(editedVisitorRes.body).toMatchObject({
      childFullName: 'Sofia Costa Editada',
      roomId: primariosRoom.id,
      checkinNotes: 'Ajuste de cadastro',
      care: expect.objectContaining({ allergies: 'Sem lactose' }),
    });
    expect(editedVisitorRes.body.guardians[0]?.phone).toBe('11977776666');

    // 8d. Cancelling an erroneous check-in removes it from active count
    const c3 = await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${sessionId}/quick-visitor-checkin`)
      .set('Authorization', 'Bearer token-vol')
      .send({
        childFullName: 'Erro Checkin',
        childApproximateAgeYears: 3,
        guardianFullName: 'Resp Erro',
        roomId: jardimRoom.id,
      })
      .expect(201);
    const cancelledC3 = await request(app.getHttpServer())
      .post(`/api/v1/kids/checkins/${c3.body.id}/cancel`)
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(cancelledC3.body.status).toBe(KidsCheckinStatus.CANCELLED);

    // Multi-church isolation: cannot use churchB room
    await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${sessionId}/checkins`)
      .set('Authorization', 'Bearer token-vol')
      .send({
        childPersonId: c2.body.childPersonId,
        roomId: '550e8400-e29b-41d4-a716-446655440095',
      })
      .expect(404);

    // 9. Volunteer triggers alert (first name only, no surname/reason) & hits 30s cooldown
    const alertRes = await request(app.getHttpServer())
      .post(`/api/v1/kids/checkins/${c1.body.id}/alerts`)
      .set('Authorization', 'Bearer token-vol')
      .send({ reason: KidsAlertReason.HEALTH_URGENT, internalNote: 'Febre leve' })
      .expect(201);
    expect(alertRes.body.displayMessage).toBe(
      'Infantil (Jardim) — Responsável por Pedro (#01), favor comparecer',
    );
    expect(alertRes.body.displayMessage).not.toContain('Silva');
    expect(alertRes.body.displayMessage).not.toContain('Febre');

    const cooldownRes = await request(app.getHttpServer())
      .post(`/api/v1/kids/checkins/${c1.body.id}/alerts`)
      .set('Authorization', 'Bearer token-vol')
      .send({})
      .expect(409);
    expect(cooldownRes.body.error.details).toEqual({ reason: 'ALERT_COOLDOWN_ACTIVE' });

    // 10. MEDIA sees Central de Avisos with redacted reason/internalNote, and gets 403 on session detail
    await request(app.getHttpServer())
      .get(`/api/v1/kids/sessions/${sessionId}`)
      .set('Authorization', 'Bearer token-media')
      .expect(403);

    const mediaAlerts = await request(app.getHttpServer())
      .get('/api/v1/kids/alerts?status=ACTIVE')
      .set('Authorization', 'Bearer token-media')
      .expect(200);
    expect(mediaAlerts.body.data).toHaveLength(1);
    expect(mediaAlerts.body.data[0].reason).toBeNull();
    expect(mediaAlerts.body.data[0].internalNote).toBeNull();

    await request(app.getHttpServer())
      .patch(`/api/v1/kids/alerts/${alertRes.body.id}/display`)
      .set('Authorization', 'Bearer token-media')
      .expect(200);

    // 11. Checkout resolves active alert automatically
    const out1 = await request(app.getHttpServer())
      .post(`/api/v1/kids/checkins/${c1.body.id}/checkout`)
      .set('Authorization', 'Bearer token-vol')
      .send({ checkedOutByPersonId: '550e8400-e29b-41d4-a716-446655440024' })
      .expect(200);
    expect(out1.body.status).toBe(KidsCheckinStatus.CHECKED_OUT);

    const allAlerts = await request(app.getHttpServer())
      .get('/api/v1/kids/alerts?status=ALL')
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(allAlerts.body.data[0].status).toBe(KidsAlertStatus.RESOLVED);

    // 12. Closing session with 1 active check-in warns with 409; force close succeeds
    await request(app.getHttpServer())
      .patch(`/api/v1/kids/sessions/${sessionId}/close`)
      .set('Authorization', 'Bearer token-vol')
      .send({})
      .expect(409);

    const closed = await request(app.getHttpServer())
      .patch(`/api/v1/kids/sessions/${sessionId}/close`)
      .set('Authorization', 'Bearer token-vol')
      .send({ forceCloseWithActiveCheckins: true })
      .expect(200);
    expect(closed.body.status).toBe(KidsSessionStatus.CLOSED);
  });

  it('handles weekly schedules, open-now, extend, 2-stage auto-close, hidden empty history, and multi-church isolation', async () => {
    // Seed volunteer Clara (...0022) because beforeEach resets InMemoryKidsPrisma
    await request(app.getHttpServer())
      .post('/api/v1/kids/team')
      .set('Authorization', 'Bearer token-admin')
      .send({ personId: '550e8400-e29b-41d4-a716-446655440022', role: KidsTeamRole.VOLUNTEER })
      .expect(201);

    // VOLUNTEER cannot create schedules (403)
    await request(app.getHttpServer())
      .post('/api/v1/kids/schedules')
      .set('Authorization', 'Bearer token-vol')
      .send({
        title: 'Tentativa Voluntário',
        dayOfWeek: 0,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '12:00',
      })
      .expect(403);

    // ADMIN creates weekly schedule for today (future window so open-now & cancel-opening can be tested deterministically)
    const todayParts = getZonedDateParts(new Date(), 'America/Sao_Paulo');
    const formatHm = (totalMinutes: number) =>
      `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
    const startMins = Math.min(23 * 60 + 20, todayParts.minutesOfDay + 60);
    const closeMins = Math.min(23 * 60 + 55, startMins + 30);

    const otherDayScheduleRes = await request(app.getHttpServer())
      .post('/api/v1/kids/schedules')
      .set('Authorization', 'Bearer token-admin')
      .send({
        title: 'Outro Dia',
        dayOfWeek: (todayParts.dayOfWeek + 2) % 7,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '12:00',
      })
      .expect(201);
    const otherDayScheduleId = otherDayScheduleRes.body.id as string;

    // Cannot use open-now on another day of the week
    await request(app.getHttpServer())
      .post(`/api/v1/kids/schedules/${otherDayScheduleId}/open-now`)
      .set('Authorization', 'Bearer token-vol')
      .expect(409);

    const schRes = await request(app.getHttpServer())
      .post('/api/v1/kids/schedules')
      .set('Authorization', 'Bearer token-admin')
      .send({
        title: 'Culto Domingo Manhã',
        dayOfWeek: todayParts.dayOfWeek,
        startTime: formatHm(startMins),
        openMinutesBefore: 15,
        autoCloseTime: formatHm(closeMins),
      })
      .expect(201);
    const scheduleId = schRes.body.id as string;
    expect(schRes.body.openTime).toBe(formatHm(startMins - 15));

    // Church A cannot see, edit, or delete Church B schedule (multi-church isolation)
    const churchBScheduleId = randomUUID();
    prisma.kidsServiceSchedules.set(churchBScheduleId, {
      id: churchBScheduleId,
      churchId: CHURCH_B_ID,
      title: 'Culto Igreja B',
      dayOfWeek: 0,
      startTime: '10:00',
      openMinutesBefore: 30,
      autoCloseTime: '12:00',
      isActive: true,
      displayOrder: 0,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const churchAList = await request(app.getHttpServer())
      .get('/api/v1/kids/schedules')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);
    expect(churchAList.body.data.map((s: { id: string }) => s.id)).toEqual([
      otherDayScheduleId,
      scheduleId,
    ]);

    await request(app.getHttpServer())
      .patch(`/api/v1/kids/schedules/${churchBScheduleId}`)
      .set('Authorization', 'Bearer token-admin')
      .send({ title: 'Invadido' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/kids/schedules/${churchBScheduleId}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(404);

    // VOLUNTEER opens scheduled occurrence ahead of time (idempotent)
    const opened1 = await request(app.getHttpServer())
      .post(`/api/v1/kids/schedules/${scheduleId}/open-now`)
      .set('Authorization', 'Bearer token-vol')
      .expect(201);
    const accidentalSessionId = opened1.body.id as string;
    expect(opened1.body.scheduleId).toBe(scheduleId);
    expect(opened1.body.openedAutomatically).toBe(false);
    expect(opened1.body.canCancelOpening).toBe(true);

    // Cancel accidental opening frees the scheduled occurrence without polluting history
    await request(app.getHttpServer())
      .delete(`/api/v1/kids/sessions/${accidentalSessionId}`)
      .set('Authorization', 'Bearer token-vol')
      .expect(204);

    // Re-open the same occurrence succeeds (not lost!)
    const reopened = await request(app.getHttpServer())
      .post(`/api/v1/kids/schedules/${scheduleId}/open-now`)
      .set('Authorization', 'Bearer token-vol')
      .expect(201);
    const sessionId = reopened.body.id as string;
    expect(sessionId).not.toBe(accidentalSessionId);

    const opened2 = await request(app.getHttpServer())
      .post(`/api/v1/kids/schedules/${scheduleId}/open-now`)
      .set('Authorization', 'Bearer token-vol')
      .expect(201);
    expect(opened2.body.id).toBe(sessionId);

    // VOLUNTEER extends +30 min
    const extended = await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${sessionId}/extend`)
      .set('Authorization', 'Bearer token-vol')
      .send({ minutes: 30 })
      .expect(200);
    expect(extended.body.extendedMinutesTotal).toBe(30);

    // Close with 0 check-ins -> hidden from history by default, still blocks reopen today
    const closed = await request(app.getHttpServer())
      .patch(`/api/v1/kids/sessions/${sessionId}/close`)
      .set('Authorization', 'Bearer token-vol')
      .send({})
      .expect(200);
    expect(closed.body.isHiddenFromHistory).toBe(true);

    const visibleSessions = await request(app.getHttpServer())
      .get('/api/v1/kids/sessions')
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(visibleSessions.body.data).toHaveLength(0);

    const allSessions = await request(app.getHttpServer())
      .get('/api/v1/kids/sessions?includeHidden=true')
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(allSessions.body.data).toHaveLength(1);

    await request(app.getHttpServer())
      .post(`/api/v1/kids/schedules/${scheduleId}/open-now`)
      .set('Authorization', 'Bearer token-vol')
      .expect(409);

    // 2-stage auto-close: overdue session with 1 active check-in stays OPEN (isAwaitingCheckoutClose)
    // and closes automatically with AUTO_AFTER_LAST_CHECKOUT upon last checkout
    await request(app.getHttpServer())
      .post('/api/v1/kids/rooms/seed-defaults')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);
    const roomsRes = await request(app.getHttpServer())
      .get('/api/v1/kids/rooms')
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    const jardimRoomId = roomsRes.body.data.find((r: { slug: string }) => r.slug === 'jardim')
      .id as string;

    const stageSessionRes = await request(app.getHttpServer())
      .post('/api/v1/kids/sessions')
      .set('Authorization', 'Bearer token-vol')
      .send({
        title: 'Culto Estágio 2',
        sessionDate: '2026-12-28',
        startTime: '09:30',
        autoCloseTime: '12:00',
      })
      .expect(201);
    const stageSessionId = stageSessionRes.body.id as string;

    const activeCheckin = await request(app.getHttpServer())
      .post(`/api/v1/kids/sessions/${stageSessionId}/quick-visitor-checkin`)
      .set('Authorization', 'Bearer token-vol')
      .send({
        childFullName: 'Lucas Visitante',
        childApproximateAgeYears: 4,
        guardianFullName: 'Marcos Visitante',
        roomId: jardimRoomId,
      })
      .expect(201);

    // Move scheduledCloseAt into the past (safetyCloseAt still in the future)
    const stageSessionRec = prisma.kidsSessions.get(stageSessionId)!;
    stageSessionRec.scheduledCloseAt = new Date(Date.now() - 5 * 60_000);
    stageSessionRec.safetyCloseAt = new Date(Date.now() + 115 * 60_000);

    const detailWhileAwaiting = await request(app.getHttpServer())
      .get(`/api/v1/kids/sessions/${stageSessionId}`)
      .set('Authorization', 'Bearer token-vol')
      .expect(200);
    expect(detailWhileAwaiting.body.session.status).toBe(KidsSessionStatus.OPEN);
    expect(detailWhileAwaiting.body.session.isAwaitingCheckoutClose).toBe(true);

    // Last checkout closes session automatically
    await request(app.getHttpServer())
      .post(`/api/v1/kids/checkins/${activeCheckin.body.id}/checkout`)
      .set('Authorization', 'Bearer token-vol')
      .send({ checkedOutByName: 'Marcos Visitante' })
      .expect(200);

    const closedStage = prisma.kidsSessions.get(stageSessionId)!;
    expect(closedStage.status).toBe(PrismaKidsSessionStatus.CLOSED);
    expect(closedStage.closeReason).toBe('AUTO_AFTER_LAST_CHECKOUT');

    // ADMIN deletes schedule cleanly
    await request(app.getHttpServer())
      .delete(`/api/v1/kids/schedules/${scheduleId}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(204);
  });
});
