import type { RecurrenceRuleInput, WorshipSlotInput } from '@comuniva/shared';

export interface ExpandedMonthlyService {
  title: string;
  serviceDate: string;
  startTime: string;
  notes: string | null;
  slots?: WorshipSlotInput[];
}

export interface ExistingServiceIdentity {
  serviceDate: string;
  startTime: string;
  title: string;
}

function formatIsoDateUtc(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function buildServiceIdentityKey(item: ExistingServiceIdentity): string {
  return `${item.serviceDate}|${item.startTime}|${item.title.trim().toLowerCase()}`;
}

/**
 * Expands weekly recurrence rules into chronological YYYY-MM-DD service entries
 * inside `(year, month)` using UTC calendar math, skipping exact duplicates.
 */
export function expandWeeklyRecurrencesForMonth(
  year: number,
  month: number,
  recurrences: RecurrenceRuleInput[],
  existingServices: ExistingServiceIdentity[] = [],
): ExpandedMonthlyService[] {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const seenKeys = new Set<string>(existingServices.map(buildServiceIdentityKey));
  const expanded: ExpandedMonthlyService[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const serviceDate = formatIsoDateUtc(year, month, day);

    for (const rule of recurrences) {
      if (rule.weekday !== weekday) {
        continue;
      }

      const candidate: ExpandedMonthlyService = {
        title: rule.title.trim(),
        serviceDate,
        startTime: rule.startTime,
        notes: rule.notes ?? null,
        ...(rule.slots !== undefined ? { slots: rule.slots } : {}),
      };

      const key = buildServiceIdentityKey(candidate);
      if (seenKeys.has(key)) {
        continue;
      }

      seenKeys.add(key);
      expanded.push(candidate);
    }
  }

  return expanded.sort((a, b) => {
    const dateCmp = a.serviceDate.localeCompare(b.serviceDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) {
      return timeCmp;
    }
    return a.title.localeCompare(b.title, 'pt-BR');
  });
}
