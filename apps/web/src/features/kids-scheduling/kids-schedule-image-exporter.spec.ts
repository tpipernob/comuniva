import {
  KidsAnnualScheduleStatus,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  KidsTeamRole,
  type KidsAnnualScheduleDetailDto,
} from '@comuniva/shared';
import { describe, expect, it } from 'vitest';
import {
  buildKidsAnnualCalendarModel,
  buildKidsRoomLessonsTableModel,
} from './kids-schedule-image-exporter';

const sampleDetail: KidsAnnualScheduleDetailDto = {
  id: '550e8400-e29b-41d4-a716-446655440100',
  churchId: '550e8400-e29b-41d4-a716-446655440000',
  year: 2026,
  title: 'Escala Infantil 2026',
  status: KidsAnnualScheduleStatus.PUBLISHED,
  notes: null,
  publishedAt: '2026-01-01T00:00:00.000Z',
  teamsCount: 2,
  occurrencesCount: 2,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  canManage: true,
  eligibleRooms: [
    {
      id: '550e8400-e29b-41d4-a716-446655440301',
      name: 'Kids',
      minAgeYears: 6,
      maxAgeYears: 10,
      displayOrder: 0,
      isActive: true,
    },
  ],
  eligibleMembers: [],
  teams: [
    {
      id: '550e8400-e29b-41d4-a716-446655440201',
      annualScheduleId: '550e8400-e29b-41d4-a716-446655440100',
      name: 'Equipe Azul',
      colorHex: '#0E86A8',
      rotationOrder: 0,
      isActive: true,
      members: [
        {
          id: '550e8400-e29b-41d4-a716-446655440401',
          teamId: '550e8400-e29b-41d4-a716-446655440201',
          roomId: '550e8400-e29b-41d4-a716-446655440301',
          roomName: 'Kids',
          kidsTeamMemberId: '550e8400-e29b-41d4-a716-446655440501',
          personId: '550e8400-e29b-41d4-a716-446655440601',
          fullName: 'Aline Silva',
          displayName: 'Aline',
          role: KidsTeamRole.VOLUNTEER,
          isTeamMemberActive: true,
          displayOrder: 0,
          notes: null,
        },
      ],
    },
  ],
  occurrences: [
    {
      id: '550e8400-e29b-41d4-a716-446655440701',
      annualScheduleId: '550e8400-e29b-41d4-a716-446655440100',
      serviceDate: '2026-01-04',
      startTime: null,
      title: 'Culto Domingo',
      teamId: '550e8400-e29b-41d4-a716-446655440201',
      teamName: 'Equipe Azul',
      teamColorHex: '#0E86A8',
      status: KidsRotationOccurrenceStatus.SCHEDULED,
      isExtraService: false,
      isTeamOverride: false,
      notes: null,
      lessons: [
        {
          id: '550e8400-e29b-41d4-a716-446655440801',
          occurrenceId: '550e8400-e29b-41d4-a716-446655440701',
          roomId: '550e8400-e29b-41d4-a716-446655440301',
          roomName: 'Kids',
          lessonTitle: 'As muralhas caíram',
          materialStatus: KidsLessonMaterialStatus.DELIVERED,
          materialDeliveredAt: '2026-01-02T00:00:00.000Z',
          materialNotes: null,
          materialUrl: null,
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    },
    {
      id: '550e8400-e29b-41d4-a716-446655440702',
      annualScheduleId: '550e8400-e29b-41d4-a716-446655440100',
      serviceDate: '2026-01-11',
      startTime: null,
      title: 'Feriado',
      teamId: null,
      teamName: null,
      teamColorHex: null,
      status: KidsRotationOccurrenceStatus.NO_KIDS,
      isExtraService: false,
      isTeamOverride: false,
      notes: null,
      lessons: [],
    },
  ],
};

describe('kids-schedule-image-exporter models', () => {
  it('builds a 12-month annual calendar model with team colors, NO_KIDS markers, and legend', () => {
    const model = buildKidsAnnualCalendarModel(sampleDetail);
    expect(model.months).toHaveLength(12);
    expect(model.months[0]!.dayColorByDay.get(4)).toBe('#0E86A8');
    expect(model.months[0]!.noKidsDays.has(11)).toBe(true);
    expect(model.legend[0]!.summaryText).toContain('Kids (Aline)');
  });

  it('builds a room lessons table model filtered by period', () => {
    const table = buildKidsRoomLessonsTableModel(
      sampleDetail,
      '550e8400-e29b-41d4-a716-446655440301',
      '2026-01-01',
      '2026-03-31',
      'Jan–Mar/2026',
    );
    expect(table.roomName).toBe('Kids');
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]!.cells).toHaveLength(1);
    expect(table.rows[0]!.cells[0]!.lessonTitle).toBe('As muralhas caíram');
    expect(table.rows[0]!.cells[0]!.materialStatus).toBe(KidsLessonMaterialStatus.DELIVERED);
  });
});
