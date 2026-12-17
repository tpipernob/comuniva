import {
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSlotGender,
  type WorshipConstraintDto,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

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
