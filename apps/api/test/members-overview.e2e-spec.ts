import { randomUUID } from 'node:crypto';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ErrorCode, MinistryCode, normalizeEmail } from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  FamilyMemberRole as PrismaFamilyMemberRole,
  KidsTeamRole as PrismaKidsTeamRole,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  PersonMaritalStatus as PrismaPersonMaritalStatus,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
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

const CHURCH_A_ID = '550e8400-e29b-41d4-a716-446655440000';
const CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440099';

const PERSON_DUAL_ID = '550e8400-e29b-41d4-a716-446655440011';
const PERSON_WORSHIP_ID = '550e8400-e29b-41d4-a716-446655440012';
const PERSON_KIDS_ID = '550e8400-e29b-41d4-a716-446655440013';
const PERSON_NONE_ID = '550e8400-e29b-41d4-a716-446655440014';
const PERSON_CHURCH_B_ID = '550e8400-e29b-41d4-a716-446655440092';
const FAMILY_A_ID = '550e8400-e29b-41d4-a716-446655440050';

class InMemoryOverviewPrismaService {
  private churches = new Map<
    string,
    { id: string; name: string; slug: string; timezone: string }
  >();
  private users = new Map<
    string,
    {
      id: string;
      authUserId: string | null;
      email: string;
      name: string;
      avatarUrl: string | null;
      isActive: boolean;
    }
  >();
  private memberships = new Map<
    string,
    { id: string; churchId: string; userId: string; role: PrismaChurchRole }
  >();
  private people = new Map<string, StoredPerson>();
  private families = new Map<
    string,
    {
      id: string;
      churchId: string;
      name: string;
      notes: string | null;
      createdAt: Date;
      updatedAt: Date;
    }
  >();
  private familyMembers = new Map<
    string,
    {
      id: string;
      churchId: string;
      familyId: string;
      personId: string;
      role: PrismaFamilyMemberRole;
      createdAt: Date;
      updatedAt: Date;
    }
  >();
  private worshipMembers = new Map<
    string,
    {
      id: string;
      churchId: string;
      personId: string;
      role: PrismaWorshipTeamRole;
      isActive: boolean;
      skills: Array<{ function: { name: string; displayOrder: number; isActive: boolean } }>;
    }
  >();
  private kidsMembers = new Map<
    string,
    { id: string; churchId: string; personId: string; role: PrismaKidsTeamRole; isActive: boolean }
  >();

  seed(): void {
    const now = new Date('2026-12-25T16:00:00.000Z');
    this.churches.set(CHURCH_A_ID, {
      id: CHURCH_A_ID,
      name: 'Igreja A',
      slug: 'igreja-a',
      timezone: 'America/Sao_Paulo',
    });
    this.churches.set(CHURCH_B_ID, {
      id: CHURCH_B_ID,
      name: 'Igreja B',
      slug: 'igreja-b',
      timezone: 'America/Sao_Paulo',
    });

    this.addUser('sub-admin', 'admin@igreja.com', 'Admin', PrismaChurchRole.ADMIN, CHURCH_A_ID);
    this.addUser('sub-leader', 'lider@igreja.com', 'Líder', PrismaChurchRole.LEADER, CHURCH_A_ID);
    this.addUser('sub-member', 'membro@igreja.com', 'Membro', PrismaChurchRole.MEMBER, CHURCH_A_ID);

    this.people.set(PERSON_DUAL_ID, {
      id: PERSON_DUAL_ID,
      churchId: CHURCH_A_ID,
      userId: null,
      fullName: 'Ana Dupla',
      displayName: 'Aninha',
      gender: PrismaPersonGender.FEMALE,
      birthDate: new Date('1992-05-10T00:00:00.000Z'),
      birthMonth: 5,
      affiliation: PrismaPersonAffiliation.CHURCH,
      membershipStatus: PrismaPersonMembershipStatus.MEMBER,
      maritalStatus: PrismaPersonMaritalStatus.MARRIED,
      isBaptized: true,
      baptismDate: new Date('2012-04-01T00:00:00.000Z'),
      joinedChurchAt: new Date('2011-01-10T00:00:00.000Z'),
      addressZipCode: '01310-100',
      addressStreet: 'Av. Paulista',
      addressNumber: '100',
      addressComplement: null,
      addressNeighborhood: 'Bela Vista',
      addressCity: 'São Paulo',
      addressState: 'SP',
      emergencyContactName: 'Carlos Dupla',
      emergencyContactPhone: '(11) 98888-7777',
      email: 'ana@igreja.com',
      phone: '(11) 99999-1111',
      notes: 'NOTA_INTERNA_SECRETA',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.people.set(PERSON_WORSHIP_ID, {
      id: PERSON_WORSHIP_ID,
      churchId: CHURCH_A_ID,
      userId: null,
      fullName: 'Bruno Louvor',
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: new Date('1990-05-20T00:00:00.000Z'),
      birthMonth: 5,
      affiliation: PrismaPersonAffiliation.CHURCH,
      membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
      maritalStatus: PrismaPersonMaritalStatus.SINGLE,
      isBaptized: false,
      baptismDate: null,
      joinedChurchAt: null,
      addressZipCode: null,
      addressStreet: null,
      addressNumber: null,
      addressComplement: null,
      addressNeighborhood: null,
      addressCity: 'Campinas',
      addressState: 'SP',
      emergencyContactName: null,
      emergencyContactPhone: null,
      email: 'bruno@igreja.com',
      phone: '(11) 99999-2222',
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.people.set(PERSON_KIDS_ID, {
      id: PERSON_KIDS_ID,
      churchId: CHURCH_A_ID,
      userId: null,
      fullName: 'Clara Infantil',
      displayName: null,
      gender: PrismaPersonGender.FEMALE,
      birthDate: new Date('1995-08-15T00:00:00.000Z'),
      birthMonth: 8,
      affiliation: PrismaPersonAffiliation.CHURCH,
      membershipStatus: PrismaPersonMembershipStatus.MEMBER,
      maritalStatus: null,
      isBaptized: true,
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
      email: null,
      phone: '(11) 99999-3333',
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.people.set(PERSON_NONE_ID, {
      id: PERSON_NONE_ID,
      churchId: CHURCH_A_ID,
      userId: null,
      fullName: 'Diego Visitante',
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      birthMonth: null,
      affiliation: PrismaPersonAffiliation.VISITOR,
      membershipStatus: PrismaPersonMembershipStatus.VISITOR,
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
      email: null,
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.people.set(PERSON_CHURCH_B_ID, {
      id: PERSON_CHURCH_B_ID,
      churchId: CHURCH_B_ID,
      userId: null,
      fullName: 'Pessoa Igreja B',
      displayName: null,
      gender: PrismaPersonGender.MALE,
      birthDate: null,
      birthMonth: 5,
      affiliation: PrismaPersonAffiliation.CHURCH,
      membershipStatus: PrismaPersonMembershipStatus.MEMBER,
      maritalStatus: null,
      isBaptized: true,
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
      email: null,
      phone: null,
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    this.families.set(FAMILY_A_ID, {
      id: FAMILY_A_ID,
      churchId: CHURCH_A_ID,
      name: 'Família Dupla',
      notes: null,
      createdAt: now,
      updatedAt: now,
    });
    this.familyMembers.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      familyId: FAMILY_A_ID,
      personId: PERSON_DUAL_ID,
      role: PrismaFamilyMemberRole.SPOUSE,
      createdAt: now,
      updatedAt: now,
    });

    this.worshipMembers.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      personId: PERSON_DUAL_ID,
      role: PrismaWorshipTeamRole.MINISTER,
      isActive: true,
      skills: [
        { function: { name: 'Voz', displayOrder: 1, isActive: true } },
        { function: { name: 'Violão', displayOrder: 2, isActive: true } },
      ],
    });
    this.worshipMembers.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      personId: PERSON_WORSHIP_ID,
      role: PrismaWorshipTeamRole.MEMBER,
      isActive: true,
      skills: [{ function: { name: 'Guitarra', displayOrder: 3, isActive: true } }],
    });
    this.worshipMembers.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_B_ID,
      personId: PERSON_CHURCH_B_ID,
      role: PrismaWorshipTeamRole.LEADER,
      isActive: true,
      skills: [],
    });

    this.kidsMembers.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      personId: PERSON_DUAL_ID,
      role: PrismaKidsTeamRole.VOLUNTEER,
      isActive: true,
    });
    this.kidsMembers.set(randomUUID(), {
      id: randomUUID(),
      churchId: CHURCH_A_ID,
      personId: PERSON_KIDS_ID,
      role: PrismaKidsTeamRole.LEADER,
      isActive: true,
    });
  }

  private addUser(
    authUserId: string,
    email: string,
    name: string,
    role: PrismaChurchRole,
    churchId: string,
  ): void {
    const id = randomUUID();
    this.users.set(id, {
      id,
      authUserId,
      email: normalizeEmail(email),
      name,
      avatarUrl: null,
      isActive: true,
    });
    this.memberships.set(randomUUID(), { id: randomUUID(), churchId, userId: id, role });
  }

  private attachPersonRelations(person: StoredPerson) {
    const user = person.userId ? (this.users.get(person.userId) ?? null) : null;
    const fm = Array.from(this.familyMembers.values()).find((m) => m.personId === person.id);
    const family = fm ? this.families.get(fm.familyId) : undefined;
    return {
      ...person,
      user,
      familyMembership: fm && family ? { ...fm, family } : null,
    };
  }

  private filterPeople(where: Record<string, unknown>): StoredPerson[] {
    return Array.from(this.people.values()).filter((p) => {
      if (where.churchId && p.churchId !== where.churchId) return false;
      if (where.id && p.id !== where.id) return false;
      if (typeof where.isActive === 'boolean' && p.isActive !== where.isActive) return false;
      if (where.membershipStatus && p.membershipStatus !== where.membershipStatus) return false;
      if (where.affiliation && p.affiliation !== where.affiliation) return false;
      if (typeof where.isBaptized === 'boolean' && p.isBaptized !== where.isBaptized) return false;
      if (typeof where.birthMonth === 'number' && p.birthMonth !== where.birthMonth) return false;
      if (Array.isArray(where.AND)) {
        for (const clause of where.AND as Array<Record<string, unknown>>) {
          const idClause = clause.id as { in?: string[]; notIn?: string[] } | undefined;
          if (idClause?.in && !idClause.in.includes(p.id)) return false;
          if (idClause?.notIn && idClause.notIn.includes(p.id)) return false;
        }
      }
      if (Array.isArray(where.OR)) {
        const matched = (where.OR as Array<Record<string, { contains?: string }>>).some((cond) => {
          for (const [key, val] of Object.entries(cond)) {
            const field = p[key as keyof StoredPerson];
            if (typeof field === 'string' && val.contains) {
              if (field.toLowerCase().includes(val.contains.toLowerCase())) return true;
            }
          }
          return false;
        });
        if (!matched) return false;
      }
      return true;
    });
  }

  church = {
    findFirst: async ({ where }: { where: { id?: string; slug?: string } }) =>
      Array.from(this.churches.values()).find(
        (c) => (!where.id || c.id === where.id) && (!where.slug || c.slug === where.slug),
      ) ?? null,
    findUnique: async ({ where }: { where: { id?: string; slug?: string } }) =>
      Array.from(this.churches.values()).find(
        (c) => (!where.id || c.id === where.id) && (!where.slug || c.slug === where.slug),
      ) ?? null,
  };

  user = {
    findUnique: async ({
      where,
    }: {
      where: { id?: string; authUserId?: string; email?: string };
    }) =>
      Array.from(this.users.values()).find(
        (u) =>
          (!where.id || u.id === where.id) &&
          (!where.authUserId || u.authUserId === where.authUserId) &&
          (!where.email || u.email === where.email),
      ) ?? null,
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const existing = this.users.get(where.id)!;
      const updated = { ...existing, ...data };
      this.users.set(updated.id, updated);
      return updated;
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
    upsert: async ({
      where,
      create,
    }: {
      where: { churchId_userId: { churchId: string; userId: string } };
      create: { churchId: string; userId: string; role: PrismaChurchRole };
    }) => {
      const existing = Array.from(this.memberships.values()).find(
        (m) =>
          m.churchId === where.churchId_userId.churchId &&
          m.userId === where.churchId_userId.userId,
      );
      if (existing) {
        return {
          ...existing,
          user: this.users.get(existing.userId)!,
          church: this.churches.get(existing.churchId)!,
        };
      }
      const created = { id: randomUUID(), ...create };
      this.memberships.set(created.id, created);
      return {
        ...created,
        user: this.users.get(created.userId)!,
        church: this.churches.get(created.churchId)!,
      };
    },
  };

  person = {
    count: async ({ where }: { where: Record<string, unknown> }) => this.filterPeople(where).length,
    findFirst: async ({ where }: { where: Record<string, unknown> }) => {
      const match = this.filterPeople(where)[0];
      return match ? this.attachPersonRelations(match) : null;
    },
    findMany: async ({
      where,
      skip = 0,
      take = 100,
    }: {
      where: Record<string, unknown>;
      skip?: number;
      take?: number;
    }) =>
      this.filterPeople(where)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'))
        .slice(skip, skip + take)
        .map((p) => this.attachPersonRelations(p)),
  };

  family = {
    count: async ({ where }: { where: { churchId: string } }) =>
      Array.from(this.families.values()).filter((f) => {
        if (f.churchId !== where.churchId) return false;
        return Array.from(this.familyMembers.values()).some(
          (m) => m.familyId === f.id && this.people.get(m.personId)?.isActive,
        );
      }).length,
    findFirst: async ({ where }: { where: { id: string; churchId: string } }) => {
      const family = this.families.get(where.id);
      if (!family || family.churchId !== where.churchId) return null;
      const members = Array.from(this.familyMembers.values())
        .filter((m) => m.familyId === family.id)
        .map((m) => ({ ...m, person: this.people.get(m.personId)! }));
      return { ...family, members };
    },
  };

  personGuardian = {
    findMany: async () => [],
  };

  personRelationship = {
    findMany: async () => [],
  };

  worshipTeamMember = {
    findMany: async ({
      where,
    }: {
      where: { churchId: string; isActive?: boolean; personId?: { in?: string[] } };
    }) =>
      Array.from(this.worshipMembers.values())
        .filter((m) => {
          if (m.churchId !== where.churchId) return false;
          if (typeof where.isActive === 'boolean' && m.isActive !== where.isActive) return false;
          if (where.personId?.in && !where.personId.in.includes(m.personId)) return false;
          return Boolean(this.people.get(m.personId)?.isActive);
        })
        .map((m) => ({
          personId: m.personId,
          role: m.role,
          skills: m.skills.filter((s) => s.function.isActive),
        })),
  };

  kidsTeamMember = {
    findMany: async ({
      where,
    }: {
      where: { churchId: string; isActive?: boolean; personId?: { in?: string[] } };
    }) =>
      Array.from(this.kidsMembers.values())
        .filter((m) => {
          if (m.churchId !== where.churchId) return false;
          if (typeof where.isActive === 'boolean' && m.isActive !== where.isActive) return false;
          if (where.personId?.in && !where.personId.in.includes(m.personId)) return false;
          return Boolean(this.people.get(m.personId)?.isActive);
        })
        .map((m) => ({
          personId: m.personId,
          role: m.role,
        })),
  };
}

describe('Members Overview (V3) E2E', () => {
  let app: INestApplication;
  let prismaMock: InMemoryOverviewPrismaService;

  const tokens: Record<string, VerifiedAuthToken> = {
    'token-admin': {
      subject: 'sub-admin',
      email: 'admin@igreja.com',
      name: 'Admin',
      avatarUrl: undefined,
      emailVerified: true,
    },
    'token-leader': {
      subject: 'sub-leader',
      email: 'lider@igreja.com',
      name: 'Líder',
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
    prismaMock = new InMemoryOverviewPrismaService();
    prismaMock.seed();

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
          if (key === 'DEFAULT_CHURCH_ID') return CHURCH_A_ID;
          if (key === 'DEFAULT_CHURCH_SLUG') return 'igreja-a';
          if (key === 'NODE_ENV') return 'test';
          if (key === 'SUPABASE_URL') return 'https://example.supabase.co';
          if (key === 'SUPABASE_JWKS_URL')
            return 'https://example.supabase.co/auth/v1/.well-known/jwks.json';
          return undefined;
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

  it('forbids MEMBER on all /members-overview endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/members-overview/summary')
      .set('Authorization', 'Bearer token-member')
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/members-overview/people')
      .set('Authorization', 'Bearer token-member')
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/members-overview/export')
      .set('Authorization', 'Bearer token-member')
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/members-overview/${PERSON_DUAL_ID}`)
      .set('Authorization', 'Bearer token-member')
      .expect(403);
  });

  it('returns summary with deduplicated servingTotal and respects month override and church isolation', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/members-overview/summary?month=5')
      .set('Authorization', 'Bearer token-leader')
      .expect(200);

    expect(res.body).toEqual({
      totalActive: 4,
      members: 2,
      attendees: 1,
      visitors: 1,
      baptized: 2,
      familiesWithActiveMembers: 1,
      birthdaysThisMonth: 2,
      servingTotal: 3,
      servingWorship: 2,
      servingKids: 2,
      referenceMonth: 5,
    });
  });

  it('filters people by ministry (WORSHIP, KIDS, ANY, NONE) combined with other filters', async () => {
    const worshipRes = await request(app.getHttpServer())
      .get('/api/v1/members-overview/people?ministry=WORSHIP')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);
    expect(worshipRes.body.data.map((p: { id: string }) => p.id)).toEqual([
      PERSON_DUAL_ID,
      PERSON_WORSHIP_ID,
    ]);
    expect(worshipRes.body.data[0].ministries).toHaveLength(2);

    const kidsRes = await request(app.getHttpServer())
      .get('/api/v1/members-overview/people?ministry=KIDS')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);
    expect(kidsRes.body.data.map((p: { id: string }) => p.id)).toEqual([
      PERSON_DUAL_ID,
      PERSON_KIDS_ID,
    ]);

    const anyRes = await request(app.getHttpServer())
      .get('/api/v1/members-overview/people?ministry=ANY&membershipStatus=MEMBER')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);
    expect(anyRes.body.data.map((p: { id: string }) => p.id)).toEqual([
      PERSON_DUAL_ID,
      PERSON_KIDS_ID,
    ]);

    const noneRes = await request(app.getHttpServer())
      .get('/api/v1/members-overview/people?ministry=NONE')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);
    expect(noneRes.body.data.map((p: { id: string }) => p.id)).toEqual([PERSON_NONE_ID]);
    expect(noneRes.body.data[0].ministries).toEqual([]);
  });

  it('exports filtered records with internal notes stripped', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/members-overview/export?birthMonth=5')
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(res.body.totalItems).toBe(2);
    expect(res.body.truncated).toBe(false);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.every((item: { notes: string | null }) => item.notes === null)).toBe(true);
  });

  it('returns 360 detail in one call and enforces 404 isolation across churches', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/members-overview/${PERSON_DUAL_ID}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(res.body.person.fullName).toBe('Ana Dupla');
    expect(res.body.family.name).toBe('Família Dupla');
    expect(res.body.ministries).toEqual([
      { ministry: MinistryCode.WORSHIP, role: 'MINISTER', skills: ['Voz', 'Violão'] },
      { ministry: MinistryCode.KIDS, role: 'VOLUNTEER', skills: [] },
    ]);

    await request(app.getHttpServer())
      .get(`/api/v1/members-overview/${PERSON_CHURCH_B_ID}`)
      .set('Authorization', 'Bearer token-admin')
      .expect(404);
  });
});
