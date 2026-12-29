import {
  KidsAnnualScheduleStatus,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  type KidsRotationTeamMemberDto,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const KIDS_SCHEDULE_STATUS_LABELS: Record<KidsAnnualScheduleStatus, string> = {
  [KidsAnnualScheduleStatus.DRAFT]: 'Rascunho',
  [KidsAnnualScheduleStatus.PUBLISHED]: 'Publicada',
};

export const KIDS_MATERIAL_STATUS_LABELS: Record<KidsLessonMaterialStatus, string> = {
  [KidsLessonMaterialStatus.PENDING]: 'Pendente',
  [KidsLessonMaterialStatus.DELIVERED]: 'Entregue',
};

export const KIDS_OCCURRENCE_STATUS_LABELS: Record<KidsRotationOccurrenceStatus, string> = {
  [KidsRotationOccurrenceStatus.SCHEDULED]: 'Escalada',
  [KidsRotationOccurrenceStatus.NO_KIDS]: 'Sem infantil',
};

export const KIDS_MONTH_NAMES_PT_BR = [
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

export const KIDS_WEEKDAY_INITIALS_PT_BR = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

export const KIDS_WEEKDAY_NAMES_PT_BR = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
] as const;

export type KidsLessonPeriodPreset = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'S1' | 'S2' | 'ALL';

export const KIDS_PERIOD_PRESET_LABELS: Record<KidsLessonPeriodPreset, string> = {
  Q1: 'Jan–Mar',
  Q2: 'Abr–Jun',
  Q3: 'Jul–Set',
  Q4: 'Out–Dez',
  S1: '1º Semestre',
  S2: '2º Semestre',
  ALL: 'Ano todo',
};

export function getKidsPeriodDateRange(
  year: number,
  preset: KidsLessonPeriodPreset,
): { startDate: string; endDate: string; label: string } {
  switch (preset) {
    case 'Q1':
      return { startDate: `${year}-01-01`, endDate: `${year}-03-31`, label: `Jan–Mar/${year}` };
    case 'Q2':
      return { startDate: `${year}-04-01`, endDate: `${year}-06-30`, label: `Abr–Jun/${year}` };
    case 'Q3':
      return { startDate: `${year}-07-01`, endDate: `${year}-09-30`, label: `Jul–Set/${year}` };
    case 'Q4':
      return { startDate: `${year}-10-01`, endDate: `${year}-12-31`, label: `Out–Dez/${year}` };
    case 'S1':
      return { startDate: `${year}-01-01`, endDate: `${year}-06-30`, label: `1º Sem/${year}` };
    case 'S2':
      return { startDate: `${year}-07-01`, endDate: `${year}-12-31`, label: `2º Sem/${year}` };
    case 'ALL':
    default:
      return { startDate: `${year}-01-01`, endDate: `${year}-12-31`, label: `${year}` };
  }
}

export function formatKidsScheduleShortDate(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

export function formatKidsScheduleFullDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export function getMemberShortName(
  member: Pick<KidsRotationTeamMemberDto, 'displayName' | 'fullName'>,
): string {
  return member.displayName?.trim() || member.fullName.split(' ')[0] || member.fullName;
}

export function getKidsSchedulingErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function getCurrentQuarterPreset(): KidsLessonPeriodPreset {
  const month = new Date().getMonth();
  if (month <= 2) return 'Q1';
  if (month <= 5) return 'Q2';
  if (month <= 8) return 'Q3';
  return 'Q4';
}

export function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#111827' : '#FFFFFF';
}
