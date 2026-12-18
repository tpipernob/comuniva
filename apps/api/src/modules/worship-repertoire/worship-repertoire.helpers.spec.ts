import { WorshipSongRepetitionDirection } from '@comuniva/shared';
import {
  addUtcDaysToDateOnly,
  diffCalendarDays,
  evaluateRecentSongRepetitions,
  formatUtcDateOnly,
  type SongOccurrenceEntry,
} from './worship-repertoire.helpers';
import { DEFAULT_WORSHIP_TAG_PRESETS } from './worship-repertoire.presets';

const TARGET_SERVICE = '00000000-0000-4000-8000-000000000001';
const OTHER_PAST_14 = '00000000-0000-4000-8000-000000000002';
const OTHER_PAST_30 = '00000000-0000-4000-8000-000000000003';
const OTHER_PAST_31 = '00000000-0000-4000-8000-000000000004';
const OTHER_SAME_DAY = '00000000-0000-4000-8000-000000000005';
const OTHER_UPCOMING_7 = '00000000-0000-4000-8000-000000000006';
const OTHER_UPCOMING_31 = '00000000-0000-4000-8000-000000000007';
const SONG_A = '00000000-0000-4000-8000-000000000101';
const SONG_B = '00000000-0000-4000-8000-000000000102';

describe('worship-repertoire helpers & presets', () => {
  it('provides 6 unique default thematic tag presets', () => {
    expect(DEFAULT_WORSHIP_TAG_PRESETS).toHaveLength(6);
    const slugs = new Set(DEFAULT_WORSHIP_TAG_PRESETS.map((t) => t.slug));
    expect(slugs.size).toBe(6);
    expect(slugs.has('adoracao-lenta')).toBe(true);
    expect(slugs.has('santa-ceia')).toBe(true);
  });

  it('computes calendar date arithmetic accurately in UTC without DST drift', () => {
    expect(diffCalendarDays('2026-05-17', '2026-05-03')).toBe(-14);
    expect(diffCalendarDays('2026-05-17', '2026-05-17')).toBe(0);
    expect(diffCalendarDays('2026-05-17', '2026-05-24')).toBe(7);

    expect(formatUtcDateOnly(addUtcDaysToDateOnly('2026-05-17', -30))).toBe('2026-04-17');
    expect(formatUtcDateOnly(addUtcDaysToDateOnly('2026-05-17', 30))).toBe('2026-06-16');
  });

  it('evaluates 30-day repetitions excluding self and >30 day occurrences, sorted by proximity', () => {
    const entries: SongOccurrenceEntry[] = [
      {
        songId: SONG_A,
        serviceId: TARGET_SERVICE,
        serviceTitle: 'Culto Alvo',
        serviceDate: '2026-05-17',
        startTime: '19:00',
        musicalKey: 'G',
        ministerName: 'Ana',
      },
      {
        songId: SONG_A,
        serviceId: OTHER_PAST_31,
        serviceTitle: 'Fora 31d passado',
        serviceDate: '2026-04-16',
        startTime: '19:00',
        musicalKey: 'G',
        ministerName: 'Ana',
      },
      {
        songId: SONG_A,
        serviceId: OTHER_PAST_30,
        serviceTitle: 'Limite 30d passado',
        serviceDate: '2026-04-17',
        startTime: '19:00',
        musicalKey: 'G',
        ministerName: 'Ana',
      },
      {
        songId: SONG_A,
        serviceId: OTHER_PAST_14,
        serviceTitle: 'Culto 14d atrás',
        serviceDate: '2026-05-03',
        startTime: '19:00',
        musicalKey: 'A',
        ministerName: 'Lucas',
      },
      {
        songId: SONG_A,
        serviceId: OTHER_SAME_DAY,
        serviceTitle: 'Culto Manhã',
        serviceDate: '2026-05-17',
        startTime: '09:30',
        musicalKey: 'G',
        ministerName: 'Ana',
      },
      {
        songId: SONG_A,
        serviceId: OTHER_UPCOMING_7,
        serviceTitle: 'Culto 7d à frente',
        serviceDate: '2026-05-24',
        startTime: '19:00',
        musicalKey: 'G',
        ministerName: null,
      },
      {
        songId: SONG_B,
        serviceId: OTHER_UPCOMING_31,
        serviceTitle: 'Fora 31d futuro',
        serviceDate: '2026-06-17',
        startTime: '19:00',
        musicalKey: null,
        ministerName: null,
      },
    ];

    const result = evaluateRecentSongRepetitions(TARGET_SERVICE, '2026-05-17', entries);
    expect(result[SONG_B]).toBeUndefined();
    expect(result[SONG_A]).toHaveLength(4);
    expect(result[SONG_A]?.map((item) => [item.serviceId, item.direction, item.daysDiff])).toEqual([
      [OTHER_SAME_DAY, WorshipSongRepetitionDirection.SAME_DAY, 0],
      [OTHER_UPCOMING_7, WorshipSongRepetitionDirection.UPCOMING, 7],
      [OTHER_PAST_14, WorshipSongRepetitionDirection.PAST, -14],
      [OTHER_PAST_30, WorshipSongRepetitionDirection.PAST, -30],
    ]);
  });
});
