import {
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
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

export function formatKidsTime(isoDateTime: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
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

export function playAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context restrictions when browser blocks autoplay.
  }
}
