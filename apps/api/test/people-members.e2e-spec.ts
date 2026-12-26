import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ErrorCode,
  FamilyMemberRole,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
  normalizeEmail,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  FamilyMemberRole as PrismaFamilyMemberRole,
  GuardianRelationship as PrismaGuardianRelationship,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  PersonMaritalStatus as PrismaPersonMaritalStatus,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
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
  birthMonth: number | null;
  affiliation: PrismaPersonAffiliation;
  membershipStatus: PrismaPersonMembershipStatus;
  maritalStatus: PrismaPersonMaritalStatus | null;
  isBaptized: boolean | null;
  baptismDate: Date | null;
  joinedChurchAt: Date | null;
  addressZipCode: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  addressNeighborhood: string | null;
  addressCity: string | null;
  addressState: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredFamily {
  id: string;
  churchId: string;
  name: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredFamilyMember {
  id: string;
  churchId: string;
  familyId: string;
  personId: string;
  role: PrismaFamilyMemberRole;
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

class InMemoryPeopleMembersPrismaService {
  private churches = new Map<string, StoredChurch>();
  private users = new Map<string, StoredUser>();
  private memberships = new Map<string, StoredMembership>();
  private people = new Map<string, StoredPerson>();
  private families = new Map<string, StoredFamily>();
  private familyMembers = new Map<string, StoredFamilyMember>();
  private personGuardians = new Map<string, StoredPersonGuardian>();

  reset(): void {
    this.churches.clear();
    this.users.clear();
    this.memberships.clear();
    this.people.clear();
    this.families.clear();
    this.familyMembers.clear();
    this.personGuardians.clear();
  }

  seedBase(): void {
    const now = new Date('2026-12-25T16:00:00.000Z');
    this.churches.set(CHURCH_A_ID, {
      id: CHURCH_A_ID,
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    });
    this.churches.set(CHURCH_B_ID, {
      id: CHURCH_B_ID,
      name: 'Outra Igreja',
      slug: 'outra-igreja',
      timezone: 'America/Sao_Paulo',
    });
    this.users.set(CHURCH_B_USER_ID, {
      id: CHURCH_B_USER_ID,
      authUserId: 'sub-church-b',
      email: 'outro@outraigreja.com',
      name: 'Membro Outra Igreja',
      avatarUrl: null,
      isActive: true,
    });
    this.memberships.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_B_ID,
      userId: CHURCH_B_USER_ID,
      role: PrismaChurchRole.ADMIN,
    });
    this.people.set(CHURCH_B_PERSON_ID, {
      id: CHURCH_B_PERSON_ID,
      churchId: CHURCH_B_ID,
      userId: CHURCH_B_USER_ID,
      fullName: 'Pessoa Outra Igreja',
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      birthMonth: null,
      affiliation: PrismaPersonAffiliation.CHURCH,
      membershipStatus: PrismaPersonMembershipStatus.MEMBER,
      maritalStatus: null,
      isBaptized: null,
      baptismDate: null,
      joinedChurchAt: null,
      addressZipCode: null,
      addressStreet: null,
      addressNumber: null,
      addressComplement: null,
      addressNeighborhood: null,
      addressCity: null,
      addressState: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      email: 'outro@outraigreja.com',
      phone: null,
      notes: 'segredo-outra-igreja',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  seedUserWithRole(
    authUserId: string,
    email: string,
    name: string,
    role: PrismaChurchRole,
  ): string {
    const id = randomUUID();
    this.users.set(id, {
      id,
      authUserId,
      email: normalizeEmail(email),
      name,
      avatarUrl: null,
      isActive: true,
    });
    this.memberships.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      userId: id,
      role,
    });
    return id;
  }

  private attachPersonRelations(person: StoredPerson) {
    const membership =
      Array.from(this.familyMembers.values()).find((m) => m.personId === person.id) ?? null;
    const family = membership ? (this.families.get(membership.familyId) ?? null) : null;
    return {
      ...person,
      user: person.userId ? (this.users.get(person.userId) ?? null) : null,
      familyMembership: membership && family ? { ...membership, family } : null,
    };
  }

  private attachFamilyMembers(family: StoredFamily) {
    const members = Array.from(this.familyMembers.values())
      .filter((m) => m.familyId === family.id)
      .map((m) => ({
        ...m,
        person: this.people.get(m.personId)!,
      }))
      .filter((m) => Boolean(m.person));
    return { ...family, members };
  }

  private matchesPersonWhere(
    person: StoredPerson,
    where: Record<string, unknown> | undefined,
  ): boolean {
    if (!where) return true;
    if (where.churchId !== undefined && person.churchId !== where.churchId) return false;
    if (where.id !== undefined) {
      if (typeof where.id === 'string' && person.id !== where.id) return false;
      if (typeof where.id === 'object' && where.id !== null) {
        const cond = where.id as { in?: string[]; notIn?: string[] };
        if (cond.in && !cond.in.includes(person.id)) return false;
        if (cond.notIn && cond.notIn.includes(person.id)) return false;
      }
    }
    if (where.isActive !== undefined && person.isActive !== where.isActive) return false;
    if (where.gender !== undefined && person.gender !== where.gender) return false;
    if (where.affiliation !== undefined && person.affiliation !== where.affiliation) return false;
    if (where.membershipStatus !== undefined && person.membershipStatus !== where.membershipStatus)
      return false;
    if (where.maritalStatus !== undefined && person.maritalStatus !== where.maritalStatus)
      return false;
    if (where.isBaptized !== undefined && person.isBaptized !== where.isBaptized) return false;
    if (where.birthMonth !== undefined && person.birthMonth !== where.birthMonth) return false;
    if (where.userId !== undefined) {
      if (where.userId === null && person.userId !== null) return false;
      if (
        typeof where.userId === 'object' &&
        (where.userId as { not?: unknown }).not === null &&
        person.userId === null
      ) {
        return false;
      }
      if (typeof where.userId === 'string' && person.userId !== where.userId) return false;
    }
    if (where.familyMembership !== undefined) {
      const hasFam = Array.from(this.familyMembers.values()).some((m) => m.personId === person.id);
      const cond = where.familyMembership as { isNot?: unknown; is?: unknown };
      if ('isNot' in cond && cond.isNot === null && !hasFam) return false;
      if ('is' in cond && cond.is === null && hasFam) return false;
    }
    if (Array.isArray(where.OR)) {
      const ok = where.OR.some((clause: Record<string, { contains?: string }>) => {
        const [field, filter] = Object.entries(clause)[0] ?? [];
        const needle = filter?.contains?.toLowerCase();
        if (!field || !needle) return true;
        const val = (person as unknown as Record<string, unknown>)[field];
        return typeof val === 'string' && val.toLowerCase().includes(needle);
      });
      if (!ok) return false;
    }
    return true;
  }

  $transaction = async <T>(fn: (tx: this) => Promise<T>): Promise<T> => fn(this);

  church = {
    findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
      if (where.id) return this.churches.get(where.id) ?? null;
      return Array.from(this.churches.values()).find((c) => c.slug === where.slug) ?? null;
    },
  };

  user = {
    findUnique: async ({
      where,
      include,
    }: {
      where: { id?: string; authUserId?: string; email?: string };
      include?: { memberships?: unknown };
    }) => {
      const found = Array.from(this.users.values()).find(
        (u) =>
          (where.id && u.id === where.id) ||
          (where.authUserId && u.authUserId === where.authUserId) ||
          (where.email && u.email === where.email),
      );
      if (!found) return null;
      if (include?.memberships) {
        return {
          ...found,
          memberships: Array.from(this.memberships.values())
            .filter((m) => m.userId === found.id)
            .map((m) => ({ ...m, church: this.churches.get(m.churchId)! })),
        };
      }
      return found;
    },
  };

  churchMembership = {
    findUnique: async ({
      where,
    }: {
      where: { churchId_userId: { churchId: string; userId: string } };
    }) => {
      const found = Array.from(this.memberships.values()).find(
        (m) =>
          m.churchId === where.churchId_userId.churchId &&
          m.userId === where.churchId_userId.userId,
      );
      if (!found) return null;
      return {
        ...found,
        user: this.users.get(found.userId)!,
        church: this.churches.get(found.churchId)!,
      };
    },
    findMany: async ({ where }: { where: { churchId: string } }) =>
      Array.from(this.memberships.values())
        .filter((m) => m.churchId === where.churchId)
        .map((m) => ({ ...m, user: this.users.get(m.userId)! })),
  };

  person = {
    findMany: async ({
      where,
      skip = 0,
      take,
    }: {
      where?: Record<string, unknown>;
      skip?: number;
      take?: number;
    }) => {
      const list = Array.from(this.people.values())
        .filter((p) => this.matchesPersonWhere(p, where))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
      const sliced = take !== undefined ? list.slice(skip, skip + take) : list.slice(skip);
      return sliced.map((p) => this.attachPersonRelations(p));
    },
    count: async ({ where }: { where?: Record<string, unknown> }) =>
      Array.from(this.people.values()).filter((p) => this.matchesPersonWhere(p, where)).length,
    findFirst: async ({ where }: { where?: Record<string, unknown> }) => {
      const found = Array.from(this.people.values()).find((p) => this.matchesPersonWhere(p, where));
      return found ? this.attachPersonRelations(found) : null;
    },
    findUnique: async ({
      where,
    }: {
      where: {
        id?: string;
        churchId_userId?: { churchId: string; userId: string };
        churchId_email?: { churchId: string; email: string };
      };
    }) => {
      let found: StoredPerson | undefined;
      if (where.id) found = this.people.get(where.id);
      if (where.churchId_userId) {
        found = Array.from(this.people.values()).find(
          (p) =>
            p.churchId === where.churchId_userId!.churchId &&
            p.userId === where.churchId_userId!.userId,
        );
      }
      if (where.churchId_email) {
        found = Array.from(this.people.values()).find(
          (p) =>
            p.churchId === where.churchId_email!.churchId &&
            p.email === where.churchId_email!.email,
        );
      }
      return found ? this.attachPersonRelations(found) : null;
    },
    create: async ({
      data,
    }: {
      data: Partial<StoredPerson> & { churchId: string; fullName: string };
    }) => {
      const now = new Date();
      const created: StoredPerson = {
        id: randomUUID(),
        churchId: data.churchId,
        userId: data.userId ?? null,
        fullName: data.fullName,
        displayName: data.displayName ?? null,
        gender: data.gender ?? null,
        birthDate: data.birthDate ?? null,
        birthMonth: data.birthMonth ?? null,
        affiliation: data.affiliation ?? PrismaPersonAffiliation.CHURCH,
        membershipStatus: data.membershipStatus ?? PrismaPersonMembershipStatus.ATTENDEE,
        maritalStatus: data.maritalStatus ?? null,
        isBaptized: data.isBaptized ?? null,
        baptismDate: data.baptismDate ?? null,
        joinedChurchAt: data.joinedChurchAt ?? null,
        addressZipCode: data.addressZipCode ?? null,
        addressStreet: data.addressStreet ?? null,
        addressNumber: data.addressNumber ?? null,
        addressComplement: data.addressComplement ?? null,
        addressNeighborhood: data.addressNeighborhood ?? null,
        addressCity: data.addressCity ?? null,
        addressState: data.addressState ?? null,
        emergencyContactName: data.emergencyContactName ?? null,
        emergencyContactPhone: data.emergencyContactPhone ?? null,
        email: data.email ?? null,
        phone: data.phone ?? null,
        notes: data.notes ?? null,
        isActive: data.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      };
      this.people.set(created.id, created);
      return this.attachPersonRelations(created);
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<StoredPerson> }) => {
      const existing = this.people.get(where.id)!;
      const updated: StoredPerson = { ...existing, ...data, updatedAt: new Date() };
      this.people.set(updated.id, updated);
      return this.attachPersonRelations(updated);
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Partial<StoredPerson>;
    }) => {
      let count = 0;
      for (const person of this.people.values()) {
        if (this.matchesPersonWhere(person, where)) {
          this.people.set(person.id, { ...person, ...data, updatedAt: new Date() });
          count += 1;
        }
      }
      return { count };
    },
  };

  family = {
    findMany: async ({
      where,
      skip = 0,
      take,
    }: {
      where?: { churchId?: string; OR?: unknown[] };
      skip?: number;
      take?: number;
    }) => {
      const list = Array.from(this.families.values())
        .filter((f) => !where?.churchId || f.churchId === where.churchId)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      const sliced = take !== undefined ? list.slice(skip, skip + take) : list.slice(skip);
      return sliced.map((f) => this.attachFamilyMembers(f));
    },
    count: async ({ where }: { where?: { churchId?: string } }) =>
      Array.from(this.families.values()).filter(
        (f) => !where?.churchId || f.churchId === where.churchId,
      ).length,
    findFirst: async ({ where }: { where: { id?: string; churchId?: string } }) => {
      const found = Array.from(this.families.values()).find(
        (f) =>
          (!where.id || f.id === where.id) && (!where.churchId || f.churchId === where.churchId),
      );
      return found ? this.attachFamilyMembers(found) : null;
    },
    findFirstOrThrow: async ({ where }: { where: { id: string; churchId: string } }) => {
      const found = this.families.get(where.id);
      if (!found || found.churchId !== where.churchId) {
        throw new Error('Family not found');
      }
      return this.attachFamilyMembers(found);
    },
    create: async ({
      data,
    }: {
      data: { churchId: string; name: string; notes: string | null };
    }) => {
      const now = new Date();
      const created: StoredFamily = {
        id: randomUUID(),
        churchId: data.churchId,
        name: data.name,
        notes: data.notes,
        createdAt: now,
        updatedAt: now,
      };
      this.families.set(created.id, created);
      return created;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<StoredFamily> }) => {
      const existing = this.families.get(where.id)!;
      const updated: StoredFamily = { ...existing, ...data, updatedAt: new Date() };
      this.families.set(updated.id, updated);
      return this.attachFamilyMembers(updated);
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const existing = this.families.get(where.id)!;
      this.families.delete(where.id);
      for (const [id, m] of this.familyMembers.entries()) {
        if (m.familyId === where.id) {
          this.familyMembers.delete(id);
        }
      }
      return existing;
    },
  };

  familyMember = {
    findMany: async ({ where }: { where: { churchId?: string; personId?: { in?: string[] } } }) =>
      Array.from(this.familyMembers.values()).filter(
        (m) =>
          (!where.churchId || m.churchId === where.churchId) &&
          (!where.personId?.in || where.personId.in.includes(m.personId)),
      ),
    findFirst: async ({
      where,
    }: {
      where: { churchId?: string; familyId?: string; personId?: string };
    }) => {
      const found = Array.from(this.familyMembers.values()).find(
        (m) =>
          (!where.churchId || m.churchId === where.churchId) &&
          (!where.familyId || m.familyId === where.familyId) &&
          (!where.personId || m.personId === where.personId),
      );
      if (!found) return null;
      const family = this.families.get(found.familyId)!;
      return { ...found, family: this.attachFamilyMembers(family) };
    },
    create: async ({
      data,
    }: {
      data: { churchId: string; familyId: string; personId: string; role: PrismaFamilyMemberRole };
    }) => {
      for (const existing of this.familyMembers.values()) {
        if (existing.churchId === data.churchId && existing.personId === data.personId) {
          throw new Prisma.PrismaClientKnownRequestError('Unique', {
            code: 'P2002',
            clientVersion: '6.0.0',
          });
        }
      }
      const now = new Date();
      const created: StoredFamilyMember = {
        id: randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      this.familyMembers.set(created.id, created);
      return created;
    },
    createMany: async ({
      data,
    }: {
      data: Array<{
        churchId: string;
        familyId: string;
        personId: string;
        role: PrismaFamilyMemberRole;
      }>;
    }) => {
      const now = new Date();
      for (const item of data) {
        const id = randomUUID();
        this.familyMembers.set(id, { id, ...item, createdAt: now, updatedAt: now });
      }
      return { count: data.length };
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: { role: PrismaFamilyMemberRole };
    }) => {
      const existing = this.familyMembers.get(where.id)!;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.familyMembers.set(updated.id, updated);
      return updated;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const existing = this.familyMembers.get(where.id)!;
      this.familyMembers.delete(where.id);
      return existing;
    },
  };

  personGuardian = {
    findMany: async ({
      where,
    }: {
      where: { churchId?: string; dependentPersonId?: string; guardianPersonId?: string };
    }) =>
      Array.from(this.personGuardians.values())
        .filter(
          (g) =>
            (!where.churchId || g.churchId === where.churchId) &&
            (!where.dependentPersonId || g.dependentPersonId === where.dependentPersonId) &&
            (!where.guardianPersonId || g.guardianPersonId === where.guardianPersonId),
        )
        .map((g) => ({
          ...g,
          dependentPerson: this.people.get(g.dependentPersonId)!,
          guardianPerson: this.people.get(g.guardianPersonId)!,
        })),
  };

  private relationships = new Map<
    string,
    {
      id: string;
      churchId: string;
      sourcePersonId: string;
      targetPersonId: string;
      type: 'PARENT' | 'SIBLING' | 'GRANDPARENT' | 'PARENT_IN_LAW' | 'OTHER_RELATIVE';
      createdAt: Date;
      updatedAt: Date;
    }
  >();

  personRelationship = {
    findMany: async ({
      where,
    }: {
      where: {
        churchId?: string;
        OR?: Array<{ sourcePersonId?: string; targetPersonId?: string }>;
      };
    }) =>
      Array.from(this.relationships.values())
        .filter((r) => {
          if (where.churchId && r.churchId !== where.churchId) return false;
          if (where.OR) {
            return where.OR.some(
              (clause) =>
                (clause.sourcePersonId && r.sourcePersonId === clause.sourcePersonId) ||
                (clause.targetPersonId && r.targetPersonId === clause.targetPersonId),
            );
          }
          return true;
        })
        .map((r) => ({
          ...r,
          sourcePerson: this.people.get(r.sourcePersonId)!,
          targetPerson: this.people.get(r.targetPersonId)!,
        })),
    findFirst: async ({
      where,
    }: {
      where: {
        id?: string;
        churchId?: string;
        OR?: Array<{ sourcePersonId?: string; targetPersonId?: string }>;
      };
    }) =>
      Array.from(this.relationships.values()).find((r) => {
        if (where.id && r.id !== where.id) return false;
        if (where.churchId && r.churchId !== where.churchId) return false;
        if (where.OR) {
          return where.OR.some(
            (clause) =>
              (clause.sourcePersonId &&
                clause.targetPersonId &&
                r.sourcePersonId === clause.sourcePersonId &&
                r.targetPersonId === clause.targetPersonId) ||
              (clause.sourcePersonId &&
                !clause.targetPersonId &&
                r.sourcePersonId === clause.sourcePersonId) ||
              (!clause.sourcePersonId &&
                clause.targetPersonId &&
                r.targetPersonId === clause.targetPersonId),
          );
        }
        return true;
      }) ?? null,
    create: async ({
      data,
    }: {
      data: {
        churchId: string;
        sourcePersonId: string;
        targetPersonId: string;
        type: 'PARENT' | 'SIBLING' | 'GRANDPARENT' | 'PARENT_IN_LAW' | 'OTHER_RELATIVE';
      };
    }) => {
      const now = new Date();
      const row = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
      this.relationships.set(row.id, row);
      return {
        ...row,
        sourcePerson: this.people.get(row.sourcePersonId)!,
        targetPerson: this.people.get(row.targetPersonId)!,
      };
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const existing = this.relationships.get(where.id)!;
      this.relationships.delete(where.id);
      return existing;
    },
  };
}

describe('People Members (V3) E2E', () => {
  let app: INestApplication;
  let prismaMock: InMemoryPeopleMembersPrismaService;

  const tokens: Record<string, VerifiedAuthToken> = {
    'token-admin': {
      subject: 'sub-admin',
      email: 'admin@igreja.com',
      name: 'Admin',
      avatarUrl: undefined,
      emailVerified: true,
    },
    'token-member': {
      subject: 'sub-member',
      email: 'membro@igreja.com',
      name: 'Membro',
      avatarUrl: undefined,
      emailVerified: true,
    },
  };

  const stubVerifier: AuthTokenVerifier = {
    verify: async (token: string) => {
      const found = tokens[token];
      if (!found) {
        throw new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED);
      }
      return found;
    },
  };

  beforeEach(async () => {
    prismaMock = new InMemoryPeopleMembersPrismaService();
    prismaMock.seedBase();
    prismaMock.seedUserWithRole('sub-admin', 'admin@igreja.com', 'Admin', PrismaChurchRole.ADMIN);
    prismaMock.seedUserWithRole(
      'sub-member',
      'membro@igreja.com',
      'Membro',
      PrismaChurchRole.MEMBER,
    );

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(AUTH_TOKEN_VERIFIER)
      .useValue(stubVerifier)
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string) => {
          const map: Record<string, string> = {
            NODE_ENV: 'test',
            DEFAULT_CHURCH_NAME: 'Igreja Local',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            DEFAULT_CHURCH_TIMEZONE: 'America/Sao_Paulo',
            SUPABASE_URL: 'https://test.supabase.co',
            SUPABASE_JWKS_URL: 'https://test.supabase.co/auth/v1/.well-known/jwks.json',
          };
          return map[key];
        },
        getOrThrow: (key: string) => {
          const map: Record<string, string> = {
            NODE_ENV: 'test',
            DEFAULT_CHURCH_NAME: 'Igreja Local',
            DEFAULT_CHURCH_SLUG: 'igreja-local',
            DEFAULT_CHURCH_TIMEZONE: 'America/Sao_Paulo',
            SUPABASE_URL: 'https://test.supabase.co',
            SUPABASE_JWKS_URL: 'https://test.supabase.co/auth/v1/.well-known/jwks.json',
          };
          const value = map[key];
          if (!value) {
            throw new Error(`Missing config: ${key}`);
          }
          return value;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('supports hybrid profile editing, membership filters, family management, and church isolation', async () => {
    // 1. Admin creates member with address, baptism, and membership status
    const memberRes = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-admin')
      .send({
        fullName: 'João Pedro Silva',
        email: 'membro@igreja.com',
        phone: '(11) 99123-4567',
        gender: PersonGender.MALE,
        birthDate: '1990-05-15',
        membershipStatus: PersonMembershipStatus.MEMBER,
        maritalStatus: PersonMaritalStatus.MARRIED,
        isBaptized: true,
        baptismDate: '2012-08-19',
        joinedChurchAt: '2015-03-01',
        addressZipCode: '01001000',
        addressStreet: 'Praça da Sé',
        addressNumber: '100',
        addressNeighborhood: 'Sé',
        addressCity: 'São Paulo',
        addressState: 'sp',
        emergencyContactName: 'Maria Silva',
        emergencyContactPhone: '(11) 98888-7777',
        notes: 'Nota secreta admin',
      })
      .expect(201);

    expect(memberRes.body.affiliation).toBe(PersonAffiliation.CHURCH);
    expect(memberRes.body.membershipStatus).toBe(PersonMembershipStatus.MEMBER);
    expect(memberRes.body.addressZipCode).toBe('01001-000');
    expect(memberRes.body.addressState).toBe('SP');

    const spouseRes = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-admin')
      .send({
        fullName: 'Maria Silva',
        gender: PersonGender.FEMALE,
        birthDate: '1992-05-20',
        membershipStatus: PersonMembershipStatus.ATTENDEE,
      })
      .expect(201);

    const thirdAdultRes = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-admin')
      .send({ fullName: 'Terceiro Adulto' })
      .expect(201);

    // 2. Admin creates family with 2 spouses; 3rd spouse fails with 409
    const familyRes = await request(app.getHttpServer())
      .post('/api/v1/people/families')
      .set('Authorization', 'Bearer token-admin')
      .send({
        name: 'Família Silva',
        notes: 'Nota privada da família',
        members: [
          { personId: memberRes.body.id, role: FamilyMemberRole.SPOUSE },
          { personId: spouseRes.body.id, role: FamilyMemberRole.SPOUSE },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/people/families/${familyRes.body.id}/members`)
      .set('Authorization', 'Bearer token-admin')
      .send({ personId: thirdAdultRes.body.id, role: FamilyMemberRole.SPOUSE })
      .expect(409);

    // 3. Cross-church isolation: cannot add church B person to church A family
    await request(app.getHttpServer())
      .post(`/api/v1/people/families/${familyRes.body.id}/members`)
      .set('Authorization', 'Bearer token-admin')
      .send({ personId: CHURCH_B_PERSON_ID, role: FamilyMemberRole.OTHER })
      .expect(404);

    // 4. Member sees read-only status + family summary without notes and updates own address
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/people/me')
      .set('Authorization', 'Bearer token-member')
      .expect(200);

    expect(meRes.body.person.membershipStatus).toBe(PersonMembershipStatus.MEMBER);
    expect(meRes.body.person.family.name).toBe('Família Silva');
    expect('notes' in meRes.body.person).toBe(false);
    expect('notes' in meRes.body.person.family).toBe(false);

    const updatedMeRes = await request(app.getHttpServer())
      .patch('/api/v1/people/me')
      .set('Authorization', 'Bearer token-member')
      .send({
        addressComplement: 'Apto 42',
        membershipStatus: PersonMembershipStatus.VISITOR,
        joinedChurchAt: '2020-01-01',
      })
      .expect(200);

    expect(updatedMeRes.body.addressComplement).toBe('Apto 42');
    expect(updatedMeRes.body.membershipStatus).toBe(PersonMembershipStatus.MEMBER);
    expect(updatedMeRes.body.joinedChurchAt).toBe('2015-03-01');

    // 5. Combined filters + phone search + birthMonth
    const filterRes = await request(app.getHttpServer())
      .get(
        '/api/v1/people?membershipStatus=MEMBER&isBaptized=true&birthMonth=5&hasFamily=true&search=99123',
      )
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(filterRes.body.data).toHaveLength(1);
    expect(filterRes.body.data[0].id).toBe(memberRes.body.id);

    // 6. Single-call family detail endpoint
    const personFamilyRes = await request(app.getHttpServer())
      .get(`/api/v1/people/${memberRes.body.id}/family`)
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(personFamilyRes.body.family.id).toBe(familyRes.body.id);
    expect(personFamilyRes.body.family.members).toHaveLength(2);

    // 7. Deleting family never deletes people
    await request(app.getHttpServer())
      .delete(`/api/v1/people/families/${familyRes.body.id}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/v1/people/${memberRes.body.id}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    // 8. Member blocked from families routes (403)
    await request(app.getHttpServer())
      .get('/api/v1/people/families')
      .set('Authorization', 'Bearer token-member')
      .expect(403);
  });

  it('manages extended kinship links (inverse, privacy, conflict, self-link, delete, isolation)', async () => {
    const memberRes = await request(app.getHttpServer())
      .post('/api/v1/people/me')
      .set('Authorization', 'Bearer token-member')
      .send({ fullName: 'Tiago Filho', gender: PersonGender.MALE })
      .expect(201);

    const momRes = await request(app.getHttpServer())
      .post('/api/v1/people')
      .set('Authorization', 'Bearer token-admin')
      .send({
        fullName: 'Maria Mãe',
        displayName: 'Dona Maria',
        gender: PersonGender.FEMALE,
        email: 'maria@igreja.com',
        phone: '(11) 98888-7777',
        notes: 'NOTA_SECRETA',
      })
      .expect(201);

    // Search < 3 chars rejected
    await request(app.getHttpServer())
      .get('/api/v1/people/me/relationship-candidates?search=ma')
      .set('Authorization', 'Bearer token-member')
      .expect(422);

    // Search >= 3 chars returns ONLY minimal fields
    const candRes = await request(app.getHttpServer())
      .get('/api/v1/people/me/relationship-candidates?search=Mar')
      .set('Authorization', 'Bearer token-member')
      .expect(200);

    expect(candRes.body.data).toEqual([
      { id: momRes.body.id, fullName: 'Maria Mãe', displayName: 'Dona Maria' },
    ]);

    // Self-link rejected
    await request(app.getHttpServer())
      .post('/api/v1/people/me/relationships')
      .set('Authorization', 'Bearer token-member')
      .send({ relatedPersonId: memberRes.body.id, relation: 'PARENT' })
      .expect(422);

    // Cross-church target rejected (404)
    await request(app.getHttpServer())
      .post('/api/v1/people/me/relationships')
      .set('Authorization', 'Bearer token-member')
      .send({ relatedPersonId: CHURCH_B_PERSON_ID, relation: 'PARENT' })
      .expect(404);

    // Create relationship from son's perspective: Maria is PARENT
    const relRes = await request(app.getHttpServer())
      .post('/api/v1/people/me/relationships')
      .set('Authorization', 'Bearer token-member')
      .send({ relatedPersonId: momRes.body.id, relation: 'PARENT' })
      .expect(201);

    expect(relRes.body.relation).toBe('PARENT');
    expect(relRes.body.relatedPerson.id).toBe(momRes.body.id);

    // Duplicate in reverse direction rejected by admin (409)
    await request(app.getHttpServer())
      .post(`/api/v1/people/${momRes.body.id}/relationships`)
      .set('Authorization', 'Bearer token-admin')
      .send({ relatedPersonId: memberRes.body.id, relation: 'CHILD' })
      .expect(409);

    // Mom's /family view shows inverse CHILD perspective automatically
    const momFamilyRes = await request(app.getHttpServer())
      .get(`/api/v1/people/${momRes.body.id}/family`)
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(momFamilyRes.body.relationships).toHaveLength(1);
    expect(momFamilyRes.body.relationships[0].relation).toBe('CHILD');
    expect(momFamilyRes.body.relationships[0].relatedPerson.id).toBe(memberRes.body.id);

    // Son lists own relationships
    const myRelsRes = await request(app.getHttpServer())
      .get('/api/v1/people/me/relationships')
      .set('Authorization', 'Bearer token-member')
      .expect(200);
    expect(myRelsRes.body.data).toHaveLength(1);
    expect(myRelsRes.body.data[0].relation).toBe('PARENT');

    // Member removes own relationship
    await request(app.getHttpServer())
      .delete(`/api/v1/people/me/relationships/${relRes.body.id}`)
      .set('Authorization', 'Bearer token-member')
      .expect(204);
  });
});
