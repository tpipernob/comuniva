import {
  ChurchRole,
  KidsAnnualScheduleTeamSetup,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
} from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { KidsSchedulingController } from './kids-scheduling.controller';
import type { KidsSchedulingService } from './kids-scheduling.service';

const actor: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440010',
  authUserId: 'sub-admin',
  email: 'admin@igreja.com',
  churchId: '550e8400-e29b-41d4-a716-446655440000',
  role: ChurchRole.ADMIN,
};

describe('KidsSchedulingController', () => {
  it('delegates calls cleanly to KidsSchedulingService', async () => {
    const service = {
      getMyUpcoming: jest.fn().mockResolvedValue({ todayIso: '2026-12-29', assignments: [] }),
      getByDate: jest.fn().mockResolvedValue({ date: '2026-12-29', occurrences: [] }),
      listYears: jest.fn().mockResolvedValue({ canManage: true, data: [], initialDetail: null }),
      createYear: jest.fn().mockResolvedValue({ id: 'year-1' }),
      getYearDetail: jest.fn().mockResolvedValue({ id: 'year-1' }),
      updateYear: jest.fn().mockResolvedValue({ id: 'year-1' }),
      publishYear: jest.fn().mockResolvedValue({ id: 'year-1' }),
      unpublishYear: jest.fn().mockResolvedValue({ id: 'year-1' }),
      deleteYear: jest.fn().mockResolvedValue(undefined),
      createTeam: jest.fn().mockResolvedValue({ id: 'team-1' }),
      updateTeam: jest.fn().mockResolvedValue({ id: 'team-1' }),
      deleteTeam: jest.fn().mockResolvedValue(undefined),
      replaceTeamMembers: jest.fn().mockResolvedValue({ id: 'team-1' }),
      generateOccurrences: jest.fn().mockResolvedValue({ id: 'year-1' }),
      createOccurrence: jest.fn().mockResolvedValue({ id: 'occ-1' }),
      updateOccurrence: jest.fn().mockResolvedValue({ id: 'year-1' }),
      deleteOccurrence: jest.fn().mockResolvedValue(undefined),
      upsertRoomLesson: jest.fn().mockResolvedValue({ id: 'lesson-1' }),
      batchUpsertRoomLessons: jest.fn().mockResolvedValue([]),
    };

    const controller = new KidsSchedulingController(service as unknown as KidsSchedulingService);

    await controller.getMyUpcoming(actor);
    await controller.getByDate(actor, { date: '2026-12-29', includeDraft: false });
    await controller.listYears(actor, { includeLatestDetail: true });
    await controller.createYear(actor, {
      year: 2026,
      teamSetup: KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
    });
    await controller.getYearDetail(actor, 'year-1');
    await controller.updateYear(actor, 'year-1', { title: 'Escala 2026' });
    await controller.publishYear(actor, 'year-1');
    await controller.unpublishYear(actor, 'year-1');
    await controller.deleteYear(actor, 'year-1');
    await controller.createTeam(actor, 'year-1', { name: 'Equipe Verde', colorHex: '#16A34A' });
    await controller.updateTeam(actor, 'year-1', 'team-1', { name: 'Verde' });
    await controller.deleteTeam(actor, 'year-1', 'team-1');
    await controller.replaceTeamMembers(actor, 'year-1', 'team-1', { members: [] });
    await controller.createOccurrence(actor, 'year-1', {
      serviceDate: '2026-12-27',
      title: 'Culto Especial',
      status: KidsRotationOccurrenceStatus.NO_KIDS,
      isExtraService: true,
    });
    await controller.updateOccurrence(actor, 'year-1', 'occ-1', {
      status: KidsRotationOccurrenceStatus.NO_KIDS,
    });
    await controller.deleteOccurrence(actor, 'year-1', 'occ-1');
    await controller.upsertRoomLesson(actor, 'year-1', 'occ-1', 'room-1', {
      lessonTitle: 'Lição 1',
      materialStatus: KidsLessonMaterialStatus.DELIVERED,
    });
    await controller.batchUpsertRoomLessons(actor, 'year-1', {
      items: [
        {
          occurrenceId: 'occ-1',
          roomId: 'room-1',
          lessonTitle: 'Lição 1',
          materialStatus: KidsLessonMaterialStatus.PENDING,
        },
      ],
    });

    expect(service.getMyUpcoming).toHaveBeenCalledWith(actor);
    expect(service.getByDate).toHaveBeenCalledWith(actor, {
      date: '2026-12-29',
      includeDraft: false,
    });
    expect(service.batchUpsertRoomLessons).toHaveBeenCalledTimes(1);
  });
});
