import {
  WorshipKeySuggestionSource,
  WorshipSongRepetitionDirection,
  type WorshipSongRepetitionDto,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

const WEEKDAY_NAMES_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

const MONTH_NAMES_PT_BR = [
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

export function formatRepertoireMonthYearPtBr(year: number, month: number): string {
  const name = MONTH_NAMES_PT_BR[month - 1] ?? String(month);
  return `${name}/${year}`;
}

export function formatRepertoireServiceDatePtBr(serviceDate: string): string {
  const [yearStr, monthStr, dayStr] = serviceDate.split('-');
  const utcDate = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr)));
  const weekday = WEEKDAY_NAMES_SHORT_PT[utcDate.getUTCDay()] ?? '';
  return `${weekday}, ${dayStr}/${monthStr}`;
}

export function formatKeySuggestionSourcePtBr(
  source: WorshipKeySuggestionSource,
  ministerName?: string | null,
): string | null {
  if (source === WorshipKeySuggestionSource.MINISTER_MEMORY) {
    return ministerName ? `Tom habitual de ${ministerName}` : 'Tom habitual do ministro';
  }
  if (source === WorshipKeySuggestionSource.SONG_DEFAULT) {
    return 'Tom padrão da música';
  }
  if (source === WorshipKeySuggestionSource.FREQUENT_KEY) {
    return 'Tom frequente da equipe';
  }
  return null;
}

export function formatRepetitionAlertPtBr(repetition: WorshipSongRepetitionDto): string {
  const shortDate = repetition.serviceDate.split('-').slice(1).reverse().join('/');
  if (repetition.direction === WorshipSongRepetitionDirection.SAME_DAY) {
    return `Também no mesmo dia — ${repetition.serviceTitle} (${shortDate} ${repetition.startTime})`;
  }
  if (repetition.direction === WorshipSongRepetitionDirection.PAST) {
    const days = Math.abs(repetition.daysDiff);
    return `Tocada há ${days} ${days === 1 ? 'dia' : 'dias'} — ${repetition.serviceTitle} (${shortDate})`;
  }
  return `Prevista em ${repetition.daysDiff} ${repetition.daysDiff === 1 ? 'dia' : 'dias'} — ${repetition.serviceTitle} (${shortDate})`;
}

export function getRepertoireErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
