import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  KidsAnnualScheduleStatus,
  KidsAnnualScheduleTeamSetup,
  KidsGenerateOccurrencesMode,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  KidsTeamRole,
} from '@comuniva/shared';
import type { PrismaService } from '../../common/database/prisma.service';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { KidsCheckinService } from '../kids-checkin/kids-checkin.service';
import { KidsSchedulingService } from './kids-scheduling.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const YEAR_ID = '550e8400-e29b-41d4-a716-446655440100';
const TEAM_BLUE = '550e8400-e29b-41d4-a716-446655440201';
const ROOM_KIDS = '550e8400-e29b-41d4-a716-446655440301';
const MEMBER_VOL = '550e8400-e29b-41d4-a716-446655440401';
const OCC_1 = '550e8400-e29b-41d4-a716-446655440501';

const adminActor: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440010',
  authUserId: 'sub-admin',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
};

function makeAccess(
  overrides: Partial<{
    canManageKids: boolean;
    canOperateKids: boolean;
    role: KidsTeamRole | null;
  }> = {},
) {
  return {
    canManageKids: overrides.canManageKids ?? true,
    canOperateKids: overrides.canOperateKids ?? true,
    canViewAlerts: true,
    canEditAlertSettings: true,
    hasKidsDependents: false,
    role: overrides.role ?? KidsTeamRole.LEADER,
  };
}

describe('KidsSchedulingService', () => {
  function createMocks() {
    const prisma = {
      church: { findUnique: jest.fn().mockResolvedValue({ timezone: 'America/Sao_Paulo' }) },
      kidsAnnualSchedule: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      kidsRotationTeam: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      kidsRotationTeamMember: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      kidsScheduleOccurrence: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      kidsScheduleRoomLesson: {
        findFirst: jest.fn(),
        upsert: jest.fn(),
        createMany: jest.fn(),
      },
      kidsRoom: { findMany: jest.fn(), findFirst: jest.fn() },
      kidsTeamMember: { findMany: jest.fn(), findFirst: jest.fn() },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(prisma),
    );

    const kidsCheckinService = {
      resolveActorAccess: jest.fn().mockResolvedValue(makeAccess()),
    };

    const service = new KidsSchedulingService(
      prisma as unknown as PrismaService,
      kidsCheckinService as unknown as KidsCheckinService,
    );

    return { prisma, kidsCheckinService, service };
  }

  it('rejects MEDIA role on read endpoints with 403', async () => {
    const { service, kidsCheckinService } = createMocks();
    kidsCheckinService.resolveActorAccess.mockResolvedValue(
      makeAccess({ canManageKids: false, canOperateKids: false, role: KidsTeamRole.MEDIA }),
    );

    await expect(
      service.listYears(adminActor, { includeLatestDetail: false }),
    ).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
  });

  it('rejects VOLUNTEER role on write endpoints with 403', async () => {
    const { service, kidsCheckinService } = createMocks();
    kidsCheckinService.resolveActorAccess.mockResolvedValue(
      makeAccess({ canManageKids: false, canOperateKids: true, role: KidsTeamRole.VOLUNTEER }),
    );

    await expect(
      service.createYear(adminActor, {
        year: 2027,
        teamSetup: KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.FORBIDDEN });
  });

  it('prevents creating a duplicate annual schedule for the same year', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({ id: YEAR_ID });

    await expect(
      service.createYear(adminActor, {
        year: 2026,
        teamSetup: KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('prevents deleting a PUBLISHED annual schedule', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({
      id: YEAR_ID,
      churchId: CHURCH_ID,
      status: KidsAnnualScheduleStatus.PUBLISHED,
    });

    await expect(service.deleteYear(adminActor, YEAR_ID)).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
  });

  it('prevents publishing without active teams', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({
      id: YEAR_ID,
      churchId: CHURCH_ID,
      status: KidsAnnualScheduleStatus.DRAFT,
    });
    prisma.kidsRotationTeam.count.mockResolvedValue(0);

    await expect(service.publishYear(adminActor, YEAR_ID)).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
  });

  it('prevents deleting a team that has SCHEDULED occurrences', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({ id: YEAR_ID, churchId: CHURCH_ID });
    prisma.kidsRotationTeam.findFirst.mockResolvedValue({ id: TEAM_BLUE, churchId: CHURCH_ID });
    prisma.kidsScheduleOccurrence.count.mockResolvedValue(3);

    await expect(service.deleteTeam(adminActor, YEAR_ID, TEAM_BLUE)).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
  });

  it('rejects assigning ineligible (MEDIA or inactive) members to a team', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({ id: YEAR_ID, churchId: CHURCH_ID });
    prisma.kidsRotationTeam.findFirst.mockResolvedValue({ id: TEAM_BLUE, churchId: CHURCH_ID });
    prisma.kidsRoom.findMany.mockResolvedValue([{ id: ROOM_KIDS }]);
    prisma.kidsTeamMember.findMany.mockResolvedValue([]);

    await expect(
      service.replaceTeamMembers(adminActor, YEAR_ID, TEAM_BLUE, {
        members: [{ roomId: ROOM_KIDS, kidsTeamMemberId: MEMBER_VOL, displayOrder: 0 }],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('rejects generating occurrences outside the schedule year', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({
      id: YEAR_ID,
      churchId: CHURCH_ID,
      year: 2026,
    });

    await expect(
      service.generateOccurrences(adminActor, YEAR_ID, {
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        slots: [{ dayOfWeek: 0, title: 'Culto Domingo' }],
        startingTeamId: TEAM_BLUE,
        mode: KidsGenerateOccurrencesMode.FILL_MISSING,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('sets materialDeliveredAt when transitioning lesson to DELIVERED and clears on PENDING', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({ id: YEAR_ID, churchId: CHURCH_ID });
    prisma.kidsScheduleOccurrence.findFirst.mockResolvedValue({ id: OCC_1 });
    prisma.kidsRoom.findFirst.mockResolvedValue({ id: ROOM_KIDS, name: 'Kids' });
    prisma.kidsScheduleRoomLesson.findFirst.mockResolvedValue(null);
    prisma.kidsScheduleRoomLesson.upsert.mockImplementation(
      async ({ create }: { create: Record<string, unknown> }) => ({
        id: '550e8400-e29b-41d4-a716-446655440601',
        ...create,
        updatedAt: new Date('2026-12-29T15:00:00.000Z'),
        room: { name: 'Kids' },
      }),
    );

    const delivered = await service.upsertRoomLesson(adminActor, YEAR_ID, OCC_1, ROOM_KIDS, {
      lessonTitle: 'Lição 1',
      materialStatus: KidsLessonMaterialStatus.DELIVERED,
    });
    expect(delivered.materialStatus).toBe(KidsLessonMaterialStatus.DELIVERED);
    expect(delivered.materialDeliveredAt).not.toBeNull();

    const pending = await service.upsertRoomLesson(adminActor, YEAR_ID, OCC_1, ROOM_KIDS, {
      lessonTitle: 'Lição 1',
      materialStatus: KidsLessonMaterialStatus.PENDING,
    });
    expect(pending.materialStatus).toBe(KidsLessonMaterialStatus.PENDING);
    expect(pending.materialDeliveredAt).toBeNull();
  });

  it('returns empty upcoming list when actor has no active kids team member link', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsTeamMember.findFirst.mockResolvedValue(null);

    const res = await service.getMyUpcoming(adminActor);
    expect(res.assignments).toEqual([]);
  });

  it('ignores includeDraft for VOLUNTEER in getByDate', async () => {
    const { service, prisma, kidsCheckinService } = createMocks();
    kidsCheckinService.resolveActorAccess.mockResolvedValue(
      makeAccess({ canManageKids: false, canOperateKids: true, role: KidsTeamRole.VOLUNTEER }),
    );
    prisma.kidsScheduleOccurrence.findMany.mockResolvedValue([]);

    await service.getByDate(adminActor, { date: '2026-12-27', includeDraft: true });
    expect(prisma.kidsScheduleOccurrence.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          annualSchedule: { status: KidsAnnualScheduleStatus.PUBLISHED },
        }),
      }),
    );
  });

  it('handles NO_KIDS transition cleanly clearing teamId', async () => {
    const { service, prisma } = createMocks();
    prisma.kidsAnnualSchedule.findFirst.mockResolvedValue({
      id: YEAR_ID,
      churchId: CHURCH_ID,
      year: 2026,
      title: 'Escala 2026',
      status: KidsAnnualScheduleStatus.DRAFT,
      notes: null,
      publishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { teams: 2, occurrences: 1 },
      teams: [],
      occurrences: [],
    });
    prisma.kidsScheduleOccurrence.findFirst.mockResolvedValue({
      id: OCC_1,
      churchId: CHURCH_ID,
      annualScheduleId: YEAR_ID,
      serviceDate: new Date('2026-01-04T00:00:00.000Z'),
      startTime: null,
      title: 'Culto Domingo',
      teamId: TEAM_BLUE,
      status: KidsRotationOccurrenceStatus.SCHEDULED,
      isExtraService: false,
      isTeamOverride: false,
      notes: null,
    });
    prisma.kidsScheduleOccurrence.update.mockResolvedValue({});
    prisma.kidsRoom.findMany.mockResolvedValue([]);
    prisma.kidsTeamMember.findMany.mockResolvedValue([]);

    await service.updateOccurrence(adminActor, YEAR_ID, OCC_1, {
      status: KidsRotationOccurrenceStatus.NO_KIDS,
      shiftSubsequentTeams: false,
    });

    expect(prisma.kidsScheduleOccurrence.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: OCC_1 },
        data: expect.objectContaining({
          status: KidsRotationOccurrenceStatus.NO_KIDS,
          teamId: null,
        }),
      }),
    );
  });
});
