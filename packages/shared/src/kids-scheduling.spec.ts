import { describe, expect, it } from 'vitest';
import {
  CreateKidsAnnualScheduleSchema,
  CreateKidsRotationTeamSchema,
  DEFAULT_KIDS_ROTATION_TEAMS,
  KidsAnnualScheduleTeamSetup,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  UpsertKidsRoomLessonSchema,
  computeShiftedKidsOccurrenceTeams,
  formatKidsMonthWhatsApp,
  formatKidsNextServiceWhatsApp,
  formatKidsRoomLessonsWhatsApp,
  generateKidsRotationPlan,
} from './kids-scheduling';

const TEAM_BLUE = '550e8400-e29b-41d4-a716-446655440001';
const TEAM_RED = '550e8400-e29b-41d4-a716-446655440002';
const TEAM_YELLOW = '550e8400-e29b-41d4-a716-446655440003';

describe('kids-scheduling shared schemas and engine', () => {
  it('validates hex colors and normalizes to uppercase', () => {
    const parsed = CreateKidsRotationTeamSchema.parse({
      name: 'Equipe Azul',
      colorHex: '#0e86a8',
    });
    expect(parsed.colorHex).toBe('#0E86A8');

    expect(() =>
      CreateKidsRotationTeamSchema.parse({
        name: 'Equipe Inválida',
        colorHex: 'blue',
      }),
    ).toThrow();
  });

  it('requires cloneFromYearId when teamSetup is CLONE_PREVIOUS', () => {
    expect(() =>
      CreateKidsAnnualScheduleSchema.parse({
        year: 2027,
        teamSetup: KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS,
      }),
    ).toThrow();

    const parsed = CreateKidsAnnualScheduleSchema.parse({
      year: 2027,
      teamSetup: KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS,
      cloneFromYearId: TEAM_BLUE,
    });
    expect(parsed.year).toBe(2027);
  });

  it('accepts only http/https material URLs', () => {
    const valid = UpsertKidsRoomLessonSchema.parse({
      lessonTitle: 'As muralhas caíram',
      materialStatus: KidsLessonMaterialStatus.DELIVERED,
      materialUrl: 'https://example.com/licao-1',
    });
    expect(valid.materialUrl).toBe('https://example.com/licao-1');

    expect(() =>
      UpsertKidsRoomLessonSchema.parse({
        lessonTitle: 'Teste',
        materialUrl: 'javascript:alert(1)',
      }),
    ).toThrow();
  });

  it('generates cyclic Sunday occurrences sorted canonically and skipping existing keys', () => {
    const teams = [
      { id: TEAM_BLUE, ...DEFAULT_KIDS_ROTATION_TEAMS[0]!, isActive: true },
      { id: TEAM_RED, ...DEFAULT_KIDS_ROTATION_TEAMS[1]!, isActive: true },
      { id: TEAM_YELLOW, ...DEFAULT_KIDS_ROTATION_TEAMS[2]!, isActive: true },
    ];

    const plan = generateKidsRotationPlan({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      slots: [{ dayOfWeek: 0, title: 'Culto Domingo', startTime: '09:30' }],
      teams,
      startingTeamId: TEAM_BLUE,
      existingKeys: new Set(['2026-01-11|09:30']),
    });

    expect(plan).toEqual([
      { serviceDate: '2026-01-04', startTime: '09:30', title: 'Culto Domingo', teamId: TEAM_BLUE },
      { serviceDate: '2026-01-18', startTime: '09:30', title: 'Culto Domingo', teamId: TEAM_RED },
      {
        serviceDate: '2026-01-25',
        startTime: '09:30',
        title: 'Culto Domingo',
        teamId: TEAM_YELLOW,
      },
    ]);
  });

  it('shifts subsequent non-extra, non-override scheduled occurrences forward on NO_KIDS', () => {
    const teams = [
      { id: TEAM_BLUE, ...DEFAULT_KIDS_ROTATION_TEAMS[0]!, isActive: true },
      { id: TEAM_RED, ...DEFAULT_KIDS_ROTATION_TEAMS[1]!, isActive: true },
      { id: TEAM_YELLOW, ...DEFAULT_KIDS_ROTATION_TEAMS[2]!, isActive: true },
    ];

    const updates = computeShiftedKidsOccurrenceTeams({
      pivotOccurrenceId: 'occ-2',
      teams,
      occurrences: [
        {
          id: 'occ-1',
          serviceDate: '2026-01-04',
          startTime: null,
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          teamId: TEAM_BLUE,
          isExtraService: false,
          isTeamOverride: false,
        },
        {
          id: 'occ-2',
          serviceDate: '2026-01-11',
          startTime: null,
          status: KidsRotationOccurrenceStatus.NO_KIDS,
          teamId: null,
          isExtraService: false,
          isTeamOverride: false,
        },
        {
          id: 'occ-3',
          serviceDate: '2026-01-18',
          startTime: null,
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          teamId: TEAM_YELLOW,
          isExtraService: false,
          isTeamOverride: false,
        },
        {
          id: 'occ-extra',
          serviceDate: '2026-01-21',
          startTime: '19:30',
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          teamId: TEAM_BLUE,
          isExtraService: true,
          isTeamOverride: false,
        },
        {
          id: 'occ-override',
          serviceDate: '2026-01-25',
          startTime: null,
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          teamId: TEAM_RED,
          isExtraService: false,
          isTeamOverride: true,
        },
        {
          id: 'occ-4',
          serviceDate: '2026-02-01',
          startTime: null,
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          teamId: TEAM_BLUE,
          isExtraService: false,
          isTeamOverride: false,
        },
      ],
    });

    expect(updates).toEqual([
      { occurrenceId: 'occ-3', teamId: TEAM_BLUE },
      { occurrenceId: 'occ-4', teamId: TEAM_RED },
    ]);
  });

  it('formats WhatsApp text for next service, month, and room lessons', () => {
    const nextText = formatKidsNextServiceWhatsApp({
      churchName: 'Igreja Local',
      occurrence: {
        serviceDate: '2026-11-01',
        startTime: '09:30',
        title: 'Culto Domingo',
        status: KidsRotationOccurrenceStatus.SCHEDULED,
        teamName: 'Equipe Vermelha',
      },
      rooms: [
        {
          roomName: 'Kids',
          volunteers: ['Aline', 'Joana'],
          lessonTitle: 'As muralhas caíram',
          materialStatus: KidsLessonMaterialStatus.DELIVERED,
        },
      ],
    });
    expect(nextText).toContain('01/11 às 09:30');
    expect(nextText).toContain('Equipe Vermelha');
    expect(nextText).toContain('As muralhas caíram (material entregue)');

    const monthText = formatKidsMonthWhatsApp({
      year: 2026,
      monthLabel: 'Janeiro',
      occurrences: [
        {
          serviceDate: '2026-01-04',
          startTime: null,
          title: 'Culto Domingo',
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          teamName: 'Equipe Azul',
        },
        {
          serviceDate: '2026-01-11',
          startTime: null,
          title: 'Feriado',
          status: KidsRotationOccurrenceStatus.NO_KIDS,
          teamName: null,
        },
      ],
    });
    expect(monthText).toContain('04/01 — *Equipe Azul*');
    expect(monthText).toContain('11/01 — Sem infantil');

    const roomText = formatKidsRoomLessonsWhatsApp({
      roomName: 'Kids',
      periodLabel: 'Nov–Dez/2026',
      items: [
        {
          serviceDate: '2026-11-01',
          teamName: 'Equipe Vermelha',
          status: KidsRotationOccurrenceStatus.SCHEDULED,
          lessonTitle: 'As muralhas caíram',
          materialStatus: KidsLessonMaterialStatus.DELIVERED,
        },
      ],
    });
    expect(roomText).toContain('01/11 (Equipe Vermelha) — As muralhas caíram [Entregue]');
  });
});
