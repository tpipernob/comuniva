import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  PersonGender,
  ScheduleSlotSource,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSkillPriority,
  WorshipSlotGender,
  WorshipTeamRole,
  type WorshipFunctionDto,
  type WorshipRosterMember,
} from '@comuniva/shared';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import type { PrismaService } from '../../common/database/prisma.service';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { WorshipActorAccess, WorshipTeamService } from '../worship-team/worship-team.service';
import { WorshipSchedulingService } from './worship-scheduling.service';

const CHURCH_ID = '00000000-0000-4000-8000-000000000010';
const USER_LEADER = '00000000-0000-4000-8000-000000000021';
const USER_MEMBER = '00000000-0000-4000-8000-000000000022';
const SCHEDULE_ID = '00000000-0000-4000-8000-000000000100';
const SERVICE_ID = '00000000-0000-4000-8000-000000000200';
const FN_MINISTER = '00000000-0000-4000-8000-000000000301';
const FN_VOCAL = '00000000-0000-4000-8000-000000000302';
const FN_GUITAR = '00000000-0000-4000-8000-000000000303';
const MEMBER_1 = '00000000-0000-4000-8000-000000000401';
const MEMBER_2 = '00000000-0000-4000-8000-000000000402';
const CONSTRAINT_1 = '00000000-0000-4000-8000-000000000501';
const ASSIGNMENT_1 = '00000000-0000-4000-8000-000000000601';

const LEADER_ACTOR: AuthenticatedContext = {
  userId: USER_LEADER,
  authUserId: 'auth-leader',
  email: 'lider@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const MEMBER_ACTOR: AuthenticatedContext = {
  userId: USER_MEMBER,
  authUserId: 'auth-member',
  email: 'membro@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const OUTSIDER_ACTOR: AuthenticatedContext = {
  userId: '00000000-0000-4000-8000-000000000099',
  authUserId: 'auth-outsider',
  email: 'fora@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const LEADER_ACCESS: WorshipActorAccess = {
  personId: 'p-1',
  teamMemberId: MEMBER_1,
  teamRole: WorshipTeamRole.LEADER,
  isTeamMemberActive: true,
  canManageWorshipTeam: true,
  canViewWorshipTeam: true,
};

const MEMBER_ACCESS: WorshipActorAccess = {
  personId: 'p-2',
  teamMemberId: MEMBER_2,
  teamRole: WorshipTeamRole.MEMBER,
  isTeamMemberActive: true,
  canManageWorshipTeam: false,
  canViewWorshipTeam: true,
};

const OUTSIDER_ACCESS: WorshipActorAccess = {
  personId: null,
  teamMemberId: null,
  teamRole: null,
  isTeamMemberActive: false,
  canManageWorshipTeam: false,
  canViewWorshipTeam: false,
};

const FUNCTIONS: WorshipFunctionDto[] = [
  {
    id: FN_MINISTER,
    churchId: CHURCH_ID,
    name: 'Ministro de Louvor',
    slug: 'ministro-de-louvor',
    category: WorshipFunctionCategory.MINISTER,
    displayOrder: 10,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: FN_VOCAL,
    churchId: CHURCH_ID,
    name: 'Vocal',
    slug: 'vocal',
    category: WorshipFunctionCategory.VOCAL,
    displayOrder: 20,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: FN_GUITAR,
    churchId: CHURCH_ID,
    name: 'Violão',
    slug: 'violao',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 30,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const ROSTER: WorshipRosterMember[] = [
  {
    teamMemberId: MEMBER_1,
    personId: 'p-1',
    fullName: 'Ana Líder',
    displayName: 'Ana',
    gender: PersonGender.FEMALE,
    role: WorshipTeamRole.LEADER,
    skills: [
      {
        functionId: FN_MINISTER,
        functionName: 'Ministro de Louvor',
        category: WorshipFunctionCategory.MINISTER,
        priority: WorshipSkillPriority.PRIMARY,
      },
    ],
    allowedCombinations: [],
  },
  {
    teamMemberId: MEMBER_2,
    personId: 'p-2',
    fullName: 'Pedro Violão',
    displayName: null,
    gender: PersonGender.MALE,
    role: WorshipTeamRole.MEMBER,
    skills: [
      {
        functionId: FN_GUITAR,
        functionName: 'Violão',
        category: WorshipFunctionCategory.INSTRUMENT,
        priority: WorshipSkillPriority.PRIMARY,
      },
    ],
    allowedCombinations: [],
  },
];

function createFullScheduleRecord(
  status: WorshipScheduleStatus = WorshipScheduleStatus.COLLECTING,
) {
  const now = new Date('2026-04-20T12:00:00.000Z');
  return {
    id: SCHEDULE_ID,
    churchId: CHURCH_ID,
    year: 2026,
    month: 5,
    status,
    constraintDeadlineAt: new Date('2026-04-25T23:59:00.000Z'),
    notes: 'Observação mensal',
    publishedAt: status === WorshipScheduleStatus.PUBLISHED ? now : null,
    createdAt: now,
    updatedAt: now,
    services: [
      {
        id: SERVICE_ID,
        churchId: CHURCH_ID,
        scheduleId: SCHEDULE_ID,
        title: 'Culto Domingo Noite',
        serviceDate: new Date(Date.UTC(2026, 4, 3)),
        startTime: '19:00',
        notes: 'Santa Ceia',
        createdAt: now,
        updatedAt: now,
        slots: [
          {
            id: 'slot-1',
            churchId: CHURCH_ID,
            serviceId: SERVICE_ID,
            functionId: FN_MINISTER,
            vocalGender: WorshipSlotGender.ANY,
            requiredCount: 1,
            createdAt: now,
            updatedAt: now,
            function: {
              id: FN_MINISTER,
              churchId: CHURCH_ID,
              name: 'Ministro de Louvor',
              slug: 'ministro-de-louvor',
              category: WorshipFunctionCategory.MINISTER,
              displayOrder: 10,
              isActive: true,
              createdAt: now,
              updatedAt: now,
            },
          },
        ],
        assignments: [
          {
            id: ASSIGNMENT_1,
            churchId: CHURCH_ID,
            serviceId: SERVICE_ID,
            functionId: FN_MINISTER,
            teamMemberId: MEMBER_1,
            createdAt: now,
            updatedAt: now,
            function: {
              id: FN_MINISTER,
              churchId: CHURCH_ID,
              name: 'Ministro de Louvor',
              slug: 'ministro-de-louvor',
              category: WorshipFunctionCategory.MINISTER,
              displayOrder: 10,
              isActive: true,
              createdAt: now,
              updatedAt: now,
            },
            teamMember: {
              id: MEMBER_1,
              personId: 'p-1',
              person: {
                id: 'p-1',
                fullName: 'Ana Líder',
                displayName: 'Ana',
                gender: PersonGender.FEMALE,
              },
            },
          },
        ],
      },
    ],
    constraints: [
      {
        id: CONSTRAINT_1,
        churchId: CHURCH_ID,
        scheduleId: SCHEDULE_ID,
        teamMemberId: MEMBER_1,
        type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
        severity: WorshipConstraintSeverity.SOFT,
        serviceId: null,
        maxServices: 2,
        targetTeamMemberId: null,
        pairMode: null,
        reason: 'Preferência',
        createdByUserId: USER_LEADER,
        createdAt: now,
        updatedAt: now,
        teamMember: { id: MEMBER_1, person: { fullName: 'Ana Líder', displayName: 'Ana' } },
        targetTeamMember: null,
        service: null,
      },
      {
        id: '00000000-0000-4000-8000-000000000502',
        churchId: CHURCH_ID,
        scheduleId: SCHEDULE_ID,
        teamMemberId: MEMBER_2,
        type: WorshipConstraintType.UNAVAILABLE_SERVICE,
        severity: WorshipConstraintSeverity.HARD,
        serviceId: SERVICE_ID,
        maxServices: null,
        targetTeamMemberId: null,
        pairMode: null,
        reason: 'Viagem',
        createdByUserId: USER_MEMBER,
        createdAt: now,
        updatedAt: now,
        teamMember: { id: MEMBER_2, person: { fullName: 'Pedro Violão', displayName: null } },
        targetTeamMember: null,
        service: {
          id: SERVICE_ID,
          title: 'Culto Domingo Noite',
          serviceDate: new Date(Date.UTC(2026, 4, 3)),
          startTime: '19:00',
        },
      },
    ],
  };
}

function createMockPrisma() {
  return {
    worshipDefaultSlot: {
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    worshipFunction: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    worshipTeamMember: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    worshipSchedule: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    worshipScheduleService: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    worshipServiceSlot: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    worshipScheduleConstraint: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    worshipServiceAssignment: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      update: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      delete: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    $transaction: jest.fn(),
  };
}

describe('WorshipSchedulingService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let worshipTeamService: jest.Mocked<
    Pick<
      WorshipTeamService,
      'resolveActorAccess' | 'listActiveFunctionsInChurch' | 'listActiveRosterForScheduling'
    >
  >;
  let service: WorshipSchedulingService;

  beforeEach(() => {
    prisma = createMockPrisma();
    prisma.$transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(prisma),
    );

    worshipTeamService = {
      resolveActorAccess: jest.fn(async (actor: AuthenticatedContext) => {
        if (actor.userId === USER_LEADER) return LEADER_ACCESS;
        if (actor.userId === USER_MEMBER) return MEMBER_ACCESS;
        return OUTSIDER_ACCESS;
      }),
      listActiveFunctionsInChurch: jest.fn().mockResolvedValue(FUNCTIONS),
      listActiveRosterForScheduling: jest.fn().mockResolvedValue(ROSTER),
    };

    service = new WorshipSchedulingService(
      prisma as unknown as PrismaService,
      worshipTeamService as unknown as WorshipTeamService,
    );
  });

  it('denies outsiders (403 FORBIDDEN) across viewing and management endpoints', async () => {
    await expect(service.listSchedules(OUTSIDER_ACTOR, {})).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
    await expect(service.getDefaultSlots(OUTSIDER_ACTOR)).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
    await expect(service.getDefaultSlots(MEMBER_ACTOR)).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
  });

  it('rejects vocalGender MALE/FEMALE for non-VOCAL functions when replacing default slots', async () => {
    prisma.worshipFunction.findMany.mockResolvedValue([
      {
        id: FN_GUITAR,
        churchId: CHURCH_ID,
        name: 'Violão',
        category: WorshipFunctionCategory.INSTRUMENT,
        isActive: true,
      },
    ]);

    await expect(
      service.replaceDefaultSlots(LEADER_ACTOR, {
        slots: [
          {
            functionId: FN_GUITAR,
            vocalGender: WorshipSlotGender.MALE,
            requiredCount: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
    });
  });

  it('replaces church default slots inside a transaction and maps DTOs', async () => {
    prisma.worshipFunction.findMany.mockResolvedValue([
      {
        id: FN_VOCAL,
        churchId: CHURCH_ID,
        name: 'Vocal',
        category: WorshipFunctionCategory.VOCAL,
        displayOrder: 20,
        isActive: true,
      },
    ]);
    prisma.worshipDefaultSlot.findMany.mockResolvedValue([
      {
        id: 'ds-1',
        churchId: CHURCH_ID,
        functionId: FN_VOCAL,
        vocalGender: WorshipSlotGender.FEMALE,
        requiredCount: 2,
        function: {
          id: FN_VOCAL,
          name: 'Vocal',
          category: WorshipFunctionCategory.VOCAL,
          displayOrder: 20,
        },
      },
    ]);

    const res = await service.replaceDefaultSlots(LEADER_ACTOR, {
      slots: [
        {
          functionId: FN_VOCAL,
          vocalGender: WorshipSlotGender.FEMALE,
          requiredCount: 2,
        },
      ],
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.worshipDefaultSlot.createMany).toHaveBeenCalledTimes(1);
    expect(res.data[0]?.vocalGender).toBe(WorshipSlotGender.FEMALE);
    expect(res.data[0]?.requiredCount).toBe(2);
  });

  it('prevents duplicate schedule month (409) and creates schedule with recurrences and default slots', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValueOnce({ id: SCHEDULE_ID });
    await expect(
      service.createSchedule(LEADER_ACTOR, {
        year: 2026,
        month: 5,
        slotSource: ScheduleSlotSource.DEFAULT,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });

    prisma.worshipSchedule.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(createFullScheduleRecord());
    prisma.worshipDefaultSlot.findMany.mockResolvedValue([
      {
        functionId: FN_MINISTER,
        vocalGender: WorshipSlotGender.ANY,
        requiredCount: 1,
      },
    ]);
    prisma.worshipSchedule.create.mockResolvedValue({ id: SCHEDULE_ID });
    prisma.worshipScheduleService.create.mockResolvedValue({ id: SERVICE_ID });

    const created = await service.createSchedule(LEADER_ACTOR, {
      year: 2026,
      month: 5,
      slotSource: ScheduleSlotSource.DEFAULT,
      recurrences: [{ weekday: 0, startTime: '19:00', title: 'Culto Domingo Noite' }],
    });

    expect(prisma.worshipScheduleService.create).toHaveBeenCalledTimes(5);
    expect(prisma.worshipServiceSlot.createMany).toHaveBeenCalledTimes(5);
    expect(created.schedule.id).toBe(SCHEDULE_ID);
  });

  it('hides draft assignments, diagnostics, and other members constraints in COLLECTING for non-managers, and reveals assignments on PUBLISHED', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValue(
      createFullScheduleRecord(WorshipScheduleStatus.COLLECTING),
    );
    const memberCollecting = await service.getScheduleDetail(MEMBER_ACTOR, SCHEDULE_ID);
    expect(memberCollecting.services[0]?.assignments).toEqual([]);
    expect(memberCollecting.diagnostics).toBeNull();
    expect(memberCollecting.schedule.assignedCount).toBe(0);
    expect(memberCollecting.constraints).toHaveLength(1);
    expect(memberCollecting.constraints[0]?.teamMemberId).toBe(MEMBER_2);

    prisma.worshipSchedule.findFirst.mockResolvedValue(
      createFullScheduleRecord(WorshipScheduleStatus.PUBLISHED),
    );
    const memberPublished = await service.getScheduleDetail(MEMBER_ACTOR, SCHEDULE_ID);
    expect(memberPublished.services[0]?.assignments).toHaveLength(1);
    expect(memberPublished.diagnostics).not.toBeNull();
    expect(memberPublished.schedule.assignedCount).toBe(1);
  });

  it('blocks deleting PUBLISHED schedule (409) and allows deleting COLLECTING schedule', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValueOnce({
      id: SCHEDULE_ID,
      status: WorshipScheduleStatus.PUBLISHED,
    });
    await expect(service.deleteSchedule(LEADER_ACTOR, SCHEDULE_ID)).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
    });

    prisma.worshipSchedule.findFirst.mockResolvedValueOnce({
      id: SCHEDULE_ID,
      status: WorshipScheduleStatus.COLLECTING,
    });
    const res = await service.deleteSchedule(LEADER_ACTOR, SCHEDULE_ID);
    expect(res).toEqual({ deletedScheduleId: SCHEDULE_ID });
  });

  it('rejects service dates outside schedule year/month (422) and supports batch/update/delete/applyDefaultSlots', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValue({
      id: SCHEDULE_ID,
      churchId: CHURCH_ID,
      year: 2026,
      month: 5,
    });

    await expect(
      service.createService(LEADER_ACTOR, SCHEDULE_ID, {
        title: 'Fora do mês',
        serviceDate: '2026-06-01',
        startTime: '19:00',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });

    prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
    prisma.worshipScheduleService.findFirst.mockResolvedValue({
      id: SERVICE_ID,
      scheduleId: SCHEDULE_ID,
      churchId: CHURCH_ID,
    });

    const updated = await service.updateService(LEADER_ACTOR, SCHEDULE_ID, SERVICE_ID, {
      notes: 'Ceia e Batismo',
    });
    expect(updated.service.id).toBe(SERVICE_ID);

    const applied = await service.applyDefaultSlots(LEADER_ACTOR, SCHEDULE_ID, {
      serviceIds: [SERVICE_ID],
    });
    expect(applied.schedule.id).toBe(SCHEDULE_ID);
    expect(prisma.worshipServiceSlot.deleteMany).toHaveBeenCalledWith({
      where: { serviceId: { in: [SERVICE_ID] } },
    });
  });

  it('enforces self-only constraints for members (403 for others) and allows leader-on-behalf-of-member creation with P2002 -> 409', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValue({ id: SCHEDULE_ID });

    await expect(
      service.listConstraints(MEMBER_ACTOR, SCHEDULE_ID, { teamMemberId: MEMBER_1 }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    await expect(
      service.createConstraint(MEMBER_ACTOR, SCHEDULE_ID, {
        teamMemberId: MEMBER_1,
        type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
        severity: WorshipConstraintSeverity.HARD,
        maxServices: 1,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

    prisma.worshipTeamMember.findFirst.mockResolvedValue({
      id: MEMBER_2,
      isActive: true,
      person: { isActive: true },
    });
    prisma.worshipScheduleConstraint.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique', {
        code: 'P2002',
        clientVersion: '6.6.0',
      }),
    );

    await expect(
      service.createConstraint(LEADER_ACTOR, SCHEDULE_ID, {
        teamMemberId: MEMBER_2,
        type: WorshipConstraintType.PAIR_WITH_MEMBER,
        severity: WorshipConstraintSeverity.HARD,
        targetTeamMemberId: MEMBER_1,
        pairMode: WorshipPairMode.DEPENDENCY,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });

    prisma.worshipScheduleConstraint.findFirst.mockResolvedValue({
      id: CONSTRAINT_1,
      churchId: CHURCH_ID,
      scheduleId: SCHEDULE_ID,
      teamMemberId: MEMBER_1,
      type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
      maxServices: 2,
    });
    await expect(
      service.deleteConstraint(MEMBER_ACTOR, SCHEDULE_ID, CONSTRAINT_1),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('generates solver options without mutating DB, replaces assignments, and permits free manual edits', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());

    const generated = await service.generateOptions(LEADER_ACTOR, SCHEDULE_ID);
    expect(generated.options.length).toBeGreaterThanOrEqual(1);
    expect(prisma.worshipServiceAssignment.createMany).not.toHaveBeenCalled();

    prisma.worshipFunction.findMany.mockResolvedValue([{ id: FN_MINISTER }]);
    prisma.worshipTeamMember.findMany.mockResolvedValue([{ id: MEMBER_1 }]);

    const replaced = await service.replaceAssignments(LEADER_ACTOR, SCHEDULE_ID, {
      assignments: [{ serviceId: SERVICE_ID, functionId: FN_MINISTER, teamMemberId: MEMBER_1 }],
    });
    expect(replaced.services[0]?.assignments).toHaveLength(1);

    prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
    prisma.worshipFunction.findFirst.mockResolvedValue({ id: FN_GUITAR });
    prisma.worshipTeamMember.findFirst.mockResolvedValue({ id: MEMBER_2 });
    prisma.worshipServiceAssignment.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Dup', {
        code: 'P2002',
        clientVersion: '6.6.0',
      }),
    );

    await expect(
      service.addServiceAssignment(LEADER_ACTOR, SCHEDULE_ID, SERVICE_ID, {
        functionId: FN_GUITAR,
        teamMemberId: MEMBER_2,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });

    prisma.worshipServiceAssignment.findFirst.mockResolvedValue({ id: ASSIGNMENT_1 });
    const removed = await service.removeServiceAssignment(
      LEADER_ACTOR,
      SCHEDULE_ID,
      SERVICE_ID,
      ASSIGNMENT_1,
    );
    expect(removed.service.id).toBe(SERVICE_ID);
  });

  it('exposes worship-repertoire facade methods scoped by churchId', async () => {
    const now = new Date(Date.UTC(2026, 4, 3));
    prisma.worshipScheduleService.findFirst.mockResolvedValue({
      id: SERVICE_ID,
      scheduleId: SCHEDULE_ID,
      churchId: CHURCH_ID,
      title: 'Culto Domingo Noite',
      serviceDate: now,
      startTime: '19:00',
      notes: 'Santa Ceia',
      schedule: {
        year: 2026,
        month: 5,
        status: WorshipScheduleStatus.PUBLISHED,
      },
      assignments: [
        {
          teamMember: {
            id: MEMBER_1,
            personId: 'p-1',
            person: { fullName: 'Ana Líder', displayName: 'Ana' },
          },
        },
      ],
    });
    prisma.worshipServiceAssignment.count.mockResolvedValue(1);

    const ctx = await service.findServiceForRepertoire(CHURCH_ID, SERVICE_ID);
    expect(ctx).toEqual({
      serviceId: SERVICE_ID,
      scheduleId: SCHEDULE_ID,
      churchId: CHURCH_ID,
      year: 2026,
      month: 5,
      scheduleStatus: WorshipScheduleStatus.PUBLISHED,
      title: 'Culto Domingo Noite',
      serviceDate: '2026-05-03',
      startTime: '19:00',
      notes: 'Santa Ceia',
      ministers: [{ teamMemberId: MEMBER_1, personId: 'p-1', memberName: 'Ana' }],
    });

    expect(await service.isMemberAssignedAsMinister(CHURCH_ID, SERVICE_ID, MEMBER_1)).toBe(true);
  });

  it('throws 404 NOT_FOUND cleanly when schedule belongs to another church', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValue(null);
    await expect(service.getScheduleDetail(LEADER_ACTOR, SCHEDULE_ID)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('lists schedules with member privacy masking and updates/publishes/unpublishes schedules', async () => {
    const now = new Date('2026-04-20T12:00:00.000Z');
    prisma.worshipSchedule.findMany.mockResolvedValue([
      {
        id: SCHEDULE_ID,
        churchId: CHURCH_ID,
        year: 2026,
        month: 5,
        status: WorshipScheduleStatus.COLLECTING,
        constraintDeadlineAt: null,
        notes: null,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
        services: [
          {
            slots: [{ requiredCount: 3 }],
            _count: { assignments: 1 },
          },
        ],
        constraints: [
          { id: CONSTRAINT_1, teamMemberId: MEMBER_1 },
          { id: 'c-2', teamMemberId: MEMBER_2 },
        ],
      },
    ]);

    const memberList = await service.listSchedules(MEMBER_ACTOR, { year: 2026 });
    expect(memberList.data[0]?.assignedCount).toBe(0);
    expect(memberList.data[0]?.constraintCount).toBe(1);

    const leaderList = await service.listSchedules(LEADER_ACTOR, {});
    expect(leaderList.data[0]?.assignedCount).toBe(1);
    expect(leaderList.data[0]?.constraintCount).toBe(2);

    prisma.worshipSchedule.findFirst
      .mockResolvedValueOnce({
        id: SCHEDULE_ID,
        churchId: CHURCH_ID,
        status: WorshipScheduleStatus.COLLECTING,
        publishedAt: null,
      })
      .mockResolvedValueOnce(createFullScheduleRecord(WorshipScheduleStatus.PUBLISHED));

    const published = await service.updateSchedule(LEADER_ACTOR, SCHEDULE_ID, {
      status: WorshipScheduleStatus.PUBLISHED,
      notes: 'Publicado',
    });
    expect(published.schedule.status).toBe(WorshipScheduleStatus.PUBLISHED);

    prisma.worshipSchedule.findFirst
      .mockResolvedValueOnce({
        id: SCHEDULE_ID,
        churchId: CHURCH_ID,
        status: WorshipScheduleStatus.PUBLISHED,
        publishedAt: now,
      })
      .mockResolvedValueOnce(createFullScheduleRecord(WorshipScheduleStatus.COLLECTING));

    const unpublished = await service.updateSchedule(LEADER_ACTOR, SCHEDULE_ID, {
      status: WorshipScheduleStatus.COLLECTING,
      constraintDeadlineAt: '2026-04-28T23:59:00.000Z',
    });
    expect(unpublished.schedule.status).toBe(WorshipScheduleStatus.COLLECTING);
  });

  it('supports batchCreateServices, deleteService, updateConstraint, and listServicesForRepertoire', async () => {
    prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
    prisma.worshipScheduleService.create.mockResolvedValue({ id: 's-new' });
    prisma.worshipDefaultSlot.findMany.mockResolvedValue([]);

    const batched = await service.batchCreateServices(LEADER_ACTOR, SCHEDULE_ID, {
      recurrences: [{ weekday: 3, startTime: '20:00', title: 'Culto Quarta' }],
    });
    expect(prisma.worshipScheduleService.create).toHaveBeenCalledTimes(4);
    expect(batched.schedule.id).toBe(SCHEDULE_ID);

    prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
    const deletedSvc = await service.deleteService(LEADER_ACTOR, SCHEDULE_ID, SERVICE_ID);
    expect(deletedSvc.deletedServiceId).toBe(SERVICE_ID);

    prisma.worshipScheduleConstraint.findFirst.mockResolvedValue({
      id: CONSTRAINT_1,
      churchId: CHURCH_ID,
      scheduleId: SCHEDULE_ID,
      teamMemberId: MEMBER_2,
      type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
      severity: WorshipConstraintSeverity.SOFT,
      serviceId: null,
      maxServices: 2,
      targetTeamMemberId: null,
      pairMode: null,
      reason: null,
    });
    prisma.worshipScheduleConstraint.update.mockResolvedValue(
      createFullScheduleRecord().constraints[1],
    );
    const updatedConstraint = await service.updateConstraint(
      MEMBER_ACTOR,
      SCHEDULE_ID,
      CONSTRAINT_1,
      { severity: WorshipConstraintSeverity.HARD, maxServices: 1, reason: 'Trabalho' },
    );
    expect(updatedConstraint.id).toBe('00000000-0000-4000-8000-000000000502');

    prisma.worshipScheduleService.findMany.mockResolvedValue([
      {
        id: SERVICE_ID,
        scheduleId: SCHEDULE_ID,
        churchId: CHURCH_ID,
        title: 'Culto Domingo Noite',
        serviceDate: new Date(Date.UTC(2026, 4, 3)),
        startTime: '19:00',
        notes: null,
        schedule: { year: 2026, month: 5, status: WorshipScheduleStatus.PUBLISHED },
        assignments: [],
      },
    ]);
    const listCtx = await service.listServicesForRepertoire(CHURCH_ID, { year: 2026, month: 5 });
    expect(listCtx).toHaveLength(1);
    expect(listCtx[0]?.serviceDate).toBe('2026-05-03');
  });

  describe('batchCreateUnavailableConstraints', () => {
    const SERVICE_2 = '00000000-0000-4000-8000-000000000201';

    it('creates multiple UNAVAILABLE_SERVICE constraints atomically in chronological order for member and leader', async () => {
      const now = new Date('2026-04-20T12:00:00.000Z');
      worshipTeamService.resolveActorAccess.mockResolvedValueOnce(MEMBER_ACCESS);
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipTeamMember.findFirst.mockResolvedValue({
        id: MEMBER_2,
        isActive: true,
        person: { isActive: true },
      });
      prisma.worshipScheduleService.findMany.mockResolvedValue([
        {
          id: SERVICE_ID,
          title: 'Culto 1',
          serviceDate: new Date(Date.UTC(2026, 4, 3)),
          startTime: '19:00',
        },
        {
          id: SERVICE_2,
          title: 'Culto 2',
          serviceDate: new Date(Date.UTC(2026, 4, 10)),
          startTime: '19:00',
        },
      ]);
      prisma.worshipScheduleConstraint.findMany.mockResolvedValue([]);
      prisma.worshipScheduleConstraint.create
        .mockResolvedValueOnce({
          ...createFullScheduleRecord().constraints[1]!,
          id: 'c-batch-1',
          serviceId: SERVICE_ID,
          createdAt: now,
          updatedAt: now,
        })
        .mockResolvedValueOnce({
          ...createFullScheduleRecord().constraints[1]!,
          id: 'c-batch-2',
          serviceId: SERVICE_2,
          service: {
            id: SERVICE_2,
            title: 'Culto 2',
            serviceDate: new Date(Date.UTC(2026, 4, 10)),
            startTime: '19:00',
          },
          createdAt: now,
          updatedAt: now,
        });

      const res = await service.batchCreateUnavailableConstraints(MEMBER_ACTOR, SCHEDULE_ID, {
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [SERVICE_2, SERVICE_ID],
        reason: 'Viagem',
      });

      expect(res.data).toHaveLength(2);
      expect(res.data[0]?.serviceId).toBe(SERVICE_ID);
      expect(res.data[1]?.serviceId).toBe(SERVICE_2);
      expect(prisma.worshipScheduleConstraint.create).toHaveBeenCalledTimes(2);

      // Leader creating on behalf of MEMBER_2
      worshipTeamService.resolveActorAccess.mockResolvedValueOnce(LEADER_ACCESS);
      prisma.worshipScheduleConstraint.create.mockResolvedValueOnce({
        ...createFullScheduleRecord().constraints[1]!,
        id: 'c-batch-3',
        serviceId: SERVICE_ID,
        createdByUserId: USER_LEADER,
      });
      prisma.worshipScheduleService.findMany.mockResolvedValueOnce([
        {
          id: SERVICE_ID,
          title: 'Culto 1',
          serviceDate: new Date(Date.UTC(2026, 4, 3)),
          startTime: '19:00',
        },
      ]);
      const leaderRes = await service.batchCreateUnavailableConstraints(LEADER_ACTOR, SCHEDULE_ID, {
        teamMemberId: MEMBER_2,
        severity: WorshipConstraintSeverity.SOFT,
        serviceIds: [SERVICE_ID],
      });
      expect(leaderRes.data).toHaveLength(1);
    });

    it('rejects common member creating batch constraints for another member with 403', async () => {
      worshipTeamService.resolveActorAccess.mockResolvedValueOnce(MEMBER_ACCESS);
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());

      await expect(
        service.batchCreateUnavailableConstraints(MEMBER_ACTOR, SCHEDULE_ID, {
          teamMemberId: MEMBER_1,
          severity: WorshipConstraintSeverity.HARD,
          serviceIds: [SERVICE_ID],
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.FORBIDDEN,
        code: ErrorCode.FORBIDDEN,
      });
    });

    it('rejects with 404 when any service is not found in the schedule', async () => {
      worshipTeamService.resolveActorAccess.mockResolvedValueOnce(MEMBER_ACCESS);
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipTeamMember.findFirst.mockResolvedValue({
        id: MEMBER_2,
        isActive: true,
        person: { isActive: true },
      });
      prisma.worshipScheduleService.findMany.mockResolvedValue([
        {
          id: SERVICE_ID,
          title: 'Culto 1',
          serviceDate: new Date(Date.UTC(2026, 4, 3)),
          startTime: '19:00',
        },
      ]);

      await expect(
        service.batchCreateUnavailableConstraints(MEMBER_ACTOR, SCHEDULE_ID, {
          severity: WorshipConstraintSeverity.HARD,
          serviceIds: [SERVICE_ID, SERVICE_2],
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.NOT_FOUND,
      });
      expect(prisma.worshipScheduleConstraint.create).not.toHaveBeenCalled();
    });

    it('rejects with 409 without partial creation when any service already has unavailability', async () => {
      worshipTeamService.resolveActorAccess.mockResolvedValueOnce(MEMBER_ACCESS);
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipTeamMember.findFirst.mockResolvedValue({
        id: MEMBER_2,
        isActive: true,
        person: { isActive: true },
      });
      prisma.worshipScheduleService.findMany.mockResolvedValue([
        {
          id: SERVICE_ID,
          title: 'Culto 1',
          serviceDate: new Date(Date.UTC(2026, 4, 3)),
          startTime: '19:00',
        },
        {
          id: SERVICE_2,
          title: 'Culto 2',
          serviceDate: new Date(Date.UTC(2026, 4, 10)),
          startTime: '19:00',
        },
      ]);
      prisma.worshipScheduleConstraint.findMany.mockResolvedValue([
        { id: 'existing-1', serviceId: SERVICE_ID },
      ]);

      await expect(
        service.batchCreateUnavailableConstraints(MEMBER_ACTOR, SCHEDULE_ID, {
          severity: WorshipConstraintSeverity.HARD,
          serviceIds: [SERVICE_ID, SERVICE_2],
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
      });
      expect(prisma.worshipScheduleConstraint.create).not.toHaveBeenCalled();
    });
  });

  describe('updateServiceAssignment', () => {
    const ASSIGNMENT_ID = '00000000-0000-4000-8000-000000000601';

    it('swaps assignment member atomically and returns updated service with diagnostics', async () => {
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
      prisma.worshipServiceAssignment.findFirst.mockResolvedValue({
        id: ASSIGNMENT_ID,
        churchId: CHURCH_ID,
        serviceId: SERVICE_ID,
        functionId: FN_GUITAR,
        teamMemberId: MEMBER_1,
      });
      prisma.worshipTeamMember.findFirst.mockResolvedValue({ id: MEMBER_2, churchId: CHURCH_ID });
      prisma.worshipServiceAssignment.update.mockResolvedValue({
        id: ASSIGNMENT_ID,
        teamMemberId: MEMBER_2,
      });

      const res = await service.updateServiceAssignment(
        LEADER_ACTOR,
        SCHEDULE_ID,
        SERVICE_ID,
        ASSIGNMENT_ID,
        { teamMemberId: MEMBER_2 },
      );

      expect(prisma.worshipServiceAssignment.update).toHaveBeenCalledWith({
        where: { id: ASSIGNMENT_ID },
        data: { teamMemberId: MEMBER_2 },
      });
      expect(res.service.id).toBe(SERVICE_ID);
      expect(res.diagnostics).toBeDefined();
    });

    it('is a no-op on update when the same member is provided', async () => {
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
      prisma.worshipServiceAssignment.findFirst.mockResolvedValue({
        id: ASSIGNMENT_ID,
        churchId: CHURCH_ID,
        serviceId: SERVICE_ID,
        functionId: FN_GUITAR,
        teamMemberId: MEMBER_1,
      });
      prisma.worshipTeamMember.findFirst.mockResolvedValue({ id: MEMBER_1, churchId: CHURCH_ID });

      const res = await service.updateServiceAssignment(
        LEADER_ACTOR,
        SCHEDULE_ID,
        SERVICE_ID,
        ASSIGNMENT_ID,
        { teamMemberId: MEMBER_1 },
      );

      expect(prisma.worshipServiceAssignment.update).not.toHaveBeenCalled();
      expect(res.service.id).toBe(SERVICE_ID);
    });

    it('throws 404 when assignment is missing', async () => {
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
      prisma.worshipServiceAssignment.findFirst.mockResolvedValue(null);

      await expect(
        service.updateServiceAssignment(LEADER_ACTOR, SCHEDULE_ID, SERVICE_ID, ASSIGNMENT_ID, {
          teamMemberId: MEMBER_2,
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.NOT_FOUND,
      });
    });

    it('throws 404 when replacement member does not belong to church', async () => {
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
      prisma.worshipServiceAssignment.findFirst.mockResolvedValue({
        id: ASSIGNMENT_ID,
        churchId: CHURCH_ID,
        serviceId: SERVICE_ID,
        functionId: FN_GUITAR,
        teamMemberId: MEMBER_1,
      });
      prisma.worshipTeamMember.findFirst.mockResolvedValue(null);

      await expect(
        service.updateServiceAssignment(LEADER_ACTOR, SCHEDULE_ID, SERVICE_ID, ASSIGNMENT_ID, {
          teamMemberId: MEMBER_2,
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
        code: ErrorCode.NOT_FOUND,
      });
    });

    it('throws 409 on unique violation when target member is already assigned to the same function', async () => {
      prisma.worshipSchedule.findFirst.mockResolvedValue(createFullScheduleRecord());
      prisma.worshipScheduleService.findFirst.mockResolvedValue({ id: SERVICE_ID });
      prisma.worshipServiceAssignment.findFirst.mockResolvedValue({
        id: ASSIGNMENT_ID,
        churchId: CHURCH_ID,
        serviceId: SERVICE_ID,
        functionId: FN_GUITAR,
        teamMemberId: MEMBER_1,
      });
      prisma.worshipTeamMember.findFirst.mockResolvedValue({ id: MEMBER_2, churchId: CHURCH_ID });
      prisma.worshipServiceAssignment.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.updateServiceAssignment(LEADER_ACTOR, SCHEDULE_ID, SERVICE_ID, ASSIGNMENT_ID, {
          teamMemberId: MEMBER_2,
        }),
      ).rejects.toMatchObject({
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
      });
    });
  });
});
