import {
  RECENT_REPETITION_WINDOW_DAYS,
  WorshipSongRepetitionDirection,
  type MusicalKey,
  type WorshipSongRepetitionDto,
} from '@comuniva/shared';

const MS_PER_DAY = 86_400_000;

function parseIsoDateUtcMs(isoDate: string): number {
  const [yearStr, monthStr, dayStr] = isoDate.split('-');
  return Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
}

export function formatUtcDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addUtcDaysToDateOnly(isoDate: string, deltaDays: number): Date {
  return new Date(parseIsoDateUtcMs(isoDate) + deltaDays * MS_PER_DAY);
}

/**
 * Returns signed calendar day difference: (otherDate - targetDate).
 * Negative values mean `otherDate` happened before `targetDate` (PAST).
 */
export function diffCalendarDays(targetIsoDate: string, otherIsoDate: string): number {
  const diffMs = parseIsoDateUtcMs(otherIsoDate) - parseIsoDateUtcMs(targetIsoDate);
  return Math.round(diffMs / MS_PER_DAY);
}

export interface SongOccurrenceEntry {
  songId: string;
  serviceId: string;
  serviceTitle: string;
  serviceDate: string;
  startTime: string;
  musicalKey: MusicalKey | null;
  ministerName: string | null;
}

export function evaluateRecentSongRepetitions(
  targetServiceId: string,
  targetServiceDate: string,
  entries: ReadonlyArray<SongOccurrenceEntry>,
  windowDays: number = RECENT_REPETITION_WINDOW_DAYS,
): Record<string, WorshipSongRepetitionDto[]> {
  const grouped: Record<string, WorshipSongRepetitionDto[]> = {};

  for (const entry of entries) {
    if (entry.serviceId === targetServiceId) {
      continue;
    }

    const daysDiff = diffCalendarDays(targetServiceDate, entry.serviceDate);
    if (Math.abs(daysDiff) > windowDays) {
      continue;
    }

    const direction =
      daysDiff < 0
        ? WorshipSongRepetitionDirection.PAST
        : daysDiff === 0
          ? WorshipSongRepetitionDirection.SAME_DAY
          : WorshipSongRepetitionDirection.UPCOMING;

    const list = grouped[entry.songId] ?? (grouped[entry.songId] = []);
    list.push({
      songId: entry.songId,
      serviceId: entry.serviceId,
      serviceTitle: entry.serviceTitle,
      serviceDate: entry.serviceDate,
      startTime: entry.startTime,
      daysDiff,
      direction,
      musicalKey: entry.musicalKey,
      ministerName: entry.ministerName,
    });
  }

  for (const songId of Object.keys(grouped)) {
    grouped[songId]!.sort((a, b) => {
      const absDiff = Math.abs(a.daysDiff) - Math.abs(b.daysDiff);
      if (absDiff !== 0) {
        return absDiff;
      }
      const dateCmp = a.serviceDate.localeCompare(b.serviceDate);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      const timeCmp = a.startTime.localeCompare(b.startTime);
      if (timeCmp !== 0) {
        return timeCmp;
      }
      return a.serviceId.localeCompare(b.serviceId);
    });
  }

  return grouped;
}
