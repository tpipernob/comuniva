import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  PersonAffiliation,
  PersonGender,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipTeamRole,
  type PersonSummary,
} from '@comuniva/shared';
import {
  PersonGender as PrismaPersonGender,
  Prisma,
  WorshipFunctionCategory as PrismaWorshipFunctionCategory,
  WorshipSkillPriority as PrismaWorshipSkillPriority,
  WorshipTeamRole as PrismaWorshipTeamRole,
  type WorshipFunction,
  type WorshipTeamMember,
} from '@prisma/client';
import type { PrismaService } from '../../common/database/prisma.service';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { PeopleService } from '../people/people.service';
import { DEFAULT_WORSHIP_FUNCTIONS } from './worship-team.presets';
import { WorshipTeamService } from './worship-team.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const USER_ID = '550e8400-e29b-41d4-a716-446655440010';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440020';
const PERSON_2_ID = '550e8400-e29b-41d4-a716-446655440021';
const TEAM_MEMBER_ID = '550e8400-e29b-41d4-a716-446655440030';
const FUNC_A_ID = '550e8400-e29b-41d4-a716-446655440041';
const FUNC_B_ID = '550e8400-e29b-41d4-a716-446655440042';
const FUNC_C_ID = '550e8400-e29b-41d4-a716-446655440043';

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    userId: USER_ID,
    authUserId: 'sub-user',
    email: 'user@igreja.com',
    churchId: CHURCH_ID,
    role: ChurchRole.MEMBER,
    ...overrides,
  };
}

function makePersonSummary(overrides: Partial<PersonSummary> = {}): PersonSummary {
  return {
    id: PERSON_ID,
    churchId: CHURCH_ID,
    userId: USER_ID,
    fullName: 'João Pedro Silva',
    displayName: 'JP',
    gender: PersonGender.MALE,
    birthDate: null,
    affiliation: PersonAffiliation.CHURCH,
    email: 'user@igreja.com',
    phone: '11999990000',
    isActive: true,
    ...overrides,
  };
}

function makeFunction(overrides: Partial<WorshipFunction> = {}): WorshipFunction {
  const now = new Date('2026-12-17T17:00:00.000Z');
  return {
    id: FUNC_A_ID,
    churchId: CHURCH_ID,
    name: 'Violão',
    slug: 'violao',
    category: PrismaWorshipFunctionCategory.INSTRUMENT,
    displayOrder: 30,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeTeamMemberRow(overrides: Partial<WorshipTeamMember> = {}): WorshipTeamMember {
  const now = new Date('2026-12-17T17:00:00.000Z');
  return {
    id: TEAM_MEMBER_ID,
    churchId: CHURCH_ID,
    personId: PERSON_ID,
    role: PrismaWorshipTeamRole.MEMBER,
    isActive: true,
    notes: 'Nota privada do líder',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeFullMember(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-17T17:00:00.000Z');
  const fnA = makeFunction({
    id: FUNC_A_ID,
    name: 'Ministro de Louvor',
    slug: 'ministro-de-louvor',
    category: PrismaWorshipFunctionCategory.MINISTER,
  });
  const fnB = makeFunction({ id: FUNC_B_ID, name: 'Violão', slug: 'violao' });
  return {
    ...makeTeamMemberRow(),
    person: {
      id: PERSON_ID,
      fullName: 'João Pedro Silva',
      displayName: 'JP',
      gender: PrismaPersonGender.MALE,
      isActive: true,
      userId: USER_ID,
    },
    skills: [
      {
        id: '550e8400-e29b-41d4-a716-446655440051',
        churchId: CHURCH_ID,
        teamMemberId: TEAM_MEMBER_ID,
        functionId: FUNC_A_ID,
        priority: PrismaWorshipSkillPriority.PRIMARY,
        createdAt: now,
        updatedAt: now,
        function: fnA,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440052',
        churchId: CHURCH_ID,
        teamMemberId: TEAM_MEMBER_ID,
        functionId: FUNC_B_ID,
        priority: PrismaWorshipSkillPriority.SECONDARY,
        createdAt: now,
        updatedAt: now,
        function: fnB,
      },
    ],
    allowedCombinations: [
      {
        id: '550e8400-e29b-41d4-a716-446655440061',
        churchId: CHURCH_ID,
        teamMemberId: TEAM_MEMBER_ID,
        functionAId: FUNC_A_ID,
        functionBId: FUNC_B_ID,
        createdAt: now,
        functionA: fnA,
        functionB: fnB,
      },
    ],
    ...overrides,
  };
}

function createPrismaMock() {
  const txMock = {
    worshipTeamMember: {
      create: jest.fn(),
      update: jest.fn(),
      findFirst: jest.fn(),
    },
    worshipMemberSkill: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    worshipMemberAllowedCombination: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  return {
    txMock,
    worshipFunction: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
    },
    worshipTeamMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(async (callback: (tx: typeof txMock) => Promise<unknown>) =>
      callback(txMock),
    ),
  };
}

function createPeopleServiceMock() {
  return {
    resolvePersonForUser: jest.fn(),
    listActiveSummariesInChurch: jest.fn(),
    findSummaryByIdInChurch: jest.fn(),
  };
}

describe('WorshipTeamService', () => {
  let service: WorshipTeamService;
  let prisma: ReturnType<typeof createPrismaMock>;
  let peopleService: ReturnType<typeof createPeopleServiceMock>;

  beforeEach(() => {
    prisma = createPrismaMock();
    peopleService = createPeopleServiceMock();
    service = new WorshipTeamService(
      prisma as unknown as PrismaService,
      peopleService as unknown as PeopleService,
    );
  });

  describe('resolveActorAccess & getMyTeamStatus', () => {
    it('grants manage/view to global ADMIN/LEADER even without worship team membership and skips DB lookups on internal fast-path', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);

      const access = await service.resolveActorAccess(makeActor({ role: ChurchRole.ADMIN }));
      expect(access).toEqual({
        personId: null,
        teamMemberId: null,
        teamRole: null,
        isTeamMemberActive: false,
        canManageWorshipTeam: true,
        canViewWorshipTeam: true,
      });

      peopleService.resolvePersonForUser.mockClear();
      const fastAccess = await service.resolveActorAccess(makeActor({ role: ChurchRole.LEADER }), {
        includeTeamMember: false,
      });
      expect(fastAccess).toEqual({
        personId: null,
        teamMemberId: null,
        teamRole: null,
        isTeamMemberActive: false,
        canManageWorshipTeam: true,
        canViewWorshipTeam: true,
      });
      expect(peopleService.resolvePersonForUser).not.toHaveBeenCalled();

      const myStatus = await service.getMyTeamStatus(makeActor({ role: ChurchRole.LEADER }));
      expect(myStatus).toEqual({ membership: null, canManage: true });
    });

    it('grants manage/view to ChurchRole.MEMBER promoted to active WorshipTeamRole.LEADER in a single teamMember query', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(makePersonSummary());
      prisma.worshipTeamMember.findFirst.mockResolvedValue(
        makeFullMember({ role: PrismaWorshipTeamRole.LEADER }),
      );

      const status = await service.getMyTeamStatus(makeActor({ role: ChurchRole.MEMBER }));

      expect(status.canManage).toBe(true);
      expect(status.membership?.role).toBe(WorshipTeamRole.LEADER);
      expect('notes' in (status.membership as object)).toBe(false);
      expect(prisma.worshipTeamMember.findUnique).not.toHaveBeenCalled();
      expect(prisma.worshipTeamMember.findFirst).toHaveBeenCalledTimes(1);
    });

    it('denies non-active team members and returns membership null + canManage false for non-team users', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(makePersonSummary({ isActive: false }));
      prisma.worshipTeamMember.findUnique.mockResolvedValue(
        makeTeamMemberRow({ role: PrismaWorshipTeamRole.LEADER }),
      );

      const access = await service.resolveActorAccess(makeActor({ role: ChurchRole.MEMBER }));
      expect(access.canManageWorshipTeam).toBe(false);
      expect(access.canViewWorshipTeam).toBe(false);

      const status = await service.getMyTeamStatus(makeActor({ role: ChurchRole.MEMBER }));
      expect(status).toEqual({ membership: null, canManage: false });
    });

    it('updateMySkills lets active member update skills & canonical combinations without returning notes and blocks outsiders', async () => {
      peopleService.resolvePersonForUser.mockResolvedValueOnce(null);
      await expect(
        service.updateMySkills(makeActor({ role: ChurchRole.MEMBER }), {
          skills: [{ functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY }],
        }),
      ).rejects.toMatchObject({ status: HttpStatus.FORBIDDEN });

      peopleService.resolvePersonForUser.mockResolvedValueOnce(makePersonSummary());
      prisma.worshipTeamMember.findUnique.mockResolvedValueOnce(
        makeTeamMemberRow({ role: PrismaWorshipTeamRole.MEMBER }),
      );
      prisma.worshipTeamMember.findFirst.mockResolvedValueOnce(makeFullMember());
      prisma.worshipFunction.findMany.mockResolvedValueOnce([
        makeFunction({ id: FUNC_A_ID }),
        makeFunction({ id: FUNC_B_ID }),
      ]);
      prisma.txMock.worshipTeamMember.findFirst.mockResolvedValueOnce(makeFullMember());

      const updated = await service.updateMySkills(makeActor({ role: ChurchRole.MEMBER }), {
        skills: [
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
          { functionId: FUNC_B_ID, priority: WorshipSkillPriority.SECONDARY },
        ],
        allowedCombinations: [{ functionAId: FUNC_B_ID, functionBId: FUNC_A_ID }],
      });

      expect('notes' in updated).toBe(false);
      expect(prisma.txMock.worshipTeamMember.update).not.toHaveBeenCalled();
      expect(prisma.txMock.worshipMemberAllowedCombination.createMany).toHaveBeenCalledWith({
        data: [
          {
            churchId: CHURCH_ID,
            teamMemberId: TEAM_MEMBER_ID,
            functionAId: FUNC_A_ID,
            functionBId: FUNC_B_ID,
          },
        ],
      });
    });
  });

  describe('functions & seedDefaultFunctions', () => {
    it('forces isActive=true for non-managers when listing functions and rejects non-team users with 403', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);

      await expect(
        service.listFunctions(makeActor({ role: ChurchRole.MEMBER }), {}),
      ).rejects.toMatchObject({ status: HttpStatus.FORBIDDEN });

      peopleService.resolvePersonForUser.mockResolvedValue(makePersonSummary());
      prisma.worshipTeamMember.findUnique.mockResolvedValue(
        makeTeamMemberRow({ role: PrismaWorshipTeamRole.MEMBER }),
      );
      prisma.worshipFunction.findMany.mockResolvedValue([makeFunction()]);

      const res = await service.listFunctions(makeActor({ role: ChurchRole.MEMBER }), {
        isActive: false,
      });

      expect(prisma.worshipFunction.findMany).toHaveBeenCalledWith({
        where: { churchId: CHURCH_ID, isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      });
      expect(res.data).toHaveLength(1);
    });

    it('seeds default functions idempotently (creates missing presets first, 0 on second call)', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);
      prisma.worshipFunction.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(
          DEFAULT_WORSHIP_FUNCTIONS.map((preset, index) =>
            makeFunction({
              id: `550e8400-e29b-41d4-a716-44665544010${index}`,
              name: preset.name,
              slug: preset.slug,
              category: PrismaWorshipFunctionCategory[preset.category],
              displayOrder: preset.displayOrder,
            }),
          ),
        )
        .mockResolvedValueOnce(DEFAULT_WORSHIP_FUNCTIONS.map((preset) => ({ slug: preset.slug })))
        .mockResolvedValueOnce(
          DEFAULT_WORSHIP_FUNCTIONS.map((preset, index) =>
            makeFunction({
              id: `550e8400-e29b-41d4-a716-44665544010${index}`,
              name: preset.name,
              slug: preset.slug,
              category: PrismaWorshipFunctionCategory[preset.category],
              displayOrder: preset.displayOrder,
            }),
          ),
        );
      prisma.worshipFunction.createMany.mockResolvedValue({ count: 8 });

      const first = await service.seedDefaultFunctions(makeActor({ role: ChurchRole.ADMIN }));
      expect(first.createdCount).toBe(8);
      expect(first.data).toHaveLength(8);

      const second = await service.seedDefaultFunctions(makeActor({ role: ChurchRole.ADMIN }));
      expect(second.createdCount).toBe(0);
      expect(second.data).toHaveLength(8);
      expect(prisma.worshipFunction.createMany).toHaveBeenCalledTimes(1);
    });

    it('creates and updates functions, translating P2002 slug collisions into 409 CONFLICT', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);
      const admin = makeActor({ role: ChurchRole.ADMIN });

      const createdFn = makeFunction({ name: 'Cajón', slug: 'cajon' });
      prisma.worshipFunction.create.mockResolvedValueOnce(createdFn);
      const created = await service.createFunction(admin, {
        name: 'Cajón',
        category: WorshipFunctionCategory.INSTRUMENT,
        displayOrder: 90,
      });
      expect(created.slug).toBe('cajon');

      prisma.worshipFunction.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: '6.0.0',
        }),
      );
      await expect(
        service.createFunction(admin, {
          name: 'Cajon',
          category: WorshipFunctionCategory.INSTRUMENT,
        }),
      ).rejects.toMatchObject({ status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT });

      prisma.worshipFunction.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.updateFunction(admin, FUNC_A_ID, { isActive: false }),
      ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

      prisma.worshipFunction.findFirst.mockResolvedValueOnce(createdFn);
      prisma.worshipFunction.update.mockResolvedValueOnce({ ...createdFn, isActive: false });
      const updated = await service.updateFunction(admin, FUNC_A_ID, { isActive: false });
      expect(updated.isActive).toBe(false);
    });
  });

  describe('eligiblePeople & listMembers', () => {
    it('excludes already linked people from eligible-people and omits PII', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);
      peopleService.listActiveSummariesInChurch.mockResolvedValue([
        makePersonSummary({ id: PERSON_ID, fullName: 'Ana' }),
        makePersonSummary({ id: PERSON_2_ID, fullName: 'Bruno', displayName: null }),
      ]);
      prisma.worshipTeamMember.findMany.mockResolvedValue([{ personId: PERSON_ID }]);

      const result = await service.listEligiblePeople(makeActor({ role: ChurchRole.LEADER }), {});

      expect(result.data).toEqual([
        {
          id: PERSON_2_ID,
          fullName: 'Bruno',
          displayName: null,
          gender: PersonGender.MALE,
        },
      ]);
    });

    it('omits notes and inactive data for regular worship members while returning notes for managers', async () => {
      const fullMember = makeFullMember();
      prisma.worshipTeamMember.findMany.mockResolvedValue([fullMember]);

      peopleService.resolvePersonForUser.mockResolvedValue(makePersonSummary());
      prisma.worshipTeamMember.findUnique.mockResolvedValue(
        makeTeamMemberRow({ role: PrismaWorshipTeamRole.MINISTER }),
      );

      const memberView = await service.listMembers(makeActor({ role: ChurchRole.MEMBER }), {
        isActive: false,
      });
      expect(prisma.worshipTeamMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            churchId: CHURCH_ID,
            isActive: true,
            person: expect.objectContaining({ isActive: true }),
          }),
        }),
      );
      expect('notes' in (memberView.data[0] as object)).toBe(false);

      peopleService.resolvePersonForUser.mockResolvedValue(null);
      const managerView = await service.listMembers(makeActor({ role: ChurchRole.ADMIN }), {});
      expect((managerView.data[0] as { notes?: string | null }).notes).toBe(
        'Nota privada do líder',
      );
    });
  });

  describe('createMember & updateMember', () => {
    it('validates active person, active functions, canonicalizes pairs, and persists in transaction', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);
      const admin = makeActor({ role: ChurchRole.ADMIN });

      peopleService.findSummaryByIdInChurch.mockResolvedValueOnce(
        makePersonSummary({ isActive: false }),
      );
      await expect(
        service.createMember(admin, {
          personId: PERSON_ID,
          role: WorshipTeamRole.MEMBER,
          skills: [],
          allowedCombinations: [],
        }),
      ).rejects.toMatchObject({ status: HttpStatus.UNPROCESSABLE_ENTITY });

      peopleService.findSummaryByIdInChurch.mockResolvedValue(makePersonSummary());
      prisma.worshipTeamMember.findUnique.mockResolvedValueOnce(null);
      prisma.worshipFunction.findMany.mockResolvedValueOnce([
        makeFunction({ id: FUNC_A_ID }),
        makeFunction({ id: FUNC_B_ID }),
      ]);
      prisma.txMock.worshipTeamMember.create.mockResolvedValue(makeTeamMemberRow());
      prisma.txMock.worshipTeamMember.findFirst.mockResolvedValue(makeFullMember());

      const created = await service.createMember(admin, {
        personId: PERSON_ID,
        role: WorshipTeamRole.MINISTER,
        notes: 'Nota privada',
        skills: [
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
          { functionId: FUNC_B_ID, priority: WorshipSkillPriority.SECONDARY },
        ],
        allowedCombinations: [
          { functionAId: FUNC_B_ID, functionBId: FUNC_A_ID },
          { functionAId: FUNC_A_ID, functionBId: FUNC_B_ID },
        ],
      });

      expect(prisma.txMock.worshipMemberAllowedCombination.createMany).toHaveBeenCalledWith({
        data: [
          {
            churchId: CHURCH_ID,
            teamMemberId: TEAM_MEMBER_ID,
            functionAId: FUNC_A_ID,
            functionBId: FUNC_B_ID,
          },
        ],
      });
      expect(created.id).toBe(TEAM_MEMBER_ID);
    });

    it('rejects combinations outside member skills and cleans up orphan combinations on skill removal', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);
      const admin = makeActor({ role: ChurchRole.ADMIN });

      prisma.worshipTeamMember.findFirst.mockResolvedValue(makeFullMember());
      await expect(
        service.updateMember(admin, TEAM_MEMBER_ID, {
          allowedCombinations: [{ functionAId: FUNC_A_ID, functionBId: FUNC_C_ID }],
        }),
      ).rejects.toMatchObject({ status: HttpStatus.UNPROCESSABLE_ENTITY });

      prisma.worshipFunction.findMany.mockResolvedValueOnce([makeFunction({ id: FUNC_A_ID })]);
      prisma.txMock.worshipTeamMember.findFirst.mockResolvedValueOnce(
        makeFullMember({
          skills: [makeFullMember().skills[0]],
          allowedCombinations: [],
        }),
      );

      await service.updateMember(admin, TEAM_MEMBER_ID, {
        skills: [{ functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY }],
      });

      expect(prisma.txMock.worshipMemberAllowedCombination.deleteMany).toHaveBeenCalledWith({
        where: {
          teamMemberId: TEAM_MEMBER_ID,
          churchId: CHURCH_ID,
          OR: [{ functionAId: { notIn: [FUNC_A_ID] } }, { functionBId: { notIn: [FUNC_A_ID] } }],
        },
      });
    });

    it('preserves already-assigned deactivated functions on PATCH while rejecting newly added inactive functions', async () => {
      peopleService.resolvePersonForUser.mockResolvedValue(null);
      const admin = makeActor({ role: ChurchRole.ADMIN });

      prisma.worshipTeamMember.findFirst.mockResolvedValue(makeFullMember());

      prisma.worshipFunction.findMany.mockResolvedValueOnce([
        makeFunction({ id: FUNC_A_ID, isActive: false }),
      ]);
      prisma.txMock.worshipTeamMember.findFirst.mockResolvedValueOnce(makeFullMember());

      await expect(
        service.updateMember(admin, TEAM_MEMBER_ID, {
          skills: [{ functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY }],
        }),
      ).resolves.toBeDefined();

      prisma.worshipFunction.findMany.mockResolvedValueOnce([
        makeFunction({ id: FUNC_A_ID, isActive: true }),
        makeFunction({ id: FUNC_C_ID, name: 'Harpa', isActive: false }),
      ]);
      await expect(
        service.updateMember(admin, TEAM_MEMBER_ID, {
          skills: [
            { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
            { functionId: FUNC_C_ID, priority: WorshipSkillPriority.SECONDARY },
          ],
        }),
      ).rejects.toMatchObject({ status: HttpStatus.UNPROCESSABLE_ENTITY });
    });
  });

  describe('downstream scheduling facade', () => {
    it('listActiveFunctionsInChurch and listActiveRosterForScheduling return active church-scoped data', async () => {
      const activeFn = makeFunction({ id: FUNC_A_ID, isActive: true });
      const inactiveFn = makeFunction({ id: FUNC_B_ID, isActive: false });
      prisma.worshipFunction.findMany.mockResolvedValue([activeFn]);
      prisma.worshipTeamMember.findMany.mockResolvedValue([
        makeFullMember({
          skills: [
            { ...makeFullMember().skills[0], function: activeFn },
            { ...makeFullMember().skills[1], function: inactiveFn },
          ],
          allowedCombinations: [
            {
              ...makeFullMember().allowedCombinations[0],
              functionA: activeFn,
              functionB: inactiveFn,
            },
          ],
        }),
      ]);

      const functions = await service.listActiveFunctionsInChurch(CHURCH_ID);
      expect(functions).toHaveLength(1);

      const roster = await service.listActiveRosterForScheduling(CHURCH_ID);
      expect(roster).toHaveLength(1);
      expect(roster[0]).toMatchObject({
        teamMemberId: TEAM_MEMBER_ID,
        personId: PERSON_ID,
        gender: PersonGender.MALE,
        role: WorshipTeamRole.MEMBER,
      });
      expect(roster[0]?.skills).toHaveLength(1);
      expect(roster[0]?.allowedCombinations).toHaveLength(0);
    });

    it('listActiveMinistryMembershipsInChurch returns active memberships and short-circuits empty personIds', async () => {
      expect(await service.listActiveMinistryMembershipsInChurch(CHURCH_ID, [])).toEqual([]);
      expect(prisma.worshipTeamMember.findMany).not.toHaveBeenCalled();

      prisma.worshipTeamMember.findMany.mockResolvedValue([
        {
          personId: PERSON_ID,
          role: PrismaWorshipTeamRole.MINISTER,
          skills: [{ function: { name: 'Voz' } }, { function: { name: 'Violão' } }],
        },
      ]);

      const result = await service.listActiveMinistryMembershipsInChurch(CHURCH_ID, [PERSON_ID]);
      expect(result).toEqual([
        {
          personId: PERSON_ID,
          role: WorshipTeamRole.MINISTER,
          skills: ['Voz', 'Violão'],
        },
      ]);
      expect(prisma.worshipTeamMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            churchId: CHURCH_ID,
            isActive: true,
            person: { isActive: true },
            personId: { in: [PERSON_ID] },
          },
        }),
      );
    });
  });
});
