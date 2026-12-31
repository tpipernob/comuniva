import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  FamilyMemberRole,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
} from '@comuniva/shared';
import {
  ChurchRole as PrismaChurchRole,
  FamilyMemberRole as PrismaFamilyMemberRole,
  GuardianRelationship as PrismaGuardianRelationship,
  PersonAffiliation as PrismaPersonAffiliation,
  PersonGender as PrismaPersonGender,
  PersonMembershipStatus as PrismaPersonMembershipStatus,
  Prisma,
  type Family,
  type FamilyMember,
  type Person,
  type PersonGuardian,
  type User,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleService } from './people.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440010';
const USER_ID = '550e8400-e29b-41d4-a716-446655440020';

function makeUser(overrides: Partial<User> = {}): User {
  const now = new Date('2026-12-17T16:00:00.000Z');
  return {
    id: USER_ID,
    authUserId: 'sub-user',
    email: 'membro@igreja.com',
    name: 'João Pedro',
    avatarUrl: null,
    isActive: true,
    preferences: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makePerson(overrides: Partial<Person> = {}): Person {
  const now = new Date('2026-12-17T16:00:00.000Z');
  return {
    id: PERSON_ID,
    churchId: CHURCH_ID,
    userId: null,
    fullName: 'João Pedro Silva',
    displayName: 'JP',
    gender: PrismaPersonGender.MALE,
    birthDate: null,
    birthMonth: null,
    affiliation: PrismaPersonAffiliation.CHURCH,
    membershipStatus: PrismaPersonMembershipStatus.ATTENDEE,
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
    email: 'membro@igreja.com',
    phone: '11999990000',
    notes: 'Nota privada da liderança',
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeFamily(overrides: Partial<Family> = {}): Family {
  const now = new Date('2026-12-25T16:00:00.000Z');
  return {
    id: '550e8400-e29b-41d4-a716-446655440070',
    churchId: CHURCH_ID,
    name: 'Família Silva',
    notes: 'Nota privada da família',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeFamilyMember(overrides: Partial<FamilyMember> = {}): FamilyMember {
  const now = new Date('2026-12-25T16:00:00.000Z');
  return {
    id: '550e8400-e29b-41d4-a716-446655440080',
    churchId: CHURCH_ID,
    familyId: '550e8400-e29b-41d4-a716-446655440070',
    personId: PERSON_ID,
    role: PrismaFamilyMemberRole.SPOUSE,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeGuardianLink(overrides: Partial<PersonGuardian> = {}): PersonGuardian {
  const now = new Date('2026-12-19T12:00:00.000Z');
  return {
    id: '550e8400-e29b-41d4-a716-446655440090',
    churchId: CHURCH_ID,
    dependentPersonId: '550e8400-e29b-41d4-a716-446655440050',
    guardianPersonId: PERSON_ID,
    relationship: PrismaGuardianRelationship.PARENT,
    isPrimary: true,
    canPickup: true,
    notes: 'Nota interna do vínculo',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    userId: USER_ID,
    authUserId: 'sub-user',
    email: 'membro@igreja.com',
    churchId: CHURCH_ID,
    role: ChurchRole.MEMBER,
    ...overrides,
  };
}

function createPrismaMock() {
  const mock = {
    church: {
      findUnique: jest.fn().mockResolvedValue({ timezone: 'America/Sao_Paulo' }),
    },
    person: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    personGuardian: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    personRelationship: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    family: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      findFirstOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    familyMember: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
    churchMembership: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  mock.$transaction.mockImplementation(async (callback: (tx: typeof mock) => unknown) =>
    callback(mock),
  );
  return mock;
}

describe('PeopleService', () => {
  let service: PeopleService;
  let prisma: ReturnType<typeof createPrismaMock>;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new PeopleService(prisma as unknown as PrismaService);
  });

  describe('list & getById', () => {
    it('lists paginated people filtered by churchId, search, gender, isActive, and hasUser', async () => {
      const user = makeUser();
      const person = { ...makePerson({ userId: user.id }), user };
      prisma.person.findMany.mockResolvedValue([person]);
      prisma.person.count.mockResolvedValue(21);

      const result = await service.list(CHURCH_ID, {
        page: 2,
        pageSize: 10,
        search: 'João',
        gender: PersonGender.MALE,
        isActive: true,
        hasUser: true,
      });

      expect(prisma.person.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            churchId: CHURCH_ID,
            gender: PrismaPersonGender.MALE,
            isActive: true,
            userId: { not: null },
          }),
          skip: 10,
          take: 10,
        }),
      );
      expect(result.pagination).toEqual({
        page: 2,
        pageSize: 10,
        totalItems: 21,
        totalPages: 3,
      });
      expect(result.data[0]?.linkedUser?.email).toBe('membro@igreja.com');
    });

    it('returns totalPages = 0 when count is 0 and supports hasUser = false', async () => {
      prisma.person.findMany.mockResolvedValue([]);
      prisma.person.count.mockResolvedValue(0);

      const result = await service.list(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        hasUser: false,
      });

      expect(prisma.person.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            churchId: CHURCH_ID,
            userId: null,
          }),
        }),
      );
      expect(result.pagination.totalPages).toBe(0);
    });

    it('throws 404 when getById does not find person in church', async () => {
      prisma.person.findFirst.mockResolvedValue(null);

      await expect(service.getById(CHURCH_ID, PERSON_ID)).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
        status: HttpStatus.NOT_FOUND,
      });
    });

    it('returns PersonDto when getById finds person in church', async () => {
      prisma.person.findFirst.mockResolvedValue({ ...makePerson(), user: null });

      const result = await service.getById(CHURCH_ID, PERSON_ID);
      expect(result.id).toBe(PERSON_ID);
      expect(result.notes).toBe('Nota privada da liderança');
    });
  });

  describe('create', () => {
    it('creates person without email or userId', async () => {
      const created = { ...makePerson({ email: null, userId: null }), user: null };
      prisma.person.create.mockResolvedValue(created);

      const result = await service.create(CHURCH_ID, {
        fullName: 'João Pedro Silva',
      });

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(result.userId).toBeNull();
    });

    it('auto-links active church member matching email when userId is omitted', async () => {
      const user = makeUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.churchMembership.findUnique.mockResolvedValue({
        churchId: CHURCH_ID,
        userId: user.id,
        role: PrismaChurchRole.MEMBER,
      });
      prisma.person.findUnique.mockResolvedValue(null);
      prisma.person.create.mockResolvedValue({ ...makePerson({ userId: user.id }), user });

      const result = await service.create(CHURCH_ID, {
        fullName: 'João Pedro Silva',
        email: 'membro@igreja.com',
      });

      expect(prisma.person.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            churchId: CHURCH_ID,
            userId: user.id,
            email: 'membro@igreja.com',
          }),
        }),
      );
      expect(result.userId).toBe(user.id);
    });

    it('skips auto-link when explicit userId is null', async () => {
      prisma.person.create.mockResolvedValue({ ...makePerson({ userId: null }), user: null });

      await service.create(CHURCH_ID, {
        fullName: 'João Pedro Silva',
        email: 'membro@igreja.com',
        userId: null,
      });

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.person.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: null }),
        }),
      );
    });

    it('throws 404 when manual userId does not belong to current church or is inactive', async () => {
      prisma.churchMembership.findUnique.mockResolvedValue(null);

      await expect(
        service.create(CHURCH_ID, {
          fullName: 'João Pedro',
          userId: USER_ID,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
        status: HttpStatus.NOT_FOUND,
      });
    });

    it('throws 409 when manual userId is already linked to another person in church', async () => {
      prisma.churchMembership.findUnique.mockResolvedValue({
        churchId: CHURCH_ID,
        userId: USER_ID,
        user: makeUser(),
      });
      prisma.person.findUnique.mockResolvedValue(
        makePerson({ id: 'other-person', userId: USER_ID }),
      );

      await expect(
        service.create(CHURCH_ID, {
          fullName: 'Outro Membro',
          userId: USER_ID,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        status: HttpStatus.CONFLICT,
      });
    });

    it('translates P2002 email constraint error into 409 CONFLICT', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.person.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: '6.19.3',
          meta: { target: ['church_id', 'email'] },
        }),
      );

      await expect(
        service.create(CHURCH_ID, {
          fullName: 'João Pedro',
          email: 'duplicado@igreja.com',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        status: HttpStatus.CONFLICT,
      });
    });
  });

  describe('update', () => {
    it('throws 404 when person is not in church', async () => {
      prisma.person.findFirst.mockResolvedValue(null);

      await expect(
        service.update(CHURCH_ID, PERSON_ID, { fullName: 'Novo Nome' }),
      ).rejects.toBeInstanceOf(AppException);
    });

    it('unlinks user when userId: null is passed', async () => {
      prisma.person.findFirst.mockResolvedValue(makePerson({ userId: USER_ID }));
      prisma.person.update.mockResolvedValue({ ...makePerson({ userId: null }), user: null });

      const updated = await service.update(CHURCH_ID, PERSON_ID, { userId: null });

      expect(prisma.person.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: null }),
        }),
      );
      expect(updated.userId).toBeNull();
    });

    it('auto-links when unlinked person receives a matching email', async () => {
      const user = makeUser();
      prisma.person.findFirst.mockResolvedValue(makePerson({ userId: null, email: null }));
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.churchMembership.findUnique.mockResolvedValue({
        churchId: CHURCH_ID,
        userId: user.id,
        role: PrismaChurchRole.MEMBER,
      });
      prisma.person.findUnique.mockResolvedValue(null);
      prisma.person.update.mockResolvedValue({ ...makePerson({ userId: user.id }), user });

      const updated = await service.update(CHURCH_ID, PERSON_ID, {
        email: 'membro@igreja.com',
      });

      expect(prisma.person.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: user.id, email: 'membro@igreja.com' }),
        }),
      );
      expect(updated.userId).toBe(user.id);
    });

    it('preserves existing userId when email is edited and userId is omitted', async () => {
      const user = makeUser();
      prisma.person.findFirst.mockResolvedValue(makePerson({ userId: user.id }));
      prisma.person.update.mockResolvedValue({
        ...makePerson({ userId: user.id, email: 'outro@igreja.com' }),
        user,
      });

      await service.update(CHURCH_ID, PERSON_ID, { email: 'outro@igreja.com' });

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.person.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { email: 'outro@igreja.com' },
        }),
      );
    });
  });

  describe('listLinkableUsers', () => {
    it('excludes already linked users except includeUserId', async () => {
      const linkedUser = makeUser({ id: 'u1', email: 'u1@igreja.com', name: 'Ana' });
      const freeUser = makeUser({ id: 'u2', email: 'u2@igreja.com', name: 'Bruno' });

      prisma.churchMembership.findMany.mockResolvedValue([
        { userId: 'u1', role: PrismaChurchRole.MEMBER, user: linkedUser },
        { userId: 'u2', role: PrismaChurchRole.ADMIN, user: freeUser },
      ]);
      prisma.person.findMany.mockResolvedValue([{ userId: 'u1' }]);

      const result = await service.listLinkableUsers(CHURCH_ID, {});
      expect(result.data).toEqual([
        {
          id: 'u2',
          email: 'u2@igreja.com',
          name: 'Bruno',
          avatarUrl: null,
          role: ChurchRole.ADMIN,
        },
      ]);

      const withIncluded = await service.listLinkableUsers(CHURCH_ID, { includeUserId: 'u1' });
      expect(withIncluded.data.map((item) => item.id)).toEqual(['u1', 'u2']);
    });
  });

  describe('/me self-profile (getMyProfile, createMyProfile, updateMyProfile)', () => {
    it('returns { person: null } when no linked or matching unlinked person exists', async () => {
      prisma.person.findUnique.mockResolvedValue(null);

      const res = await service.getMyProfile(makeActor());
      expect(res).toEqual({ person: null });
    });

    it('idempotently auto-links active unlinked person by normalized email and omits notes', async () => {
      const unlinked = makePerson({ userId: null, isActive: true });
      const linked = makePerson({ userId: USER_ID, isActive: true });

      prisma.person.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(unlinked)
        .mockResolvedValueOnce(linked);
      prisma.person.updateMany.mockResolvedValue({ count: 1 });

      const res = await service.getMyProfile(makeActor({ email: '  MEMBRO@IGREJA.COM ' }));

      expect(prisma.person.updateMany).toHaveBeenCalledWith({
        where: {
          id: unlinked.id,
          churchId: CHURCH_ID,
          userId: null,
          isActive: true,
        },
        data: { userId: USER_ID },
      });
      expect(res.person).toBeTruthy();
      expect('notes' in (res.person as object)).toBe(false);
    });

    it('handles concurrent P2002 during auto-link by re-fetching linked person', async () => {
      const unlinked = makePerson({ userId: null, isActive: true });
      const linked = makePerson({ userId: USER_ID, isActive: true });

      prisma.person.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(unlinked)
        .mockResolvedValueOnce(linked);
      prisma.person.updateMany.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Race', {
          code: 'P2002',
          clientVersion: '6.19.3',
        }),
      );

      const res = await service.getMyProfile(makeActor());
      expect(res.person?.userId).toBe(USER_ID);
    });

    it('createMyProfile creates new person inheriting normalized actor email without notes', async () => {
      prisma.person.findUnique.mockResolvedValue(null);
      prisma.person.create.mockResolvedValue(makePerson({ userId: USER_ID }));

      const res = await service.createMyProfile(makeActor({ email: '  Membro@Igreja.COM ' }), {
        fullName: 'João Pedro Silva',
        displayName: 'JP',
        phone: '11999990000',
        gender: PersonGender.MALE,
      });

      expect(prisma.person.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          churchId: CHURCH_ID,
          userId: USER_ID,
          email: 'membro@igreja.com',
          isActive: true,
        }),
      });
      expect('notes' in res).toBe(false);
    });

    it('createMyProfile atomically claims an active unlinked person with matching email', async () => {
      const unlinked = makePerson({ userId: null, isActive: true });
      const claimed = makePerson({ userId: USER_ID, displayName: 'Jota' });

      prisma.person.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(unlinked)
        .mockResolvedValueOnce(claimed);
      prisma.person.updateMany.mockResolvedValue({ count: 1 });

      const res = await service.createMyProfile(makeActor(), {
        fullName: 'João Pedro Silva',
        displayName: 'Jota',
      });

      expect(res.displayName).toBe('Jota');
      expect('notes' in res).toBe(false);
    });

    it('createMyProfile throws 409 if user already linked or matching email person is inactive', async () => {
      prisma.person.findUnique.mockResolvedValueOnce(makePerson({ userId: USER_ID }));

      await expect(
        service.createMyProfile(makeActor(), { fullName: 'João Pedro' }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        status: HttpStatus.CONFLICT,
      });

      prisma.person.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makePerson({ userId: null, isActive: false }));

      await expect(
        service.createMyProfile(makeActor(), { fullName: 'João Pedro' }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        status: HttpStatus.CONFLICT,
      });
    });

    it('updateMyProfile throws 404 if unlinked and 403 if inactive', async () => {
      prisma.person.findUnique.mockResolvedValue(null);
      await expect(
        service.updateMyProfile(makeActor(), { displayName: 'Novo' }),
      ).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
        status: HttpStatus.NOT_FOUND,
      });

      prisma.person.findUnique.mockResolvedValueOnce(
        makePerson({ userId: USER_ID, isActive: false }),
      );
      await expect(
        service.updateMyProfile(makeActor(), { displayName: 'Novo' }),
      ).rejects.toMatchObject({
        code: ErrorCode.FORBIDDEN,
        status: HttpStatus.FORBIDDEN,
      });
    });

    it('updateMyProfile updates allowed fields and omits notes', async () => {
      prisma.person.findUnique.mockResolvedValue(makePerson({ userId: USER_ID, isActive: true }));
      prisma.person.update.mockResolvedValue(
        makePerson({
          userId: USER_ID,
          displayName: 'Novo Apelido',
          gender: PrismaPersonGender.FEMALE,
        }),
      );

      const res = await service.updateMyProfile(makeActor(), {
        displayName: 'Novo Apelido',
        gender: PersonGender.FEMALE,
      });

      expect(res.displayName).toBe('Novo Apelido');
      expect(res.gender).toBe(PersonGender.FEMALE);
      expect('notes' in res).toBe(false);
    });
  });

  describe('downstream facade methods', () => {
    it('findSummaryByIdInChurch, findSummariesByIdsInChurch, and resolvePersonForUser scope by churchId and omit notes', async () => {
      const person = makePerson({ userId: USER_ID });
      prisma.person.findFirst.mockResolvedValue(person);
      prisma.person.findMany.mockResolvedValue([person]);
      prisma.person.findUnique.mockResolvedValue(person);

      const single = await service.findSummaryByIdInChurch(CHURCH_ID, PERSON_ID);
      expect(single?.id).toBe(PERSON_ID);
      expect('notes' in (single as object)).toBe(false);

      expect(await service.findSummariesByIdsInChurch(CHURCH_ID, [])).toEqual([]);
      expect(prisma.person.findMany).not.toHaveBeenCalled();

      const batch = await service.findSummariesByIdsInChurch(CHURCH_ID, [PERSON_ID]);
      expect(batch).toHaveLength(1);
      expect('notes' in (batch[0] as object)).toBe(false);

      const resolved = await service.resolvePersonForUser(CHURCH_ID, USER_ID, 'membro@igreja.com');
      expect(resolved?.userId).toBe(USER_ID);
      expect('notes' in (resolved as object)).toBe(false);
    });

    it('listActiveSummariesInChurch filters active people by churchId, search, and optional affiliation without exposing notes', async () => {
      const person = makePerson({ userId: USER_ID, affiliation: PrismaPersonAffiliation.VISITOR });
      prisma.person.findMany.mockResolvedValue([person]);

      const result = await service.listActiveSummariesInChurch(
        CHURCH_ID,
        '  João  ',
        PersonAffiliation.VISITOR,
      );

      expect(prisma.person.findMany).toHaveBeenCalledWith({
        where: {
          churchId: CHURCH_ID,
          isActive: true,
          affiliation: PrismaPersonAffiliation.VISITOR,
          OR: [
            { fullName: { contains: 'João', mode: 'insensitive' } },
            { displayName: { contains: 'João', mode: 'insensitive' } },
          ],
        },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      });
      expect(result).toHaveLength(1);
      expect(result[0]?.fullName).toBe('João Pedro Silva');
      expect(result[0]?.affiliation).toBe(PersonAffiliation.VISITOR);
      expect('notes' in (result[0] as object)).toBe(false);
    });

    it('supports createPersonForModule, updatePersonBasicForModule, and guardian facade methods without exposing notes', async () => {
      const child = makePerson({
        id: '550e8400-e29b-41d4-a716-446655440050',
        fullName: 'Pedro Silva',
        birthDate: new Date(Date.UTC(2020, 4, 10)),
        affiliation: PrismaPersonAffiliation.VISITOR,
      });
      const guardian = makePerson({ id: PERSON_ID, fullName: 'João Pedro Silva' });
      const link = {
        ...makeGuardianLink({ dependentPersonId: child.id, guardianPersonId: guardian.id }),
        dependentPerson: child,
        guardianPerson: guardian,
      };

      prisma.person.create.mockResolvedValue({ ...child, user: null });
      const created = await service.createPersonForModule(CHURCH_ID, {
        fullName: 'Pedro Silva',
        birthDate: '2020-05-10',
        affiliation: PersonAffiliation.VISITOR,
        userId: null,
      });
      expect(created.affiliation).toBe(PersonAffiliation.VISITOR);
      expect(created.birthDate).toBe('2020-05-10');
      expect('notes' in created).toBe(false);

      prisma.person.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.updatePersonBasicForModule(CHURCH_ID, child.id, {
          affiliation: PersonAffiliation.CHURCH,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

      prisma.person.findFirst.mockResolvedValueOnce(child);
      prisma.person.update.mockResolvedValueOnce({
        ...child,
        affiliation: PrismaPersonAffiliation.CHURCH,
      });
      const updated = await service.updatePersonBasicForModule(CHURCH_ID, child.id, {
        affiliation: PersonAffiliation.CHURCH,
        birthDate: '2020-05-11',
      });
      expect(updated.affiliation).toBe(PersonAffiliation.CHURCH);
      expect('notes' in updated).toBe(false);

      expect(await service.listGuardiansForDependentsInChurch(CHURCH_ID, [])).toEqual([]);
      prisma.personGuardian.findMany.mockResolvedValueOnce([link]);
      const guardians = await service.listGuardiansForDependentsInChurch(CHURCH_ID, [child.id]);
      expect(guardians).toHaveLength(1);
      expect('notes' in (guardians[0] as object)).toBe(false);

      prisma.personGuardian.findMany.mockResolvedValueOnce([link]);
      const dependents = await service.listDependentsForGuardianInChurch(CHURCH_ID, guardian.id);
      expect(dependents).toHaveLength(1);
      expect('notes' in (dependents[0] as object)).toBe(false);

      prisma.person.findFirst.mockResolvedValueOnce(child).mockResolvedValueOnce(guardian);
      prisma.personGuardian.create.mockResolvedValueOnce(link);
      const linked = await service.linkGuardianInChurch(CHURCH_ID, child.id, {
        guardianPersonId: guardian.id,
      });
      expect(linked.id).toBe(link.id);

      prisma.personGuardian.deleteMany.mockResolvedValueOnce({ count: 1 });
      await expect(
        service.unlinkGuardianInChurch(CHURCH_ID, child.id, link.id),
      ).resolves.toBeUndefined();
    });
  });

  describe('people-family: birthDate, affiliation, /me/dependents, and guardians', () => {
    it('filters by affiliation, rejects future birthDate with 422, and promotes VISITOR to CHURCH', async () => {
      const visitor = makePerson({
        affiliation: PrismaPersonAffiliation.VISITOR,
        birthDate: new Date(Date.UTC(2021, 0, 15)),
      });
      prisma.person.findMany.mockResolvedValue([{ ...visitor, user: null }]);
      prisma.person.count.mockResolvedValue(1);

      const listRes = await service.list(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        affiliation: PersonAffiliation.VISITOR,
      });
      expect(prisma.person.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            churchId: CHURCH_ID,
            affiliation: PrismaPersonAffiliation.VISITOR,
          }),
        }),
      );
      expect(listRes.data[0]?.affiliation).toBe(PersonAffiliation.VISITOR);
      expect(listRes.data[0]?.birthDate).toBe('2021-01-15');

      await expect(
        service.create(CHURCH_ID, {
          fullName: 'Bebê Futuro',
          birthDate: '2999-01-01',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });

      prisma.person.findFirst.mockResolvedValueOnce(visitor);
      prisma.person.update.mockResolvedValueOnce({
        ...visitor,
        affiliation: PrismaPersonAffiliation.CHURCH,
        user: null,
      });
      const promoted = await service.update(CHURCH_ID, visitor.id, {
        affiliation: PersonAffiliation.CHURCH,
      });
      expect(promoted.affiliation).toBe(PersonAffiliation.CHURCH);
    });

    it('handles listMyDependents for unlinked user, inactive profile, and active parent with coGuardians', async () => {
      const actor = makeActor();
      prisma.person.findUnique.mockResolvedValue(null);
      expect(await service.listMyDependents(actor)).toEqual({ data: [] });

      prisma.person.findUnique.mockResolvedValueOnce(
        makePerson({ userId: USER_ID, isActive: false }),
      );
      await expect(service.listMyDependents(actor)).rejects.toMatchObject({
        code: ErrorCode.FORBIDDEN,
        status: HttpStatus.FORBIDDEN,
      });

      const parent = makePerson({ id: PERSON_ID, userId: USER_ID, isActive: true });
      const otherParent = makePerson({
        id: '550e8400-e29b-41d4-a716-446655440060',
        fullName: 'Maria Silva',
        displayName: 'Mari',
        phone: '11988880000',
      });
      const child = makePerson({
        id: '550e8400-e29b-41d4-a716-446655440050',
        fullName: 'Lucas Silva',
        displayName: 'Luquinhas',
        birthDate: new Date(Date.UTC(2020, 4, 10)),
      });
      const myLink = makeGuardianLink({
        id: '550e8400-e29b-41d4-a716-446655440091',
        dependentPersonId: child.id,
        guardianPersonId: parent.id,
      });
      const coLink = {
        ...makeGuardianLink({
          id: '550e8400-e29b-41d4-a716-446655440092',
          dependentPersonId: child.id,
          guardianPersonId: otherParent.id,
        }),
        guardianPerson: otherParent,
      };

      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.personGuardian.findMany.mockResolvedValueOnce([
        {
          ...myLink,
          dependentPerson: {
            ...child,
            guardianLinks: [{ ...myLink, guardianPerson: parent }, coLink],
          },
        },
      ]);

      const res = await service.listMyDependents(actor);
      expect(res.data).toHaveLength(1);
      expect(res.data[0]?.coGuardians).toHaveLength(1);
      expect(res.data[0]?.coGuardians[0]?.fullName).toBe('Maria Silva');
      expect('notes' in (res.data[0] as object)).toBe(false);
      expect('notes' in (res.data[0]?.coGuardians[0] as object)).toBe(false);
    });

    it('handles createMyDependent privacy-safe duplicate alerts, confirmation, and errors', async () => {
      const actor = makeActor();

      // Actor without profile -> 404
      prisma.person.findUnique.mockResolvedValue(null);
      await expect(
        service.createMyDependent(actor, {
          fullName: 'Lucas Silva',
          birthDate: '2020-05-10',
        }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND, status: HttpStatus.NOT_FOUND });

      const parent = makePerson({ id: PERSON_ID, userId: USER_ID, isActive: true });
      const existingChild = makePerson({
        id: '550e8400-e29b-41d4-a716-446655440050',
        fullName: 'Lucas Gabriel Silva',
        birthDate: new Date(Date.UTC(2020, 4, 10)),
      });

      // Already linked -> 409 ALREADY_LINKED_DEPENDENT even with confirmNotDuplicate
      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.person.findMany.mockResolvedValueOnce([
        { ...existingChild, guardianLinks: [{ id: 'link-1' }] },
      ]);
      await expect(
        service.createMyDependent(actor, {
          fullName: 'Lucas Silva',
          birthDate: '2020-05-10',
          confirmNotDuplicate: true,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        details: { reason: 'ALREADY_LINKED_DEPENDENT' },
      });

      // Possible duplicate -> 409 without leaking other family PII/IDs
      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.person.findMany.mockResolvedValueOnce([{ ...existingChild, guardianLinks: [] }]);
      try {
        await service.createMyDependent(actor, {
          fullName: 'Lucas Silva',
          birthDate: '2020-05-10',
        });
        fail('Expected duplicate conflict');
      } catch (err) {
        const appErr = err as AppException;
        expect(appErr.code).toBe(ErrorCode.CONFLICT);
        expect(appErr.details).toEqual({ reason: 'POSSIBLE_DUPLICATE_DEPENDENT' });
        expect(appErr.message).not.toContain(existingChild.id);
        expect(appErr.message).not.toContain('Gabriel');
      }

      // Confirm not duplicate -> creates transactionally
      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.person.findMany.mockResolvedValueOnce([{ ...existingChild, guardianLinks: [] }]);
      const newChild = makePerson({
        id: '550e8400-e29b-41d4-a716-446655440055',
        fullName: 'Lucas Silva',
        birthDate: new Date(Date.UTC(2020, 4, 10)),
      });
      prisma.person.create.mockResolvedValueOnce(newChild);
      prisma.personGuardian.create.mockResolvedValueOnce(
        makeGuardianLink({ dependentPersonId: newChild.id, guardianPersonId: parent.id }),
      );
      prisma.familyMember.findFirst.mockResolvedValueOnce(null);
      prisma.family.create.mockResolvedValueOnce(makeFamily({ id: 'family-auto-1' }));
      prisma.familyMember.create.mockResolvedValueOnce(
        makeFamilyMember({ familyId: 'family-auto-1', personId: parent.id }),
      );
      prisma.personGuardian.findMany
        .mockResolvedValueOnce([]) // attachUngroupedDependentsToFamilyTx
        .mockResolvedValueOnce([]); // coGuardians after create
      prisma.familyMember.createMany.mockResolvedValueOnce({ count: 1 });
      prisma.familyMember.findMany.mockResolvedValueOnce([
        { personId: parent.id, role: PrismaFamilyMemberRole.RESPONSIBLE },
        { personId: newChild.id, role: PrismaFamilyMemberRole.CHILD },
      ]);
      prisma.personGuardian.createMany.mockResolvedValueOnce({ count: 0 });

      const created = await service.createMyDependent(actor, {
        fullName: 'Lucas Silva',
        birthDate: '2020-05-10',
        confirmNotDuplicate: true,
        relationship: GuardianRelationship.PARENT,
      });
      expect(created.dependentPersonId).toBe(newChild.id);
      expect(created.coGuardians).toEqual([]);
    });

    it('updates own dependent and rejects unlinked (404) or inactive dependent (403)', async () => {
      const actor = makeActor();
      const parent = makePerson({ id: PERSON_ID, userId: USER_ID, isActive: true });
      const childId = '550e8400-e29b-41d4-a716-446655440050';

      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.personGuardian.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.updateMyDependent(actor, childId, { displayName: 'Lu' }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.personGuardian.findFirst.mockResolvedValueOnce({
        ...makeGuardianLink({ dependentPersonId: childId, guardianPersonId: parent.id }),
        dependentPerson: makePerson({ id: childId, isActive: false }),
      });
      await expect(
        service.updateMyDependent(actor, childId, { displayName: 'Lu' }),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

      const activeChild = makePerson({
        id: childId,
        fullName: 'Lucas Silva',
        birthDate: new Date(Date.UTC(2020, 4, 10)),
        isActive: true,
      });
      const existingLink = makeGuardianLink({
        dependentPersonId: childId,
        guardianPersonId: parent.id,
      });
      prisma.person.findUnique.mockResolvedValueOnce(parent);
      prisma.personGuardian.findFirst.mockResolvedValueOnce({
        ...existingLink,
        dependentPerson: activeChild,
      });
      prisma.person.update.mockResolvedValueOnce({ ...activeChild, displayName: 'Lu' });
      prisma.personGuardian.update.mockResolvedValueOnce({
        ...existingLink,
        relationship: PrismaGuardianRelationship.RELATIVE,
      });
      prisma.personGuardian.findMany.mockResolvedValueOnce([]);

      const updated = await service.updateMyDependent(actor, childId, {
        displayName: 'Lu',
        birthDate: '2020-05-10',
        relationship: GuardianRelationship.RELATIVE,
      });
      expect(updated.displayName).toBe('Lu');
      expect(updated.relationship).toBe(GuardianRelationship.RELATIVE);
    });

    it('manages leadership guardian links with self-link 422, duplicate 409, cross-church 404, update, and unlink', async () => {
      const childId = '550e8400-e29b-41d4-a716-446655440050';
      const guardianId = PERSON_ID;
      const child = makePerson({ id: childId, fullName: 'Lucas Silva' });
      const guardian = makePerson({ id: guardianId, fullName: 'João Pedro Silva' });
      const link = {
        ...makeGuardianLink({ dependentPersonId: childId, guardianPersonId: guardianId }),
        dependentPerson: child,
        guardianPerson: guardian,
      };

      prisma.person.findFirst.mockResolvedValueOnce(null);
      await expect(service.listPersonGuardians(CHURCH_ID, childId)).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
      });

      prisma.person.findFirst.mockResolvedValueOnce({ id: childId });
      prisma.personGuardian.findMany.mockResolvedValueOnce([link]).mockResolvedValueOnce([]);
      const listed = await service.listPersonGuardians(CHURCH_ID, childId);
      expect(listed.guardians).toHaveLength(1);
      expect(listed.dependents).toEqual([]);

      await expect(
        service.linkGuardian(CHURCH_ID, childId, { guardianPersonId: childId }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });

      prisma.person.findFirst.mockResolvedValueOnce({ id: childId }).mockResolvedValueOnce(null);
      await expect(
        service.linkGuardian(CHURCH_ID, childId, { guardianPersonId: guardianId }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

      prisma.person.findFirst
        .mockResolvedValueOnce({ id: childId })
        .mockResolvedValueOnce({ id: guardianId });
      prisma.personGuardian.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique', {
          code: 'P2002',
          clientVersion: '6.0.0',
        }),
      );
      await expect(
        service.linkGuardian(CHURCH_ID, childId, { guardianPersonId: guardianId }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, status: HttpStatus.CONFLICT });

      prisma.personGuardian.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.updateGuardianLink(CHURCH_ID, childId, link.id, { canPickup: false }),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

      prisma.personGuardian.findFirst.mockResolvedValueOnce({ id: link.id });
      prisma.personGuardian.update.mockResolvedValueOnce({ ...link, canPickup: false });
      const updatedLink = await service.updateGuardianLink(CHURCH_ID, childId, link.id, {
        canPickup: false,
      });
      expect(updatedLink.canPickup).toBe(false);

      prisma.personGuardian.deleteMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.unlinkGuardian(CHURCH_ID, childId, link.id)).rejects.toMatchObject({
        code: ErrorCode.NOT_FOUND,
      });

      prisma.personGuardian.deleteMany.mockResolvedValueOnce({ count: 1 });
      await expect(service.unlinkGuardian(CHURCH_ID, childId, link.id)).resolves.toBeUndefined();
    });
  });

  describe('people-members (V3)', () => {
    it('syncs affiliation <-> membershipStatus and baptism consistency on create/update', async () => {
      prisma.person.create.mockImplementationOnce(async ({ data }) => ({
        ...makePerson(),
        ...data,
        user: null,
        familyMembership: null,
      }));

      const created = await service.create(CHURCH_ID, {
        fullName: 'Ana Membro',
        membershipStatus: PersonMembershipStatus.MEMBER,
        maritalStatus: PersonMaritalStatus.MARRIED,
        birthDate: '1990-05-10',
        baptismDate: '2010-08-15',
        joinedChurchAt: '2015-01-10',
        addressZipCode: '01001-000',
        addressStreet: 'Praça da Sé',
        addressCity: 'São Paulo',
        addressState: 'SP',
      });

      expect(created.affiliation).toBe(PersonAffiliation.CHURCH);
      expect(created.membershipStatus).toBe(PersonMembershipStatus.MEMBER);
      expect(created.isBaptized).toBe(true);
      expect(created.baptismDate).toBe('2010-08-15');
      expect(prisma.person.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            birthMonth: 5,
            affiliation: PrismaPersonAffiliation.CHURCH,
            membershipStatus: PrismaPersonMembershipStatus.MEMBER,
            isBaptized: true,
          }),
        }),
      );

      // Contradictory affiliation/membershipStatus -> 422
      prisma.person.findFirst.mockResolvedValueOnce(
        makePerson({
          affiliation: PrismaPersonAffiliation.CHURCH,
          membershipStatus: PrismaPersonMembershipStatus.MEMBER,
        }),
      );
      await expect(
        service.update(CHURCH_ID, PERSON_ID, {
          affiliation: PersonAffiliation.VISITOR,
          membershipStatus: PersonMembershipStatus.MEMBER,
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });

      // isBaptized: false clears baptismDate
      prisma.person.findFirst.mockResolvedValueOnce(
        makePerson({
          isBaptized: true,
          baptismDate: new Date(Date.UTC(2010, 7, 15)),
        }),
      );
      prisma.person.update.mockImplementationOnce(async ({ data }) => ({
        ...makePerson(),
        ...data,
        user: null,
        familyMembership: null,
      }));
      const cleared = await service.update(CHURCH_ID, PERSON_ID, { isBaptized: false });
      expect(cleared.isBaptized).toBe(false);
      expect(cleared.baptismDate).toBeNull();
    });

    it('creates, updates, deletes families and enforces single family and max 2 spouses', async () => {
      const p1 = makePerson({ id: '550e8400-e29b-41d4-a716-446655440011', fullName: 'Ana Silva' });
      const p2 = makePerson({ id: '550e8400-e29b-41d4-a716-446655440012', fullName: 'Beto Silva' });
      const p3 = makePerson({ id: '550e8400-e29b-41d4-a716-446655440013', fullName: 'Caio Silva' });
      const fam = makeFamily();

      // Rejects 3 spouses on create
      await expect(
        service.createFamily(CHURCH_ID, {
          name: 'Família Silva',
          members: [
            { personId: p1.id, role: FamilyMemberRole.SPOUSE },
            { personId: p2.id, role: FamilyMemberRole.SPOUSE },
            { personId: p3.id, role: FamilyMemberRole.SPOUSE },
          ],
        }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, status: HttpStatus.CONFLICT });

      // Rejects person already in another family
      prisma.person.findMany.mockResolvedValueOnce([{ id: p1.id }]);
      prisma.familyMember.findMany.mockResolvedValueOnce([{ personId: p1.id }]);
      await expect(
        service.createFamily(CHURCH_ID, {
          name: 'Família Silva',
          members: [{ personId: p1.id, role: FamilyMemberRole.SPOUSE }],
        }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, status: HttpStatus.CONFLICT });

      // Valid createFamily
      prisma.person.findMany.mockResolvedValueOnce([{ id: p1.id }, { id: p2.id }]);
      prisma.familyMember.findMany.mockResolvedValueOnce([]);
      prisma.family.create.mockResolvedValueOnce(fam);
      prisma.familyMember.createMany.mockResolvedValueOnce({ count: 2 });
      prisma.family.findFirstOrThrow.mockResolvedValueOnce({
        ...fam,
        members: [
          {
            ...makeFamilyMember({ personId: p2.id, role: PrismaFamilyMemberRole.SPOUSE }),
            person: p2,
          },
          {
            ...makeFamilyMember({ personId: p1.id, role: PrismaFamilyMemberRole.SPOUSE }),
            person: p1,
          },
        ],
      });
      const createdFamily = await service.createFamily(CHURCH_ID, {
        name: 'Família Silva',
        members: [
          { personId: p1.id, role: FamilyMemberRole.SPOUSE },
          { personId: p2.id, role: FamilyMemberRole.SPOUSE },
        ],
      });
      expect(createdFamily.members.map((m) => m.person.fullName)).toEqual([
        'Ana Silva',
        'Beto Silva',
      ]);

      // Rejects adding 3rd SPOUSE
      prisma.family.findFirst.mockResolvedValueOnce({
        ...fam,
        members: [
          makeFamilyMember({ personId: p1.id, role: PrismaFamilyMemberRole.SPOUSE }),
          makeFamilyMember({ personId: p2.id, role: PrismaFamilyMemberRole.SPOUSE }),
        ],
      });
      prisma.person.findFirst.mockResolvedValueOnce({ id: p3.id });
      prisma.familyMember.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.addFamilyMember(CHURCH_ID, fam.id, {
          personId: p3.id,
          role: FamilyMemberRole.SPOUSE,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, status: HttpStatus.CONFLICT });

      // Valid addFamilyMember as CHILD
      prisma.family.findFirst.mockResolvedValueOnce({ ...fam, members: [] }).mockResolvedValueOnce({
        ...fam,
        members: [
          {
            ...makeFamilyMember({ personId: p3.id, role: PrismaFamilyMemberRole.CHILD }),
            person: p3,
          },
        ],
      });
      prisma.person.findFirst.mockResolvedValueOnce({ id: p3.id });
      prisma.familyMember.findFirst.mockResolvedValueOnce(null);
      prisma.familyMember.create.mockResolvedValueOnce(
        makeFamilyMember({ personId: p3.id, role: PrismaFamilyMemberRole.CHILD }),
      );
      const afterAdd = await service.addFamilyMember(CHURCH_ID, fam.id, {
        personId: p3.id,
        role: FamilyMemberRole.CHILD,
      });
      expect(afterAdd.members[0]?.role).toBe(FamilyMemberRole.CHILD);

      // Update/remove member & delete family
      prisma.familyMember.findFirst.mockResolvedValueOnce({ id: 'fm-1' });
      prisma.familyMember.delete.mockResolvedValueOnce({});
      await expect(service.removeFamilyMember(CHURCH_ID, fam.id, p3.id)).resolves.toBeUndefined();

      prisma.family.findFirst.mockResolvedValueOnce({ id: fam.id });
      prisma.family.delete.mockResolvedValueOnce({});
      await expect(service.deleteFamily(CHURCH_ID, fam.id)).resolves.toBeUndefined();
    });

    it('returns getPersonFamily in a single call and exposes overview facade methods', async () => {
      const fam = makeFamily();
      const p1 = makePerson({ id: PERSON_ID, fullName: 'João Pedro Silva' });
      prisma.person.findFirst.mockResolvedValueOnce({
        ...p1,
        familyMembership: makeFamilyMember({ familyId: fam.id }),
      });
      prisma.family.findFirst.mockResolvedValueOnce({
        ...fam,
        members: [{ ...makeFamilyMember({ personId: p1.id }), person: p1 }],
      });
      prisma.personGuardian.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
      prisma.personRelationship.findMany.mockResolvedValueOnce([]);

      const detail = await service.getPersonFamily(CHURCH_ID, p1.id);
      expect(detail.family?.name).toBe('Família Silva');
      expect(detail.guardians).toEqual([]);
      expect(detail.dependents).toEqual([]);
      expect(detail.relationships).toEqual([]);

      // Empty personIds short-circuit on listPeopleForOverview
      const emptyOverview = await service.listPeopleForOverview(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        personIds: [],
      });
      expect(emptyOverview.data).toEqual([]);
      expect(emptyOverview.pagination.totalItems).toBe(0);

      // getMembershipCountsForOverview
      prisma.person.count
        .mockResolvedValueOnce(40)
        .mockResolvedValueOnce(25)
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(22)
        .mockResolvedValueOnce(4);
      prisma.family.count.mockResolvedValueOnce(12);
      const counts = await service.getMembershipCountsForOverview(CHURCH_ID, 12);
      expect(counts).toEqual({
        totalActive: 40,
        members: 25,
        attendees: 10,
        visitors: 5,
        baptized: 22,
        familiesWithActiveMembers: 12,
        birthdaysThisMonth: 4,
      });
    });

    it('rejects future baptismDate and joinedChurchAt with 422', async () => {
      await expect(
        service.create(CHURCH_ID, {
          fullName: 'Data Futura',
          baptismDate: '2999-01-01',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });

      await expect(
        service.create(CHURCH_ID, {
          fullName: 'Entrada Futura',
          joinedChurchAt: '2999-01-01',
        }),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    });

    it('syncs linked user name on create, update, createMyProfile, updateMyProfile, and auto-link when active', async () => {
      // create with linked user
      const user = makeUser({ name: 'Nome Antigo' });
      const createdPerson = {
        ...makePerson({ userId: user.id, fullName: 'Marjorie Teixeira Franco' }),
        user,
      };
      prisma.user.findUnique.mockResolvedValueOnce(user);
      prisma.churchMembership.findUnique.mockResolvedValueOnce({
        churchId: CHURCH_ID,
        userId: user.id,
        role: PrismaChurchRole.MEMBER,
      });
      prisma.person.findUnique.mockResolvedValueOnce(null);
      prisma.person.create.mockResolvedValueOnce(createdPerson);

      const createdDto = await service.create(CHURCH_ID, {
        fullName: 'Marjorie Teixeira Franco',
        email: user.email,
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: { name: 'Marjorie Teixeira Franco' },
      });
      expect(createdDto.linkedUser?.name).toBe('Marjorie Teixeira Franco');

      // update when fullName changes
      prisma.user.update.mockClear();
      const existing = makePerson({ userId: user.id, fullName: 'Nome Velho' });
      const updated = {
        ...makePerson({ userId: user.id, fullName: 'Nome Atualizado' }),
        user: { ...user, name: 'Nome Velho' },
      };
      prisma.person.findFirst.mockResolvedValueOnce(existing);
      prisma.person.update.mockResolvedValueOnce(updated);

      const updatedDto = await service.update(CHURCH_ID, existing.id, {
        fullName: 'Nome Atualizado',
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: { name: 'Nome Atualizado' },
      });
      expect(updatedDto.linkedUser?.name).toBe('Nome Atualizado');

      // update does NOT sync when person is inactive
      prisma.user.update.mockClear();
      prisma.person.findFirst.mockResolvedValueOnce(existing);
      prisma.person.update.mockResolvedValueOnce({
        ...updated,
        isActive: false,
      });
      await service.update(CHURCH_ID, existing.id, { isActive: false });
      expect(prisma.user.update).not.toHaveBeenCalled();

      // createMyProfile new person
      prisma.user.update.mockClear();
      prisma.person.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      prisma.person.create.mockResolvedValueOnce(
        makePerson({ userId: USER_ID, fullName: 'Novo Perfil' }),
      );
      await service.createMyProfile(makeActor(), { fullName: 'Novo Perfil' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER_ID },
        data: { name: 'Novo Perfil' },
      });

      // updateMyProfile
      prisma.user.update.mockClear();
      prisma.person.findUnique.mockResolvedValueOnce(
        makePerson({ userId: USER_ID, fullName: 'Perfil Antigo' }),
      );
      prisma.person.update.mockResolvedValueOnce(
        makePerson({ userId: USER_ID, fullName: 'Perfil Editado' }),
      );
      prisma.familyMember.findFirst.mockResolvedValueOnce(null);
      await service.updateMyProfile(makeActor(), { fullName: 'Perfil Editado' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER_ID },
        data: { name: 'Perfil Editado' },
      });

      // getMyProfile: fast path (already linked) does NOT call user.update
      prisma.user.update.mockClear();
      prisma.person.findUnique.mockResolvedValueOnce(makePerson({ userId: USER_ID }));
      prisma.familyMember.findFirst.mockResolvedValueOnce(null);
      await service.getMyProfile(makeActor());
      expect(prisma.user.update).not.toHaveBeenCalled();

      // getMyProfile: auto-link by email syncs user.name once
      prisma.user.update.mockClear();
      const unlinked = makePerson({ userId: null, fullName: 'Marjorie Teixeira Franco' });
      prisma.person.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(unlinked)
        .mockResolvedValueOnce({ ...unlinked, userId: USER_ID });
      prisma.person.updateMany.mockResolvedValueOnce({ count: 1 });
      prisma.familyMember.findFirst.mockResolvedValueOnce(null);
      await service.getMyProfile(makeActor());
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER_ID },
        data: { name: 'Marjorie Teixeira Franco' },
      });
    });
  });
});
