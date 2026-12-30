import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  MINISTRY_CODE_LABELS,
  MinistryCode,
  UserMinistryFilter,
  formatMinistryRoleLabel,
  type ChurchAccessAuditLogDto,
  type UserMinistrySummaryDto,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const CHURCH_ROLE_OPTIONS: ReadonlyArray<{
  value: ChurchRole;
  label: string;
  description: string;
}> = [
  {
    value: ChurchRole.MEMBER,
    label: 'Membro',
    description:
      'Acesso ao Meu Perfil e aos menus dos ministérios em que participa ou lidera (Louvor / Infantil).',
  },
  {
    value: ChurchRole.ADMIN,
    label: 'Administrador',
    description:
      'Controle total da igreja: Pessoas, Acessos, nomeação de líderes de ministério, privacidade do telão e Holyrics.',
  },
];

export const CHURCH_ROLE_BADGE_VARIANT: Record<ChurchRole, 'primary' | 'secondary'> = {
  [ChurchRole.ADMIN]: 'primary',
  [ChurchRole.MEMBER]: 'secondary',
};

export const MINISTRY_FILTER_OPTIONS: ReadonlyArray<{
  value: UserMinistryFilter;
  label: string;
}> = [
  { value: UserMinistryFilter.WORSHIP, label: 'Louvor' },
  { value: UserMinistryFilter.KIDS, label: 'Infantil' },
  { value: UserMinistryFilter.MINISTRY_LEADER, label: 'Líderes de ministério' },
  { value: UserMinistryFilter.ANY, label: 'Participa de algum' },
  { value: UserMinistryFilter.NONE, label: 'Sem ministério' },
];

export const CHURCH_USER_STATUS_LABELS: Record<ChurchUserAccessStatus, string> = {
  [ChurchUserAccessStatus.ACTIVE]: 'Ativo',
  [ChurchUserAccessStatus.PENDING_FIRST_LOGIN]: 'Aguardando 1º acesso',
  [ChurchUserAccessStatus.INACTIVE]: 'Desativado',
};

export const CHURCH_USER_STATUS_BADGE_VARIANT: Record<
  ChurchUserAccessStatus,
  'success' | 'warning' | 'danger'
> = {
  [ChurchUserAccessStatus.ACTIVE]: 'success',
  [ChurchUserAccessStatus.PENDING_FIRST_LOGIN]: 'warning',
  [ChurchUserAccessStatus.INACTIVE]: 'danger',
};

export const AUDIT_ACTION_LABELS: Record<ChurchAccessAuditAction, string> = {
  [ChurchAccessAuditAction.PRE_REGISTERED]: 'Pré-cadastro criado',
  [ChurchAccessAuditAction.ROLE_CHANGED]: 'Papel global alterado',
  [ChurchAccessAuditAction.DEACTIVATED]: 'Conta desativada',
  [ChurchAccessAuditAction.REACTIVATED]: 'Conta reativada',
  [ChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED]: 'Pré-cadastro cancelado',
  [ChurchAccessAuditAction.MINISTRY_ASSIGNED]: 'Vínculo em ministério',
  [ChurchAccessAuditAction.MINISTRY_ROLE_CHANGED]: 'Papel no ministério alterado',
  [ChurchAccessAuditAction.MINISTRY_REMOVED]: 'Removido do ministério',
  [ChurchAccessAuditAction.PERSON_MERGED]: 'Cadastro mesclado',
};

export const AUDIT_ACTION_BADGE_VARIANT: Record<
  ChurchAccessAuditAction,
  'primary' | 'warning' | 'success' | 'danger' | 'secondary'
> = {
  [ChurchAccessAuditAction.PRE_REGISTERED]: 'primary',
  [ChurchAccessAuditAction.ROLE_CHANGED]: 'warning',
  [ChurchAccessAuditAction.DEACTIVATED]: 'danger',
  [ChurchAccessAuditAction.REACTIVATED]: 'success',
  [ChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED]: 'secondary',
  [ChurchAccessAuditAction.MINISTRY_ASSIGNED]: 'success',
  [ChurchAccessAuditAction.MINISTRY_ROLE_CHANGED]: 'warning',
  [ChurchAccessAuditAction.MINISTRY_REMOVED]: 'danger',
  [ChurchAccessAuditAction.PERSON_MERGED]: 'primary',
};

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatAuditDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return dateTimeFormatter.format(date);
}

export function isMinistryLeaderRole(role: string): boolean {
  return role === 'LEADER';
}

export function formatUserMinistryBadgeLabel(membership: UserMinistrySummaryDto): string {
  return `${MINISTRY_CODE_LABELS[membership.ministry]} · ${formatMinistryRoleLabel(membership.ministry, membership.role)}`;
}

export function formatRoleTransition(log: ChurchAccessAuditLogDto): string | null {
  if (log.ministry) {
    const ministryLabel = MINISTRY_CODE_LABELS[log.ministry] ?? log.ministry;
    if (log.previousMinistryRole && log.newMinistryRole) {
      return `${ministryLabel}: ${formatMinistryRoleLabel(log.ministry, log.previousMinistryRole)} → ${formatMinistryRoleLabel(log.ministry, log.newMinistryRole)}`;
    }
    if (!log.previousMinistryRole && log.newMinistryRole) {
      return `${ministryLabel}: ${formatMinistryRoleLabel(log.ministry, log.newMinistryRole)}`;
    }
    if (log.previousMinistryRole && !log.newMinistryRole) {
      return `${ministryLabel}: era ${formatMinistryRoleLabel(log.ministry, log.previousMinistryRole)}`;
    }
    return ministryLabel;
  }

  if (log.previousRole && log.newRole) {
    return `${formatShortRole(log.previousRole)} → ${formatShortRole(log.newRole)}`;
  }
  if (!log.previousRole && log.newRole) {
    return `Papel inicial: ${formatShortRole(log.newRole)}`;
  }
  if (log.previousRole && !log.newRole) {
    return `Era: ${formatShortRole(log.previousRole)}`;
  }
  return null;
}

function formatShortRole(role: ChurchRole): string {
  switch (role) {
    case ChurchRole.ADMIN:
      return 'Administrador';
    case ChurchRole.MEMBER:
      return 'Membro';
  }
}

export function getUsersErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function findMinistryRole(
  ministries: ReadonlyArray<{ ministry: MinistryCode; role: string }>,
  ministry: MinistryCode,
): string | null {
  return ministries.find((item) => item.ministry === ministry)?.role ?? null;
}
