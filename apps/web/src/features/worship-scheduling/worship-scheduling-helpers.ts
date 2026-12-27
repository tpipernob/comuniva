import {
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSlotGender,
  type WorshipConstraintDto,
  type WorshipFunctionDto,
  type WorshipSlotInput,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const FUNCTION_CATEGORY_LABELS: Record<WorshipFunctionCategory, string> = {
  [WorshipFunctionCategory.MINISTER]: 'Ministro',
  [WorshipFunctionCategory.VOCAL]: 'Vocal',
  [WorshipFunctionCategory.INSTRUMENT]: 'Instrumentos',
  [WorshipFunctionCategory.SUPPORT]: 'Apoio',
};

export const FUNCTION_CATEGORY_ORDER: readonly WorshipFunctionCategory[] = [
  WorshipFunctionCategory.MINISTER,
  WorshipFunctionCategory.VOCAL,
  WorshipFunctionCategory.INSTRUMENT,
  WorshipFunctionCategory.SUPPORT,
];

export function buildSlotMap(
  functions: WorshipFunctionDto[],
  initialSlots: WorshipSlotInput[],
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const fn of functions) {
    if (fn.category === WorshipFunctionCategory.VOCAL) {
      map[`${fn.id}:${WorshipSlotGender.MALE}`] = 0;
      map[`${fn.id}:${WorshipSlotGender.FEMALE}`] = 0;
      map[`${fn.id}:${WorshipSlotGender.ANY}`] = 0;
    } else {
      map[`${fn.id}:${WorshipSlotGender.ANY}`] = 0;
    }
  }
  for (const slot of initialSlots) {
    map[`${slot.functionId}:${slot.vocalGender}`] = slot.requiredCount;
  }
  return map;
}

export function slotMapToInputs(
  functions: WorshipFunctionDto[],
  slotMap: Record<string, number>,
): WorshipSlotInput[] {
  const result: WorshipSlotInput[] = [];
  for (const fn of functions) {
    if (fn.category === WorshipFunctionCategory.VOCAL) {
      for (const gender of [
        WorshipSlotGender.MALE,
        WorshipSlotGender.FEMALE,
        WorshipSlotGender.ANY,
      ]) {
        const count = slotMap[`${fn.id}:${gender}`] ?? 0;
        if (count > 0) {
          result.push({ functionId: fn.id, vocalGender: gender, requiredCount: count });
        }
      }
    } else {
      const count = slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0;
      if (count > 0) {
        result.push({
          functionId: fn.id,
          vocalGender: WorshipSlotGender.ANY,
          requiredCount: count,
        });
      }
    }
  }
  return result;
}

export interface FormationSummary {
  totalPeople: number;
  ministerCount: number;
  vocalCount: number;
  nonVocalCount: number;
}

export function calculateFormationSummary(
  functions: WorshipFunctionDto[],
  slotMap: Record<string, number>,
): FormationSummary {
  let ministerCount = 0;
  let vocalCount = 0;
  let nonVocalCount = 0;

  for (const fn of functions) {
    if (fn.category === WorshipFunctionCategory.VOCAL) {
      vocalCount +=
        (slotMap[`${fn.id}:${WorshipSlotGender.MALE}`] ?? 0) +
        (slotMap[`${fn.id}:${WorshipSlotGender.FEMALE}`] ?? 0) +
        (slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0);
    } else if (fn.category === WorshipFunctionCategory.MINISTER) {
      ministerCount += slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0;
    } else {
      nonVocalCount += slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0;
    }
  }

  return {
    totalPeople: nonVocalCount + Math.max(ministerCount, vocalCount),
    ministerCount,
    vocalCount,
    nonVocalCount,
  };
}

export function getWeekdayDatesInMonth(year: number, month: number, weekday: number): string[] {
  if (month < 1 || month > 12 || year < 2020 || year > 2100) {
    return [];
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dates: string[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() === weekday) {
      dates.push(`${year}-${mm}-${String(day).padStart(2, '0')}`);
    }
  }

  return dates;
}

export function formatShortDayMonth(isoDate: string): string {
  const [, mStr, dStr] = isoDate.split('-');
  if (!mStr || !dStr) {
    return isoDate;
  }
  return `${dStr}/${mStr}`;
}

export const SCHEDULE_STATUS_LABELS: Record<WorshipScheduleStatus, string> = {
  [WorshipScheduleStatus.COLLECTING]: 'Em coleta',
  [WorshipScheduleStatus.PUBLISHED]: 'Publicada',
};

export const SCHEDULE_STATUS_BADGE_VARIANT: Record<WorshipScheduleStatus, 'warning' | 'primary'> = {
  [WorshipScheduleStatus.COLLECTING]: 'warning',
  [WorshipScheduleStatus.PUBLISHED]: 'primary',
};

export const SLOT_GENDER_LABELS: Record<WorshipSlotGender, string> = {
  [WorshipSlotGender.ANY]: 'Indiferente',
  [WorshipSlotGender.MALE]: 'Masculino',
  [WorshipSlotGender.FEMALE]: 'Feminino',
};

export const CONSTRAINT_TYPE_LABELS: Record<WorshipConstraintType, string> = {
  [WorshipConstraintType.UNAVAILABLE_SERVICE]: 'Não posso / evitar culto',
  [WorshipConstraintType.MAX_SERVICES_PER_MONTH]: 'Limite de cultos no mês',
  [WorshipConstraintType.PAIR_WITH_MEMBER]: 'Vínculo com colega',
};

export const CONSTRAINT_SEVERITY_LABELS: Record<WorshipConstraintSeverity, string> = {
  [WorshipConstraintSeverity.HARD]: 'Obrigatória',
  [WorshipConstraintSeverity.SOFT]: 'Preferência',
};

export const PAIR_MODE_LABELS: Record<WorshipPairMode, string> = {
  [WorshipPairMode.SYMMETRIC]: 'Sempre juntos',
  [WorshipPairMode.DEPENDENCY]: 'Só vou se X for',
};

export const MONTH_NAMES_PT_BR = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const WEEKDAY_NAMES_PT_BR = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

const WEEKDAY_SHORT_PT_BR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export function formatMonthYearPtBr(year: number, month: number): string {
  const label = MONTH_NAMES_PT_BR[month - 1] ?? String(month);
  return `${label}/${year}`;
}

export function formatServiceDatePtBr(serviceDate: string): string {
  const [yStr, mStr, dStr] = serviceDate.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const weekday = WEEKDAY_SHORT_PT_BR[utc.getUTCDay()] ?? '';
  return `${weekday}, ${dStr}/${mStr}`;
}

export function formatDeadlinePtBr(isoString: string, timezone = 'America/Sao_Paulo'): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(date);
}

export function isoToLocalDateTimeInput(isoString: string | null): string {
  if (!isoString) {
    return '';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localDateTimeInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

export function describeConstraintPtBr(constraint: WorshipConstraintDto): string {
  if (constraint.type === WorshipConstraintType.UNAVAILABLE_SERVICE) {
    if (constraint.serviceTitle && constraint.serviceDate) {
      return `${constraint.serviceTitle} (${formatServiceDatePtBr(constraint.serviceDate)} às ${constraint.startTime ?? ''})`;
    }
    return 'Culto específico';
  }
  if (constraint.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH) {
    return `Máximo de ${constraint.maxServices ?? 0} ${constraint.maxServices === 1 ? 'culto' : 'cultos'} no mês`;
  }
  const modeLabel = constraint.pairMode ? PAIR_MODE_LABELS[constraint.pairMode] : 'Vínculo';
  return `${modeLabel}: ${constraint.targetMemberName ?? 'colega'}`;
}

export function getSchedulingErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Não foi possível concluir a operação nas escalas. Tente novamente.';
}
