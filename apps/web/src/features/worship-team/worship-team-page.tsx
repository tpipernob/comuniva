import {
  ChurchRole,
  WorshipSkillPriority,
  WorshipTeamRole,
  type WorshipFunctionDto,
  type WorshipTeamMemberListItemDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';
import { ArrowDown, ArrowUp, Music, Plus, Search, Sparkles, UserCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { formatGenderLabel } from '@/features/people/people-helpers';
import { WorshipSubNav } from './worship-subnav';
import { WorshipFunctionSheet } from './worship-function-sheet';
import { WorshipMemberSheet } from './worship-member-sheet';
import {
  WORSHIP_CATEGORY_LABELS,
  WORSHIP_PRIORITY_LABELS,
  WORSHIP_ROLE_LABELS,
  getWorshipTeamErrorMessage,
} from './worship-team-helpers';
import {
  useMyWorshipTeamQuery,
  useReorderWorshipFunctionsMutation,
  useSeedDefaultFunctionsMutation,
  useUpdateWorshipFunctionMutation,
  useUpdateWorshipMemberMutation,
  useWorshipFunctionsQuery,
  useWorshipTeamMembersQuery,
} from './worship-team-hooks';

type ManagerTab = 'team' | 'functions';
type StatusFilter = 'active' | 'inactive' | 'all';

const ROLE_BADGE_VARIANT: Record<WorshipTeamRole, 'primary' | 'warning' | 'secondary'> = {
  [WorshipTeamRole.LEADER]: 'warning',
  [WorshipTeamRole.MINISTER]: 'primary',
  [WorshipTeamRole.MEMBER]: 'secondary',
};

function MemberSkillsAndCombinations({
  skills,
  allowedCombinations,
}: {
  skills: WorshipTeamMemberPublicDto['skills'];
  allowedCombinations: WorshipTeamMemberPublicDto['allowedCombinations'];
}) {
  return (
    <div className="flex flex-col gap-2">
      {skills.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <Badge
              key={skill.id}
              variant={skill.priority === WorshipSkillPriority.PRIMARY ? 'primary' : 'secondary'}
            >
              {skill.functionName} · {WORSHIP_PRIORITY_LABELS[skill.priority]}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">Nenhuma função atribuída.</p>
      )}

      {allowedCombinations.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Combinações:</span>
          {allowedCombinations.map((combo) => (
            <Badge key={combo.id} variant="outline">
              {combo.functionAName} + {combo.functionBName}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function WorshipTeamPage() {
  const { role } = useAuth();
  const myTeamQuery = useMyWorshipTeamQuery();

  const isGlobalManager = role === ChurchRole.ADMIN || role === ChurchRole.LEADER;
  const canManage = isGlobalManager || (myTeamQuery.data?.canManage ?? false);
  const membership = myTeamQuery.data?.membership ?? null;
  const canViewTeam = canManage || membership !== null;

  const [activeTab, setActiveTab] = useState<ManagerTab>('team');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'' | WorshipTeamRole>('');
  const [functionFilter, setFunctionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isFunctionSheetOpen, setIsFunctionSheetOpen] = useState(false);
  const [editingFunction, setEditingFunction] = useState<WorshipFunctionDto | null>(null);

  const [isMemberSheetOpen, setIsMemberSheetOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<WorshipTeamMemberListItemDto | null>(null);
  const [isSelfSheetOpen, setIsSelfSheetOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const functionsQuery = useWorshipFunctionsQuery(canManage ? {} : { isActive: true }, canViewTeam);

  const isActiveParam = canManage
    ? statusFilter === 'active'
      ? true
      : statusFilter === 'inactive'
        ? false
        : undefined
    : true;

  const membersQuery = useWorshipTeamMembersQuery(
    {
      search: debouncedSearch || undefined,
      role: canManage && roleFilter ? roleFilter : undefined,
      functionId: functionFilter || undefined,
      isActive: isActiveParam,
    },
    canViewTeam,
  );

  const seedDefaultsMutation = useSeedDefaultFunctionsMutation();
  const updateFunctionMutation = useUpdateWorshipFunctionMutation();
  const reorderFunctionsMutation = useReorderWorshipFunctionsMutation();
  const updateMemberMutation = useUpdateWorshipMemberMutation();

  const functions = functionsQuery.data?.data ?? [];
  const members = membersQuery.data?.data ?? [];
  const nextDisplayOrder =
    functions.length === 0 ? 10 : Math.max(...functions.map((fn) => fn.displayOrder)) + 10;

  async function handleSeedDefaults() {
    setFeedbackMessage(null);
    setActionError(null);
    try {
      const result = await seedDefaultsMutation.mutateAsync();
      if (result.createdCount > 0) {
        setFeedbackMessage(
          `${result.createdCount} ${result.createdCount === 1 ? 'função padrão carregada' : 'funções padrão carregadas'} com sucesso.`,
        );
      } else {
        setFeedbackMessage('Todas as funções padrão já estavam cadastradas.');
      }
    } catch (error) {
      setActionError(
        getWorshipTeamErrorMessage(
          error,
          'Não foi possível carregar as funções padrão. Tente novamente.',
        ),
      );
    }
  }

  async function handleToggleFunctionActive(fn: WorshipFunctionDto) {
    setFeedbackMessage(null);
    setActionError(null);
    try {
      await updateFunctionMutation.mutateAsync({
        id: fn.id,
        input: { isActive: !fn.isActive },
      });
      setFeedbackMessage(
        fn.isActive ? `Função "${fn.name}" desativada.` : `Função "${fn.name}" reativada.`,
      );
    } catch (error) {
      setActionError(getWorshipTeamErrorMessage(error, 'Não foi possível atualizar a função.'));
    }
  }

  async function handleMoveFunction(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const current = functions[index];
    const target = functions[targetIndex];
    if (!current || !target) {
      return;
    }

    setFeedbackMessage(null);
    setActionError(null);

    let updates: Array<{ id: string; displayOrder: number }>;
    if (current.displayOrder !== target.displayOrder) {
      updates = [
        { id: current.id, displayOrder: target.displayOrder },
        { id: target.id, displayOrder: current.displayOrder },
      ];
    } else {
      const reordered = [...functions];
      reordered[index] = target;
      reordered[targetIndex] = current;
      updates = reordered
        .map((fn, pos) => ({ id: fn.id, prevOrder: fn.displayOrder, displayOrder: (pos + 1) * 10 }))
        .filter((item) => item.prevOrder !== item.displayOrder)
        .map(({ id, displayOrder }) => ({ id, displayOrder }));
    }

    if (updates.length === 0) {
      return;
    }

    try {
      await reorderFunctionsMutation.mutateAsync(updates);
    } catch (error) {
      setActionError(getWorshipTeamErrorMessage(error, 'Não foi possível reordenar as funções.'));
    }
  }

  async function handleToggleMemberActive(member: WorshipTeamMemberListItemDto) {
    setFeedbackMessage(null);
    setActionError(null);
    try {
      await updateMemberMutation.mutateAsync({
        id: member.id,
        input: { isActive: !member.isActive },
      });
      setFeedbackMessage(
        member.isActive
          ? `${member.person.fullName} foi desativado da equipe de louvor.`
          : `${member.person.fullName} foi reativado na equipe de louvor.`,
      );
    } catch (error) {
      setActionError(getWorshipTeamErrorMessage(error, 'Não foi possível atualizar o membro.'));
    }
  }

  return (
    <AppShell>
      <WorshipSubNav />
      {myTeamQuery.isPending ? (
        <Card>
          <CardHeader>
            <CardTitle>Equipe de Louvor</CardTitle>
            <CardDescription>Carregando informações do ministério...</CardDescription>
          </CardHeader>
        </Card>
      ) : myTeamQuery.isError ? (
        <Alert variant="danger">
          {getWorshipTeamErrorMessage(
            myTeamQuery.error,
            'Não foi possível carregar seu acesso à equipe de louvor.',
          )}
        </Alert>
      ) : !canViewTeam ? (
        <Card>
          <CardHeader>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-muted text-ink">
                <Music className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle>Ministério de Louvor</CardTitle>
                <CardDescription className="mt-1">
                  Sua conta ainda não foi adicionada à equipe de louvor desta igreja.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 border-t border-border pt-4 text-sm text-muted">
            <p>
              Caso você já faça parte da equipe, confira se o seu cadastro básico está completo e
              com o mesmo e-mail da sua conta, ou fale com o líder do ministério.
            </p>
            <div>
              <Link
                to="/profile"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
              >
                <UserCircle className="h-4 w-4" aria-hidden="true" />
                <span>Acessar Meu Perfil</span>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Music className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span>Equipe de Louvor</span>
                </CardTitle>
                <CardDescription>
                  {canManage
                    ? 'Gerencie funções, instrumentos, habilidades e combinações simultâneas da equipe.'
                    : 'Consulte suas funções no ministério e os colegas ativos da equipe.'}
                </CardDescription>
              </div>

              {canManage ? (
                <div className="flex flex-wrap gap-2">
                  {activeTab === 'team' ? (
                    <Button
                      type="button"
                      onClick={() => {
                        setEditingMember(null);
                        setIsMemberSheetOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Adicionar membro</span>
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={seedDefaultsMutation.isPending}
                        onClick={() => {
                          void handleSeedDefaults();
                        }}
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {seedDefaultsMutation.isPending
                            ? 'Carregando...'
                            : 'Carregar funções padrão'}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        onClick={() => {
                          setEditingFunction(null);
                          setIsFunctionSheetOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Nova função</span>
                      </Button>
                    </>
                  )}
                </div>
              ) : null}
            </CardHeader>

            {canManage ? (
              <CardContent className="border-t border-border pt-3">
                <div role="tablist" aria-label="Seções do louvor" className="flex gap-2">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'team'}
                    onClick={() => setActiveTab('team')}
                    className={
                      activeTab === 'team'
                        ? 'rounded-md bg-primary px-3.5 py-2 text-sm font-medium text-primary-fg'
                        : 'rounded-md border border-border bg-surface px-3.5 py-2 text-sm text-muted hover:text-ink'
                    }
                  >
                    Equipe
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'functions'}
                    onClick={() => setActiveTab('functions')}
                    className={
                      activeTab === 'functions'
                        ? 'rounded-md bg-primary px-3.5 py-2 text-sm font-medium text-primary-fg'
                        : 'rounded-md border border-border bg-surface px-3.5 py-2 text-sm text-muted hover:text-ink'
                    }
                  >
                    Funções e Instrumentos
                  </button>
                </div>
              </CardContent>
            ) : null}
          </Card>

          {feedbackMessage ? <Alert variant="success">{feedbackMessage}</Alert> : null}
          {actionError ? <Alert variant="danger">{actionError}</Alert> : null}

          {!canManage && membership ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle as="h2" className="text-base">
                      Minhas funções no louvor
                    </CardTitle>
                    <Badge variant={ROLE_BADGE_VARIANT[membership.role]}>
                      {WORSHIP_ROLE_LABELS[membership.role]}
                    </Badge>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsSelfSheetOpen(true)}
                  >
                    Editar minhas funções
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="border-t border-border pt-4">
                <MemberSkillsAndCombinations
                  skills={membership.skills}
                  allowedCombinations={membership.allowedCombinations}
                />
              </CardContent>
            </Card>
          ) : null}

          {!canManage || activeTab === 'team' ? (
            <>
              <Card>
                <CardContent className="flex flex-col gap-3 pt-5">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                      aria-hidden="true"
                    />
                    <Input
                      aria-label="Buscar membro da equipe"
                      value={searchInput}
                      onChange={(event) => setSearchInput(event.target.value)}
                      placeholder="Buscar por nome ou apelido..."
                      className="pl-9"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {canManage ? (
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="filter-worship-role"
                          className="text-xs font-medium text-muted"
                        >
                          Papel
                        </label>
                        <select
                          id="filter-worship-role"
                          value={roleFilter}
                          onChange={(event) =>
                            setRoleFilter(event.target.value as '' | WorshipTeamRole)
                          }
                          className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                          <option value="">Todos</option>
                          {Object.values(WorshipTeamRole).map((roleOption) => (
                            <option key={roleOption} value={roleOption}>
                              {WORSHIP_ROLE_LABELS[roleOption]}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="filter-worship-function"
                        className="text-xs font-medium text-muted"
                      >
                        Função
                      </label>
                      <select
                        id="filter-worship-function"
                        value={functionFilter}
                        onChange={(event) => setFunctionFilter(event.target.value)}
                        className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                      >
                        <option value="">Todas</option>
                        {functions.map((fn) => (
                          <option key={fn.id} value={fn.id}>
                            {fn.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {canManage ? (
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="filter-worship-status"
                          className="text-xs font-medium text-muted"
                        >
                          Status
                        </label>
                        <select
                          id="filter-worship-status"
                          value={statusFilter}
                          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                          className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                          <option value="active">Ativos</option>
                          <option value="inactive">Inativos</option>
                          <option value="all">Todos</option>
                        </select>
                      </div>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              {membersQuery.isPending ? (
                <Card>
                  <CardContent className="pt-5 text-sm text-muted">
                    Carregando membros da equipe...
                  </CardContent>
                </Card>
              ) : membersQuery.isError ? (
                <Alert variant="danger">
                  {getWorshipTeamErrorMessage(
                    membersQuery.error,
                    'Não foi possível carregar os membros da equipe.',
                  )}
                </Alert>
              ) : members.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col gap-2 pt-5 text-sm text-muted">
                    <p>Nenhum membro encontrado com os filtros selecionados.</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="flex flex-col gap-3">
                  {members.map((member) => (
                    <Card key={member.id}>
                      <CardContent className="flex flex-col gap-3 pt-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-ink">
                                {member.person.fullName}
                              </p>
                              {member.person.displayName ? (
                                <span className="text-xs text-muted">
                                  ({member.person.displayName})
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-xs text-muted">
                              {formatGenderLabel(member.person.gender)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={ROLE_BADGE_VARIANT[member.role]}>
                              {WORSHIP_ROLE_LABELS[member.role]}
                            </Badge>
                            {canManage ? (
                              <Badge variant={member.isActive ? 'primary' : 'secondary'}>
                                {member.isActive ? 'Ativo' : 'Inativo'}
                              </Badge>
                            ) : null}
                          </div>
                        </div>

                        <MemberSkillsAndCombinations
                          skills={member.skills}
                          allowedCombinations={member.allowedCombinations}
                        />

                        {canManage && member.notes ? (
                          <p className="rounded-md border border-border/70 bg-surface-muted/30 px-3 py-2 text-xs text-muted">
                            {member.notes}
                          </p>
                        ) : null}

                        {canManage ? (
                          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingMember(member);
                                setIsMemberSheetOpen(true);
                              }}
                            >
                              Editar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={updateMemberMutation.isPending}
                              onClick={() => {
                                void handleToggleMemberActive(member);
                              }}
                            >
                              {member.isActive ? 'Desativar' : 'Reativar'}
                            </Button>
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {functionsQuery.isPending ? (
                <Card>
                  <CardContent className="pt-5 text-sm text-muted">
                    Carregando funções e instrumentos...
                  </CardContent>
                </Card>
              ) : functionsQuery.isError ? (
                <Alert variant="danger">
                  {getWorshipTeamErrorMessage(
                    functionsQuery.error,
                    'Não foi possível carregar as funções da igreja.',
                  )}
                </Alert>
              ) : functions.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col gap-3 pt-5 text-sm text-muted">
                    <p>
                      Nenhuma função cadastrada ainda. Use{' '}
                      <strong className="font-medium text-ink">Carregar funções padrão</strong> para
                      começar rapidamente com as 8 funções recomendadas.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="flex flex-col gap-3">
                  {functions.map((fn, index) => (
                    <Card key={fn.id}>
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-ink">{fn.name}</p>
                            <Badge variant="outline">{WORSHIP_CATEGORY_LABELS[fn.category]}</Badge>
                            <Badge variant={fn.isActive ? 'primary' : 'secondary'}>
                              {fn.isActive ? 'Ativa' : 'Inativa'}
                            </Badge>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Mover ${fn.name} para cima`}
                            title="Subir"
                            disabled={index === 0 || reorderFunctionsMutation.isPending}
                            onClick={() => {
                              void handleMoveFunction(index, 'up');
                            }}
                          >
                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Mover ${fn.name} para baixo`}
                            title="Descer"
                            disabled={
                              index === functions.length - 1 || reorderFunctionsMutation.isPending
                            }
                            onClick={() => {
                              void handleMoveFunction(index, 'down');
                            }}
                          >
                            <ArrowDown className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingFunction(fn);
                              setIsFunctionSheetOpen(true);
                            }}
                          >
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={updateFunctionMutation.isPending}
                            onClick={() => {
                              void handleToggleFunctionActive(fn);
                            }}
                          >
                            {fn.isActive ? 'Desativar' : 'Reativar'}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {canManage ? (
        <>
          <WorshipFunctionSheet
            isOpen={isFunctionSheetOpen}
            worshipFunction={editingFunction}
            nextDisplayOrder={nextDisplayOrder}
            onClose={() => {
              setIsFunctionSheetOpen(false);
              setEditingFunction(null);
            }}
            onSaved={(message) => {
              setIsFunctionSheetOpen(false);
              setEditingFunction(null);
              setActionError(null);
              setFeedbackMessage(message);
            }}
          />

          <WorshipMemberSheet
            isOpen={isMemberSheetOpen}
            member={editingMember}
            functions={functions}
            onClose={() => {
              setIsMemberSheetOpen(false);
              setEditingMember(null);
            }}
            onSaved={(message) => {
              setIsMemberSheetOpen(false);
              setEditingMember(null);
              setActionError(null);
              setFeedbackMessage(message);
            }}
          />
        </>
      ) : membership ? (
        <WorshipMemberSheet
          isOpen={isSelfSheetOpen}
          mode="self"
          member={membership}
          functions={functions}
          onClose={() => setIsSelfSheetOpen(false)}
          onSaved={(message) => {
            setIsSelfSheetOpen(false);
            setActionError(null);
            setFeedbackMessage(message);
          }}
        />
      ) : null}
    </AppShell>
  );
}
