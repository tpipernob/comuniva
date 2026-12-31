import { APP_BRAND, ChurchRole, type ChurchUserDto } from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CHURCH_ROLE_LABELS } from '@/features/auth/auth-helpers';
import { CHURCH_ROLE_BADGE_VARIANT, CHURCH_ROLE_OPTIONS } from './users-helpers';

export type UserAccessPendingAction =
  | { type: 'role'; user: ChurchUserDto; nextRole: ChurchRole }
  | { type: 'deactivate'; user: ChurchUserDto }
  | { type: 'reactivate'; user: ChurchUserDto }
  | { type: 'cancel-pre-registration'; user: ChurchUserDto };

export interface UserAccessActionSheetProps {
  action: UserAccessPendingAction | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (action: UserAccessPendingAction) => void;
}

export function UserAccessActionSheet({
  action,
  isSubmitting,
  errorMessage,
  onClose,
  onConfirm,
}: UserAccessActionSheetProps) {
  const [selectedRole, setSelectedRole] = useState<ChurchRole>(ChurchRole.MEMBER);

  useEffect(() => {
    if (action?.type === 'role') {
      setSelectedRole(action.nextRole);
    }
  }, [action]);

  useEffect(() => {
    if (!action) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [action, onClose]);

  if (!action) {
    return null;
  }

  const title =
    action.type === 'role'
      ? 'Confirmar alteração de papel'
      : action.type === 'deactivate'
        ? 'Desativar conta de acesso'
        : action.type === 'reactivate'
          ? 'Reativar conta de acesso'
          : 'Cancelar pré-cadastro';

  const confirmLabel =
    action.type === 'role'
      ? 'Salvar papel'
      : action.type === 'deactivate'
        ? 'Desativar conta'
        : action.type === 'reactivate'
          ? 'Reativar conta'
          : 'Cancelar pré-cadastro';

  const confirmVariant =
    action.type === 'deactivate' || action.type === 'cancel-pre-registration'
      ? 'destructive'
      : 'primary';

  const roleOption =
    action.type === 'role'
      ? CHURCH_ROLE_OPTIONS.find((item) => item.value === selectedRole)
      : undefined;

  const isRoleUnchanged = action.type === 'role' && selectedRole === action.user.role;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-access-action-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="user-access-action-title" className="text-lg font-semibold text-ink">
              {title}
            </h2>
            <p className="mt-1 break-words text-sm text-muted">
              {action.user.name} · {action.user.email}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Fechar confirmação"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="space-y-4">
          {errorMessage ? (
            <Alert variant="danger" title="Não foi possível concluir">
              {errorMessage}
            </Alert>
          ) : null}

          {action.type === 'role' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
                <span className="text-muted">Atual:</span>
                <Badge variant={CHURCH_ROLE_BADGE_VARIANT[action.user.role]}>
                  {CHURCH_ROLE_LABELS[action.user.role]}
                </Badge>
                <span className="text-muted">→</span>
                <Badge variant={CHURCH_ROLE_BADGE_VARIANT[selectedRole]}>
                  {CHURCH_ROLE_LABELS[selectedRole]}
                </Badge>
              </div>
              {roleOption ? (
                <p className="rounded-lg border border-border bg-surface-muted/50 p-3 text-xs text-muted">
                  {roleOption.description}
                </p>
              ) : null}
              {selectedRole === ChurchRole.ADMIN ? (
                <Alert variant="warning" title="Atenção: acesso administrativo">
                  Administradores podem promover ou desativar outros usuários, editar a privacidade
                  do telão Infantil e gerenciar pontes Holyrics.
                </Alert>
              ) : null}
            </div>
          ) : null}

          {action.type === 'deactivate' ? (
            <Alert variant="warning" title="O que vai acontecer">
              <ul className="list-disc space-y-1 pl-4 text-xs">
                <li>O acesso à API será bloqueado imediatamente (sem esperar o login expirar).</li>
                <li>
                  O papel global será rebaixado automaticamente para <strong>Membro</strong> para
                  evitar restaurar privilégios por engano no futuro.
                </li>
                <li>
                  O cadastro de pessoa em <strong>Pessoas</strong> e o histórico permanecem
                  intactos.
                </li>
              </ul>
            </Alert>
          ) : null}

          {action.type === 'reactivate' ? (
            <Alert variant="neutral" title="Reativação segura">
              A conta voltará a conseguir entrar no {APP_BRAND.name} com o papel atual (
              <strong>{CHURCH_ROLE_LABELS[action.user.role]}</strong>). Se precisar elevar o papel,
              altere após reativar.
            </Alert>
          ) : null}

          {action.type === 'cancel-pre-registration' ? (
            <Alert variant="warning" title="Exclusão de pré-cadastro pendente">
              Como esta conta ainda não realizou o primeiro acesso, o pré-cadastro será removido. Um
              registro ficará salvo no histórico de auditoria.
            </Alert>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Voltar
            </Button>
            <Button
              type="button"
              variant={confirmVariant}
              disabled={isSubmitting || isRoleUnchanged}
              onClick={() => {
                if (action.type === 'role') {
                  onConfirm({ ...action, nextRole: selectedRole });
                  return;
                }
                onConfirm(action);
              }}
            >
              {isSubmitting ? 'Salvando...' : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
