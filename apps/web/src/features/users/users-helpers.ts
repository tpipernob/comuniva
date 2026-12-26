import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  type ChurchAccessAuditLogDto,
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
      'Autoatendimento (/profile, filhos e parentescos) e acesso apenas aos ministérios em que servir.',
  },
  {
    value: ChurchRole.LEADER,
    label: 'Líder',
    description:
      'Gerencia pessoas, famílias, dados da igreja e tem gestão em todos os ministérios.',
  },
  {
    value: ChurchRole.ADMIN,
    label: 'Administrador',
    description:
      'Controle total, incluindo acessos de usuários, privacidade do telão Infantil e pontes Holyrics.',
  },
];

export const CHURCH_ROLE_BADGE_VARIANT: Record<ChurchRole, 'primary' | 'warning' | 'secondary'> = {
  [ChurchRole.ADMIN]: 'primary',
  [ChurchRole.LEADER]: 'warning',
  [ChurchRole.MEMBER]: 'secondary',
};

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
  [ChurchAccessAuditAction.ROLE_CHANGED]: 'Papel alterado',
  [ChurchAccessAuditAction.DEACTIVATED]: 'Conta desativada',
  [ChurchAccessAuditAction.REACTIVATED]: 'Conta reativada',
  [ChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED]: 'Pré-cadastro cancelado',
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

export function formatRoleTransition(log: ChurchAccessAuditLogDto): string | null {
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
    case ChurchRole.LEADER:
      return 'Líder';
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
