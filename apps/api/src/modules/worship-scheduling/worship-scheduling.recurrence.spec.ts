import { WorshipSlotGender } from '@comuniva/shared';
import { expandWeeklyRecurrencesForMonth } from './worship-scheduling.recurrence';

describe('expandWeeklyRecurrencesForMonth', () => {
  it('expands 5-Sunday months and multiple services on the same day in chronological order', () => {
    const result = expandWeeklyRecurrencesForMonth(2026, 5, [
      {
        weekday: 0,
        startTime: '19:00',
        title: 'Culto Domingo Noite',
        notes: null,
      },
      {
        weekday: 0,
        startTime: '09:30',
        title: 'Culto Domingo Manhã',
        notes: 'EBD antes',
      },
      {
        weekday: 3,
        startTime: '20:00',
        title: 'Culto de Oração',
        notes: null,
      },
    ]);

    // May 2026: Sundays on 3, 10, 17, 24, 31 (5*2 = 10); Wednesdays on 6, 13, 20, 27 (4) => 14
    expect(result).toHaveLength(14);
    expect(result[0]).toEqual({
      title: 'Culto Domingo Manhã',
      serviceDate: '2026-05-03',
      startTime: '09:30',
      notes: 'EBD antes',
    });
    expect(result[1]).toEqual({
      title: 'Culto Domingo Noite',
      serviceDate: '2026-05-03',
      startTime: '19:00',
      notes: null,
    });
    expect(result[2]?.serviceDate).toBe('2026-05-06');
    expect(result[result.length - 1]?.serviceDate).toBe('2026-05-31');
  });

  it('handles leap vs non-leap February accurately', () => {
    const leap = expandWeeklyRecurrencesForMonth(2024, 2, [
      { weekday: 4, startTime: '20:00', title: 'Culto Quinta', notes: null },
    ]);
    expect(leap.map((item) => item.serviceDate)).toEqual([
      '2024-02-01',
      '2024-02-08',
      '2024-02-15',
      '2024-02-22',
      '2024-02-29',
    ]);

    const nonLeap = expandWeeklyRecurrencesForMonth(2026, 2, [
      { weekday: 0, startTime: '19:00', title: 'Culto Domingo', notes: null },
    ]);
    expect(nonLeap.map((item) => item.serviceDate)).toEqual([
      '2026-02-01',
      '2026-02-08',
      '2026-02-15',
      '2026-02-22',
    ]);
  });

  it('skips existing services and duplicate rules with identical (date, startTime, title)', () => {
    const fnId = '11111111-1111-4111-8111-111111111111';
    const result = expandWeeklyRecurrencesForMonth(
      2026,
      5,
      [
        {
          weekday: 0,
          startTime: '19:00',
          title: 'Culto Domingo Noite',
          notes: null,
          slots: [{ functionId: fnId, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 }],
        },
        {
          weekday: 0,
          startTime: '19:00',
          title: '  culto domingo noite ',
          notes: 'Duplicada',
        },
      ],
      [
        {
          serviceDate: '2026-05-03',
          startTime: '19:00',
          title: 'Culto Domingo Noite',
        },
      ],
    );

    expect(result.map((item) => item.serviceDate)).toEqual([
      '2026-05-10',
      '2026-05-17',
      '2026-05-24',
      '2026-05-31',
    ]);
    expect(result[0]?.slots).toHaveLength(1);
  });
});
