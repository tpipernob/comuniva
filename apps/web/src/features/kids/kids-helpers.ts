import {
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsRoomCheckinMode,
  KidsSessionCloseReason,
  KidsSessionStatus,
  KidsTeamRole,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const KIDS_TEAM_ROLE_LABELS: Record<KidsTeamRole, string> = {
  [KidsTeamRole.LEADER]: 'Líder',
  [KidsTeamRole.VOLUNTEER]: 'Voluntário(a)',
  [KidsTeamRole.MEDIA]: 'Mídia / Telão',
};

export const KIDS_ALERT_DISPLAY_MODE_LABELS: Record<KidsAlertDisplayMode, string> = {
  [KidsAlertDisplayMode.CODE_ONLY]: 'Somente código + sala (mais privacidade)',
  [KidsAlertDisplayMode.CODE_AND_FIRST_NAME]: 'Código + primeiro nome + sala',
};

export const KIDS_ROOM_CHECKIN_MODE_LABELS: Record<KidsRoomCheckinMode, string> = {
  [KidsRoomCheckinMode.PICKUP_CODE]: 'Com código',
  [KidsRoomCheckinMode.ATTENDANCE]: 'Chamada',
};

export const KIDS_ALERT_REASON_LABELS: Record<KidsAlertReason, string> = {
  [KidsAlertReason.CRYING]: 'Choro / Saudade',
  [KidsAlertReason.DIAPER_BATHROOM]: 'Fralda / Banheiro',
  [KidsAlertReason.FEEDING]: 'Alimentação',
  [KidsAlertReason.HEALTH_URGENT]: 'Saúde / Urgência',
  [KidsAlertReason.OTHER]: 'Outro',
};

export const KIDS_ALERT_STATUS_LABELS: Record<KidsAlertStatus, string> = {
  [KidsAlertStatus.PENDING]: 'Pendente',
  [KidsAlertStatus.DISPLAYED]: 'Exibido',
  [KidsAlertStatus.RESOLVED]: 'Atendido',
  [KidsAlertStatus.CANCELLED]: 'Cancelado',
};

export const KIDS_CHECKIN_STATUS_LABELS: Record<KidsCheckinStatus, string> = {
  [KidsCheckinStatus.CHECKED_IN]: 'Presente',
  [KidsCheckinStatus.CHECKED_OUT]: 'Retirada',
  [KidsCheckinStatus.CANCELLED]: 'Cancelado',
};

export const KIDS_SESSION_STATUS_LABELS: Record<KidsSessionStatus, string> = {
  [KidsSessionStatus.OPEN]: 'Aberto',
  [KidsSessionStatus.CLOSED]: 'Encerrado',
};

export const KIDS_SESSION_CLOSE_REASON_LABELS: Record<KidsSessionCloseReason, string> = {
  [KidsSessionCloseReason.MANUAL]: 'Encerrado manualmente',
  [KidsSessionCloseReason.AUTO_ON_TIME]: 'Encerrado automaticamente',
  [KidsSessionCloseReason.AUTO_AFTER_LAST_CHECKOUT]: 'Encerrado após última retirada',
  [KidsSessionCloseReason.AUTO_SAFETY_CAP]: 'Encerrado pelo teto de segurança',
};

export const KIDS_WEEKDAY_LABELS: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado',
};

export const KIDS_WEEKDAY_SHORT_LABELS: Record<number, string> = {
  0: 'Dom',
  1: 'Seg',
  2: 'Ter',
  3: 'Qua',
  4: 'Qui',
  5: 'Sex',
  6: 'Sáb',
};

export function formatKidsTime(isoDateTime: string, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      ...(timeZone ? { timeZone } : {}),
    }).format(new Date(isoDateTime));
  } catch {
    return '';
  }
}

export function formatKidsDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getKidsErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function getKidsConflictDetails(error: unknown): Record<string, unknown> | null {
  if (error instanceof ApiClientError && error.details && typeof error.details === 'object') {
    return error.details as Record<string, unknown>;
  }
  return null;
}

export function buildGuardianCallUrl(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8) {
    return null;
  }
  if (trimmed.startsWith('+')) {
    return `tel:+${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return `tel:+${digits}`;
  }
  return `tel:${digits}`;
}

export function buildGuardianWhatsAppUrl(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 10) {
    return null;
  }
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return `https://wa.me/${digits}`;
}

export function formatChildAgeLabel(ageYears: number): string {
  if (ageYears <= 0) {
    return '< 1 ano';
  }
  if (ageYears === 1) {
    return '1 ano';
  }
  return `${ageYears} anos`;
}
