import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  MinistryCode,
  UserMinistryFilter,
  type ChurchUserDto,
  type KidsMinistryRole,
  type WorshipMinistryRole,
} from '@comuniva/shared';
import {
  HandHeart,
  History,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users as UsersIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { CHURCH_ROLE_LABELS, getUserInitials } from '@/features/auth/auth-helpers';
import { MinistryMembershipSheet } from './ministry-membership-sheet';
import { PreRegisterUserSheet } from './pre-register-user-sheet';
import { UserAccessActionSheet, type UserAccessPendingAction } from './user-access-action-sheet';
import {
  AUDIT_ACTION_BADGE_VARIANT,
  AUDIT_ACTION_LABELS,
  CHURCH_ROLE_BADGE_VARIANT,
  CHURCH_USER_STATUS_BADGE_VARIANT,
  CHURCH_USER_STATUS_LABELS,
  MINISTRY_FILTER_OPTIONS,
  findMinistryRole,
  formatAuditDateTime,
  formatRoleTransition,
  formatUserMinistryBadgeLabel,
  getUsersErrorMessage,
  isMinistryLeaderRole,
} from './users-helpers';
import {
  useCancelPreRegisteredChurchUserMutation,
  useChurchAccessAuditLogsQuery,
  useChurchUsersQuery,
  useUpdateChurchUserMinistriesMutation,
  useUpdateChurchUserRoleMutation,
  useUpdateChurchUserStatusMutation,
} from './users-hooks';

type UsersPageTab = 'accounts' | 'audit';

const PAGE_SIZE = 20;

export function UsersPage() {
  const { user: currentUser, church, role: currentRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = currentRole === ChurchRole.ADMIN;

  const [activeTab, setActiveTab] = useState<UsersPageTab>('accounts');
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') ?? '');
  const [roleFilter, setRoleFilter] = useState<ChurchRole | ''>('');
  const [ministryFilter, setMinistryFilter] = useState<UserMinistryFilter | ''>('');
  const [statusFilter, setStatusFilter] = useState<ChurchUserAccessStatus | ''>('');
  const [page, setPage] = useState(1);

  const [auditActionFilter, setAuditActionFilter] = useState<ChurchAccessAuditAction | ''>('');
  const [auditPage, setAuditPage] = useState(1);

  const [isPreRegisterOpen, setIsPreRegisterOpen] = useState(false);
  const [preRegisterInitialName, setPreRegisterInitialName] = useState('');
  const [preRegisterInitialEmail, setPreRegisterInitialEmail] = useState('');

  const [pendingAction, setPendingAction] = useState<UserAccessPendingAction | null>(null);
  const [ministryTarget, setMinistryTarget] = useState<ChurchUserDto | null>(null);
  const [ministryError, setMinistryError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    const actionParam = searchParams.get('action');
    const searchParam = searchParams.get('search');

    if (searchParam !== null && searchParam !== searchInput) {
      setSearchInput(searchParam);
      setPage(1);
    }

    if (actionParam === 'pre-register') {
      setPreRegisterInitialName(searchParams.get('name') ?? '');
      setPreRegisterInitialEmail(searchParams.get('email') ?? '');
      setIsPreRegisterOpen(true);

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('action');
      nextParams.delete('name');
      nextParams.delete('email');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, isAdmin]);

  const usersQuery = useChurchUsersQuery(
    {
      page,
      pageSize: PAGE_SIZE,
      search: searchInput.trim() || undefined,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      ministry: ministryFilter || undefined,
    },
    isAdmin,
  );

  const auditLogsQuery = useChurchAccessAuditLogsQuery(
    {
      page: auditPage,
      pageSize: PAGE_SIZE,
      action: auditActionFilter || undefined,
    },
    isAdmin && activeTab === 'audit',
  );

  const updateRoleMutation = useUpdateChurchUserRoleMutation();
  const updateStatusMutation = useUpdateChurchUserStatusMutation();
  const updateMinistriesMutation = useUpdateChurchUserMinistriesMutation();
  const cancelPreRegMutation = useCancelPreRegisteredChurchUserMutation();

  const isActionSubmitting =
    updateRoleMutation.isPending ||
    updateStatusMutation.isPending ||
    cancelPreRegMutation.isPending;

  if (!isAdmin) {
    return (
      <AppShell>
        <PageHeader subtitle={church?.name ?? 'Igreja'} title="Acessos" />
        <Alert variant="warning" title="Área restrita a administradores">
          Somente administradores da igreja podem visualizar contas, gerenciar ministérios ou
          consultar o histórico de auditoria.
        </Alert>
        <div>
          <Link to="/" className={buttonVariants({ variant: 'outline' })}>
            Voltar para o início
          </Link>
        </div>
      </AppShell>
    );
  }

  const summary = usersQuery.data?.summary;
  const usersList = usersQuery.data?.data ?? [];
  const pagination = usersQuery.data?.pagination;
  const activeAdminsCount = summary?.activeAdmins ?? 0;

  const auditLogs = auditLogsQuery.data?.data ?? [];
  const auditPagination = auditLogsQuery.data?.pagination;

  async function handleConfirmAction(action: UserAccessPendingAction) {
    setActionError(null);
    setFeedbackMessage(null);

    try {
      if (action.type === 'role') {
        await updateRoleMutation.mutateAsync({
          userId: action.user.id,
          input: { role: action.nextRole },
        });
        setFeedbackMessage(
          `Papel global de ${action.user.name} atualizado para ${CHURCH_ROLE_LABELS[action.nextRole]}.`,
        );
      } else if (action.type === 'deactivate') {
        await updateStatusMutation.mutateAsync({
          userId: action.user.id,
          input: { isActive: false },
        });
        setFeedbackMessage(`Conta de ${action.user.name} desativada e papel ajustado para Membro.`);
      } else if (action.type === 'reactivate') {
        await updateStatusMutation.mutateAsync({
          userId: action.user.id,
          input: { isActive: true },
        });
        setFeedbackMessage(`Conta de ${action.user.name} reativada com sucesso.`);
      } else {
        await cancelPreRegMutation.mutateAsync(action.user.id);
        setFeedbackMessage(`Pré-cadastro de ${action.user.email} cancelado.`);
      }
      setPendingAction(null);
    } catch (error) {
      setActionError(getUsersErrorMessage(error, 'Não foi possível concluir a ação.'));
    }
  }

  async function handleSaveMinistries(value: {
    worshipRole: WorshipMinistryRole | null;
    kidsRole: KidsMinistryRole | null;
  }) {
    if (!ministryTarget) {
      return;
    }

    setMinistryError(null);
    setFeedbackMessage(null);

    try {
      await updateMinistriesMutation.mutateAsync({
        userId: ministryTarget.id,
        input: value,
      });
      setFeedbackMessage(`Ministérios de ${ministryTarget.name} atualizados com sucesso.`);
      setMinistryTarget(null);
    } catch (error) {
      setMinistryError(getUsersErrorMessage(error, 'Não foi possível atualizar os ministérios.'));
    }
  }

  function isLastActiveAdmin(target: ChurchUserDto): boolean {
    return target.isActive && target.role === ChurchRole.ADMIN && activeAdminsCount <= 1;
  }

  return (
    <AppShell>
      <PageHeader
        subtitle={church?.name ?? 'Igreja'}
        title="Acessos"
        action={
          <Button
            type="button"
            onClick={() => {
              setPreRegisterInitialName('');
              setPreRegisterInitialEmail('');
              setIsPreRegisterOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Liberar acesso</span>
          </Button>
        }
      />

      {feedbackMessage ? (
        <Alert variant="success" title="Alteração registrada">
          {feedbackMessage}
        </Alert>
      ) : null}

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Administradores ativos</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary ? summary.activeAdmins : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Líderes de ministério</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary ? summary.ministryLeaders : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Aguardando 1º acesso</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary ? summary.pendingFirstLogin : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Desativados</p>
          <p className="mt-1 font-display text-2xl font-semibold text-ink">
            {summary ? summary.inactiveUsers : '—'}
          </p>
        </Card>
      </div>

      <SegmentedTabs<UsersPageTab>
        ariaLabel="Seções de gestão de acessos"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'accounts', label: 'Contas' },
          { id: 'audit', label: 'Histórico' },
        ]}
      />

      {activeTab === 'accounts' ? (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchInput}
                  onChange={(event) => {
                    setSearchInput(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar por nome ou e-mail..."
                  aria-label="Buscar contas por nome ou e-mail"
                  className="pl-9"
                />
              </div>

              <select
                aria-label="Filtrar por papel global"
                value={roleFilter}
                onChange={(event) => {
                  setRoleFilter(event.target.value as ChurchRole | '');
                  setPage(1);
                }}
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">Todos os papéis</option>
                <option value={ChurchRole.ADMIN}>Administrador</option>
                <option value={ChurchRole.MEMBER}>Membro</option>
              </select>

              <select
                aria-label="Filtrar por ministério"
                value={ministryFilter}
                onChange={(event) => {
                  setMinistryFilter(event.target.value as UserMinistryFilter | '');
                  setPage(1);
                }}
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">Todos os ministérios</option>
                {MINISTRY_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as ChurchUserAccessStatus | '');
                  setPage(1);
                }}
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">Todos os status</option>
                <option value={ChurchUserAccessStatus.ACTIVE}>Ativo</option>
                <option value={ChurchUserAccessStatus.PENDING_FIRST_LOGIN}>
                  Aguardando 1º acesso
                </option>
                <option value={ChurchUserAccessStatus.INACTIVE}>Desativado</option>
              </select>
            </div>
          </Card>

          {usersQuery.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : null}

          {usersQuery.isError ? (
            <Alert variant="danger" title="Erro ao carregar contas">
              {getUsersErrorMessage(
                usersQuery.error,
                'Não foi possível carregar as contas de acesso.',
              )}
            </Alert>
          ) : null}

          {!usersQuery.isPending && !usersQuery.isError && usersList.length === 0 ? (
            <Card className="p-8 text-center">
              <UsersIcon className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-ink">Nenhuma conta encontrada</p>
              <p className="mt-1 text-xs text-muted">
                Ajuste os filtros ou libere um novo acesso por e-mail.
              </p>
            </Card>
          ) : null}

          <div className="space-y-3">
            {usersList.map((account) => {
              const isSelf = account.id === currentUser?.id;
              const isProtectedLastAdmin = isLastActiveAdmin(account);
              const lockReason = isSelf
                ? 'Você não pode alterar o próprio papel global ou desativar a própria conta.'
                : isProtectedLastAdmin
                  ? 'A igreja precisa manter pelo menos um administrador ativo.'
                  : null;

              return (
                <Card key={account.id} className="p-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      {account.avatarUrl ? (
                        <img
                          src={account.avatarUrl}
                          alt={`Foto de ${account.name}`}
                          width={40}
                          height={40}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 shrink-0 rounded-full border border-border object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary"
                        >
                          {getUserInitials(account.name)}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-ink">{account.name}</p>
                          {isSelf ? <Badge variant="outline">Você</Badge> : null}
                          <Badge variant={CHURCH_ROLE_BADGE_VARIANT[account.role]}>
                            {CHURCH_ROLE_LABELS[account.role]}
                          </Badge>
                          <Badge variant={CHURCH_USER_STATUS_BADGE_VARIANT[account.status]}>
                            {CHURCH_USER_STATUS_LABELS[account.status]}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted">{account.email}</p>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {account.ministries.length > 0 ? (
                            account.ministries.map((membership) => (
                              <Badge
                                key={`${membership.ministry}-${membership.role}`}
                                variant={
                                  isMinistryLeaderRole(membership.role) ? 'warning' : 'outline'
                                }
                              >
                                {formatUserMinistryBadgeLabel(membership)}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-muted">Sem ministério atribuído</span>
                          )}
                        </div>

                        {lockReason ? (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted">
                            <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{lockReason}</span>
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!account.isActive}
                        onClick={() => {
                          setMinistryError(null);
                          setMinistryTarget(account);
                        }}
                      >
                        <HandHeart className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ministérios</span>
                      </Button>

                      <select
                        aria-label={`Alterar papel de ${account.name}`}
                        value={account.role}
                        disabled={isSelf || isProtectedLastAdmin || !account.isActive}
                        onChange={(event) => {
                          const nextRole = event.target.value as ChurchRole;
                          if (nextRole === account.role) {
                            return;
                          }
                          setActionError(null);
                          setPendingAction({ type: 'role', user: account, nextRole });
                        }}
                        className="min-h-9 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value={ChurchRole.MEMBER}>Membro</option>
                        <option value={ChurchRole.ADMIN}>Administrador</option>
                      </select>

                      {account.isActive ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSelf || isProtectedLastAdmin}
                          onClick={() => {
                            setActionError(null);
                            setPendingAction({ type: 'deactivate', user: account });
                          }}
                        >
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Desativar</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => {
                            setActionError(null);
                            setPendingAction({ type: 'reactivate', user: account });
                          }}
                        >
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reativar</span>
                        </Button>
                      )}

                      {!account.hasLoggedIn && !isSelf ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isProtectedLastAdmin}
                          onClick={() => {
                            setActionError(null);
                            setPendingAction({
                              type: 'cancel-pre-registration',
                              user: account,
                            });
                          }}
                          aria-label={`Cancelar pré-cadastro de ${account.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                          <span>Cancelar</span>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {pagination && pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-2 pt-2">
              <p className="text-xs text-muted">
                Página {pagination.page} de {pagination.totalPages} ({pagination.totalItems} contas)
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-ink">
                <History className="h-4 w-4 text-muted" aria-hidden="true" />
                <span>Trilha de auditoria de acessos e ministérios</span>
              </div>
              <select
                aria-label="Filtrar histórico por ação"
                value={auditActionFilter}
                onChange={(event) => {
                  setAuditActionFilter(event.target.value as ChurchAccessAuditAction | '');
                  setAuditPage(1);
                }}
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">Todas as ações</option>
                <option value={ChurchAccessAuditAction.PRE_REGISTERED}>Pré-cadastro criado</option>
                <option value={ChurchAccessAuditAction.ROLE_CHANGED}>Papel global alterado</option>
                <option value={ChurchAccessAuditAction.MINISTRY_ASSIGNED}>
                  Vínculo em ministério
                </option>
                <option value={ChurchAccessAuditAction.MINISTRY_ROLE_CHANGED}>
                  Papel no ministério alterado
                </option>
                <option value={ChurchAccessAuditAction.MINISTRY_REMOVED}>
                  Removido do ministério
                </option>
                <option value={ChurchAccessAuditAction.DEACTIVATED}>Conta desativada</option>
                <option value={ChurchAccessAuditAction.REACTIVATED}>Conta reativada</option>
                <option value={ChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED}>
                  Pré-cadastro cancelado
                </option>
                <option value={ChurchAccessAuditAction.PERSON_MERGED}>Cadastro mesclado</option>
              </select>
            </div>
          </Card>

          {auditLogsQuery.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : null}

          {auditLogsQuery.isError ? (
            <Alert variant="danger" title="Erro ao carregar histórico">
              {getUsersErrorMessage(
                auditLogsQuery.error,
                'Não foi possível carregar o histórico de auditoria.',
              )}
            </Alert>
          ) : null}

          {!auditLogsQuery.isPending && !auditLogsQuery.isError && auditLogs.length === 0 ? (
            <Card className="p-8 text-center">
              <History className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-ink">
                Nenhuma alteração registrada ainda
              </p>
              <p className="mt-1 text-xs text-muted">
                As promoções, vínculos de ministério, desativações e pré-cadastros aparecerão aqui
                automaticamente.
              </p>
            </Card>
          ) : null}

          <div className="space-y-2.5">
            {auditLogs.map((log) => {
              const transition = formatRoleTransition(log);
              return (
                <Card key={log.id} className="p-4">
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={AUDIT_ACTION_BADGE_VARIANT[log.action]}>
                          {AUDIT_ACTION_LABELS[log.action]}
                        </Badge>
                        {transition ? (
                          <span className="text-xs font-medium text-ink">{transition}</span>
                        ) : null}
                      </div>
                      <p className="text-sm text-ink">
                        <span className="font-semibold">{log.targetName}</span>
                        {log.targetEmail ? (
                          <>
                            {' '}
                            <span className="text-muted">({log.targetEmail})</span>
                          </>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted">
                        Feito por <span className="font-medium text-ink">{log.actorName}</span> (
                        {log.actorEmail})
                      </p>
                    </div>
                    <time
                      dateTime={log.createdAt}
                      className="shrink-0 text-xs text-muted sm:text-right"
                    >
                      {formatAuditDateTime(log.createdAt)}
                    </time>
                  </div>
                </Card>
              );
            })}
          </div>

          {auditPagination && auditPagination.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-2 pt-2">
              <p className="text-xs text-muted">
                Página {auditPagination.page} de {auditPagination.totalPages} (
                {auditPagination.totalItems} registros)
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={auditPagination.page <= 1}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={auditPagination.page >= auditPagination.totalPages}
                  onClick={() => setAuditPage((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <PreRegisterUserSheet
        open={isPreRegisterOpen}
        initialName={preRegisterInitialName}
        initialEmail={preRegisterInitialEmail}
        onClose={() => setIsPreRegisterOpen(false)}
        onSuccess={(createdEmail) => {
          setFeedbackMessage(
            `Acesso liberado para ${createdEmail}. Aguardando o primeiro login do usuário.`,
          );
        }}
      />

      <MinistryMembershipSheet
        open={ministryTarget !== null}
        subjectName={ministryTarget?.name ?? ''}
        subjectSubtitle={ministryTarget?.email ?? null}
        initialWorshipRole={
          ministryTarget
            ? (findMinistryRole(
                ministryTarget.ministries,
                MinistryCode.WORSHIP,
              ) as WorshipMinistryRole | null)
            : null
        }
        initialKidsRole={
          ministryTarget
            ? (findMinistryRole(
                ministryTarget.ministries,
                MinistryCode.KIDS,
              ) as KidsMinistryRole | null)
            : null
        }
        isSubmitting={updateMinistriesMutation.isPending}
        errorMessage={ministryError}
        onClose={() => {
          setMinistryTarget(null);
          setMinistryError(null);
        }}
        onSave={(value) => {
          void handleSaveMinistries(value);
        }}
      />

      <UserAccessActionSheet
        action={pendingAction}
        isSubmitting={isActionSubmitting}
        errorMessage={actionError}
        onClose={() => {
          setPendingAction(null);
          setActionError(null);
        }}
        onConfirm={(action) => {
          void handleConfirmAction(action);
        }}
      />
    </AppShell>
  );
}
