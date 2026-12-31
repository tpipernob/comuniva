import {
  ChurchRole,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipScheduleStatus,
  formatScheduleForWhatsApp,
  formatServiceForWhatsApp,
  type WorshipConstraintDto,
  type WorshipScheduleServiceDto,
  type WorshipSolverOptionDto,
} from '@comuniva/shared';
import {
  Check,
  Clock,
  Copy,
  Edit3,
  Image as ImageIcon,
  Plus,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-context';
import {
  useMyWorshipTeamQuery,
  useWorshipFunctionsQuery,
  useWorshipTeamMembersQuery,
} from '@/features/worship-team/worship-team-hooks';
import { ConstraintSheet } from './constraint-sheet';
import { DefaultSlotsSheet } from './default-slots-sheet';
import { ScheduleAssignmentsEditor } from './schedule-assignments-editor';
import { sortMembersByDisplayName } from './schedule-member-picker-helpers';
import { WorshipSubNav } from '@/features/worship-team/worship-subnav';
import { ScheduleCreateSheet } from './schedule-create-sheet';
import { ServiceEditorSheet } from './service-editor-sheet';
import { SolverOptionsPanel } from './solver-options-panel';
import {
  CONSTRAINT_SEVERITY_LABELS,
  CONSTRAINT_TYPE_LABELS,
  SCHEDULE_STATUS_BADGE_VARIANT,
  SCHEDULE_STATUS_LABELS,
  SLOT_GENDER_LABELS,
  describeConstraintPtBr,
  formatDeadlinePtBr,
  formatMonthYearPtBr,
  formatServiceDatePtBr,
  getSchedulingErrorMessage,
} from './worship-scheduling-helpers';
import {
  useAddServiceAssignmentMutation,
  useDefaultWorshipSlotsQuery,
  useDeleteWorshipConstraintMutation,
  useDeleteWorshipScheduleMutation,
  useDeleteWorshipServiceMutation,
  useGenerateScheduleOptionsMutation,
  useRemoveServiceAssignmentMutation,
  useReplaceScheduleAssignmentsMutation,
  useUpdateServiceAssignmentMutation,
  useUpdateWorshipScheduleMutation,
  useWorshipScheduleDetailQuery,
  useWorshipSchedulesQuery,
} from './worship-scheduling-hooks';

const ScheduleImageModal = lazy(() =>
  import('./schedule-image-modal').then((mod) => ({ default: mod.ScheduleImageModal })),
);

type ManagerTab = 'services' | 'constraints' | 'build';

export function WorshipSchedulingPage() {
  const { church, role } = useAuth();
  const myTeamQuery = useMyWorshipTeamQuery();

  const isGlobalManager = role === ChurchRole.ADMIN;
  const canManage = isGlobalManager || (myTeamQuery.data?.canManage ?? false);
  const myMembership = myTeamQuery.data?.membership ?? null;
  const canViewSchedules = Boolean(canManage || myMembership);

  const schedulesQuery = useWorshipSchedulesQuery({ includeLatestDetail: true }, canViewSchedules);
  const [explicitScheduleId, setExplicitScheduleId] = useState<string | null>(null);

  const schedulesList = useMemo(() => schedulesQuery.data?.data ?? [], [schedulesQuery.data]);
  const selectedScheduleId = useMemo(() => {
    if (explicitScheduleId && schedulesList.some((s) => s.id === explicitScheduleId)) {
      return explicitScheduleId;
    }
    return schedulesList[0]?.id ?? null;
  }, [explicitScheduleId, schedulesList]);

  const detailQuery = useWorshipScheduleDetailQuery(selectedScheduleId, canViewSchedules);
  const functionsQuery = useWorshipFunctionsQuery({ isActive: true }, canManage);
  const membersQuery = useWorshipTeamMembersQuery({ isActive: true }, canViewSchedules);
  const defaultSlotsQuery = useDefaultWorshipSlotsQuery(canManage);

  const activeScheduleId = selectedScheduleId ?? 'none';
  const updateScheduleMutation = useUpdateWorshipScheduleMutation(activeScheduleId);
  const deleteScheduleMutation = useDeleteWorshipScheduleMutation();
  const deleteServiceMutation = useDeleteWorshipServiceMutation(activeScheduleId);
  const deleteConstraintMutation = useDeleteWorshipConstraintMutation(activeScheduleId);
  const generateOptionsMutation = useGenerateScheduleOptionsMutation(activeScheduleId);
  const replaceAssignmentsMutation = useReplaceScheduleAssignmentsMutation(activeScheduleId);
  const addAssignmentMutation = useAddServiceAssignmentMutation(activeScheduleId);
  const updateAssignmentMutation = useUpdateServiceAssignmentMutation(activeScheduleId);
  const removeAssignmentMutation = useRemoveServiceAssignmentMutation(activeScheduleId);

  const [activeTab, setActiveTab] = useState<ManagerTab>('services');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  // Sheets & Solver state
  const [isScheduleSheetOpen, setIsScheduleSheetOpen] = useState(false);
  const [editingScheduleMeta, setEditingScheduleMeta] = useState(false);
  const [isDefaultSlotsOpen, setIsDefaultSlotsOpen] = useState(false);
  const [serviceSheetState, setServiceSheetState] = useState<{
    open: boolean;
    service: WorshipScheduleServiceDto | null;
  }>({ open: false, service: null });
  const [constraintSheetState, setConstraintSheetState] = useState<{
    open: boolean;
    constraint: WorshipConstraintDto | null;
  }>({ open: false, constraint: null });
  const [solverOptions, setSolverOptions] = useState<WorshipSolverOptionDto[]>([]);
  const [copiedMonth, setCopiedMonth] = useState(false);
  const [copiedServiceId, setCopiedServiceId] = useState<string | null>(null);
  const [imageModalState, setImageModalState] = useState<{
    open: boolean;
    service: WorshipScheduleServiceDto | null;
  }>({ open: false, service: null });

  // Manager constraints filters
  const [filterMemberId, setFilterMemberId] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const [filterSeverity, setFilterSeverity] = useState<string>('');

  const detail = detailQuery.data ?? null;
  const activeFunctions = useMemo(() => functionsQuery.data?.data ?? [], [functionsQuery.data]);
  const activeMembers = useMemo(
    () => sortMembersByDisplayName(membersQuery.data?.data ?? []),
    [membersQuery.data],
  );
  const defaultSlots = useMemo(() => defaultSlotsQuery.data?.data ?? [], [defaultSlotsQuery.data]);

  const filteredConstraints = useMemo(() => {
    const all = detail?.constraints ?? [];
    if (!canManage) {
      return all;
    }
    return all.filter((c) => {
      if (filterMemberId && c.teamMemberId !== filterMemberId) return false;
      if (filterType && c.type !== filterType) return false;
      if (filterSeverity && c.severity !== filterSeverity) return false;
      return true;
    });
  }, [detail?.constraints, canManage, filterMemberId, filterType, filterSeverity]);

  async function copyToClipboard(text: string, onDone: () => void) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      onDone();
    } catch {
      setFeedback({
        variant: 'danger',
        message: 'Não foi possível copiar para a área de transferência.',
      });
    }
  }

  async function handleTogglePublish() {
    if (!detail) return;
    setFeedback(null);
    const nextStatus =
      detail.schedule.status === WorshipScheduleStatus.PUBLISHED
        ? WorshipScheduleStatus.COLLECTING
        : WorshipScheduleStatus.PUBLISHED;
    try {
      await updateScheduleMutation.mutateAsync({ status: nextStatus });
      setFeedback({
        variant: 'success',
        message:
          nextStatus === WorshipScheduleStatus.PUBLISHED
            ? 'Escala publicada para toda a equipe de louvor.'
            : 'Escala retornada para coleta (rascunho privado da liderança).',
      });
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  async function handleDeleteSchedule() {
    if (!detail) return;
    setFeedback(null);
    try {
      await deleteScheduleMutation.mutateAsync(detail.schedule.id);
      setExplicitScheduleId(null);
      setSolverOptions([]);
      setFeedback({ variant: 'success', message: 'Rascunho de escala excluído.' });
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  async function handleGenerateOptions() {
    setFeedback(null);
    try {
      const res = await generateOptionsMutation.mutateAsync();
      setSolverOptions(res.options);
      setActiveTab('build');
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  async function handleApplySolverOption(option: WorshipSolverOptionDto) {
    setFeedback(null);
    try {
      await replaceAssignmentsMutation.mutateAsync({ assignments: option.assignments });
      setSolverOptions([]);
      setFeedback({
        variant: 'success',
        message: `Opção ${option.optionKey} aplicada à escala. Você pode ajustar qualquer vaga livremente.`,
      });
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  async function handleAddAssignment(serviceId: string, functionId: string, teamMemberId: string) {
    setFeedback(null);
    try {
      await addAssignmentMutation.mutateAsync({
        serviceId,
        input: { functionId, teamMemberId },
      });
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  async function handleUpdateAssignment(
    serviceId: string,
    assignmentId: string,
    teamMemberId: string,
  ) {
    setFeedback(null);
    try {
      await updateAssignmentMutation.mutateAsync({
        serviceId,
        assignmentId,
        input: { teamMemberId },
      });
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  async function handleRemoveAssignment(serviceId: string, assignmentId: string) {
    setFeedback(null);
    try {
      await removeAssignmentMutation.mutateAsync({ serviceId, assignmentId });
    } catch (error) {
      setFeedback({ variant: 'danger', message: getSchedulingErrorMessage(error) });
    }
  }

  if (myTeamQuery.isLoading) {
    return (
      <AppShell>
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Carregando acesso às escalas de louvor...
          </CardContent>
        </Card>
        {detail && imageModalState.open ? (
          <Suspense fallback={null}>
            <ScheduleImageModal
              isOpen={imageModalState.open}
              detail={detail}
              service={imageModalState.service}
              churchName={church?.name}
              onClose={() => setImageModalState({ open: false, service: null })}
            />
          </Suspense>
        ) : null}
      </AppShell>
    );
  }

  if (myTeamQuery.isError) {
    return (
      <AppShell>
        <Alert variant="danger">{getSchedulingErrorMessage(myTeamQuery.error)}</Alert>
        {detail && imageModalState.open ? (
          <Suspense fallback={null}>
            <ScheduleImageModal
              isOpen={imageModalState.open}
              detail={detail}
              service={imageModalState.service}
              churchName={church?.name}
              onClose={() => setImageModalState({ open: false, service: null })}
            />
          </Suspense>
        ) : null}
      </AppShell>
    );
  }

  if (!canViewSchedules) {
    return (
      <AppShell>
        <Card>
          <CardHeader>
            <CardTitle as="h1" className="text-lg">
              Escalas de Louvor
            </CardTitle>
            <CardDescription>
              Sua conta ainda não está vinculada como membro ativo da equipe de louvor.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link
              to="/worship/team"
              className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-fg"
            >
              Ver Equipe de Louvor
            </Link>
            <Link
              to="/profile"
              className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink"
            >
              Meu Perfil
            </Link>
          </CardContent>
        </Card>
        {detail && imageModalState.open ? (
          <Suspense fallback={null}>
            <ScheduleImageModal
              isOpen={imageModalState.open}
              detail={detail}
              service={imageModalState.service}
              churchName={church?.name}
              onClose={() => setImageModalState({ open: false, service: null })}
            />
          </Suspense>
        ) : null}
      </AppShell>
    );
  }

  return (
    <AppShell>
      <WorshipSubNav />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
              Escalas de Louvor
            </h1>
            <p className="text-sm text-muted">
              {canManage
                ? 'Configure cultos, vagas, restrições da equipe e gere opções de escala.'
                : 'Envie suas restrições do mês e consulte as escalas publicadas.'}
            </p>
          </div>

          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsDefaultSlotsOpen(true)}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span>Formação padrão</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingScheduleMeta(false);
                  setIsScheduleSheetOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nova escala</span>
              </Button>
            </div>
          ) : null}
        </div>

        {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

        {schedulesQuery.isLoading ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted">
              Carregando escalas mensais...
            </CardContent>
          </Card>
        ) : schedulesList.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle as="h2" className="text-base">
                Nenhuma escala mensal cadastrada
              </CardTitle>
              <CardDescription>
                {canManage
                  ? 'Crie o primeiro mês para cadastrar os cultos e liberar o envio de restrições da equipe.'
                  : 'A liderança ainda não abriu nenhuma escala mensal para coleta.'}
              </CardDescription>
            </CardHeader>
            {canManage ? (
              <CardContent>
                <Button
                  type="button"
                  onClick={() => {
                    setEditingScheduleMeta(false);
                    setIsScheduleSheetOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Criar primeira escala</span>
                </Button>
              </CardContent>
            ) : null}
          </Card>
        ) : (
          <>
            <Card>
              <CardContent className="flex flex-col gap-3 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label htmlFor="schedule-selector" className="sr-only">
                      Selecionar mês da escala
                    </label>
                    <select
                      id="schedule-selector"
                      value={selectedScheduleId ?? ''}
                      onChange={(event) => {
                        setExplicitScheduleId(event.target.value);
                        setSolverOptions([]);
                      }}
                      className="h-10 rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink"
                    >
                      {schedulesList.map((item) => (
                        <option key={item.id} value={item.id}>
                          {formatMonthYearPtBr(item.year, item.month)}
                        </option>
                      ))}
                    </select>

                    {detail ? (
                      <Badge variant={SCHEDULE_STATUS_BADGE_VARIANT[detail.schedule.status]}>
                        {SCHEDULE_STATUS_LABELS[detail.schedule.status]}
                      </Badge>
                    ) : null}
                  </div>

                  {detail ? (
                    <div className="flex flex-wrap gap-2">
                      {!canManage && detail.schedule.status === WorshipScheduleStatus.PUBLISHED ? (
                        <>
                          {detail.services.length > 0 ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setImageModalState({ open: true, service: null })}
                            >
                              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Gerar imagem</span>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              void copyToClipboard(formatScheduleForWhatsApp(detail), () => {
                                setCopiedMonth(true);
                                window.setTimeout(() => setCopiedMonth(false), 2000);
                              });
                            }}
                          >
                            {copiedMonth ? (
                              <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedMonth ? 'Copiado!' : 'Copiar mês p/ WhatsApp'}</span>
                          </Button>
                        </>
                      ) : null}

                      {canManage ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingScheduleMeta(true);
                              setIsScheduleSheetOpen(true);
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Editar detalhes do mês</span>
                          </Button>
                          <Button
                            type="button"
                            variant={
                              detail.schedule.status === WorshipScheduleStatus.PUBLISHED
                                ? 'outline'
                                : 'primary'
                            }
                            size="sm"
                            disabled={updateScheduleMutation.isPending}
                            onClick={() => {
                              void handleTogglePublish();
                            }}
                          >
                            <span>
                              {detail.schedule.status === WorshipScheduleStatus.PUBLISHED
                                ? 'Voltar para coleta'
                                : 'Publicar escala'}
                            </span>
                          </Button>
                          {detail.schedule.status === WorshipScheduleStatus.COLLECTING ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label="Excluir escala em coleta"
                              disabled={deleteScheduleMutation.isPending}
                              onClick={() => {
                                void handleDeleteSchedule();
                              }}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {detail?.schedule.constraintDeadlineAt ? (
                  <Alert variant="neutral">
                    <div className="flex items-start gap-2">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p className="text-xs leading-relaxed">
                        <strong>Prazo visual para restrições:</strong>{' '}
                        {formatDeadlinePtBr(detail.schedule.constraintDeadlineAt, church?.timezone)}{' '}
                        (lembrete visual — não bloqueia envios).
                      </p>
                    </div>
                  </Alert>
                ) : null}

                {detail?.schedule.notes ? (
                  <p className="text-xs italic text-muted">
                    Observações do mês: {detail.schedule.notes}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            {detailQuery.isLoading || !detail ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted">
                  Carregando detalhes do mês...
                </CardContent>
              </Card>
            ) : canManage ? (
              <>
                <div
                  role="tablist"
                  aria-label="Etapas da escala"
                  className="grid grid-cols-3 border-b border-border sm:flex sm:gap-1"
                >
                  {[
                    {
                      key: 'services' as const,
                      label: `Cultos e Vagas (${detail.services.length})`,
                    },
                    {
                      key: 'constraints' as const,
                      label: `Restrições da Equipe (${detail.constraints.length})`,
                    },
                    { key: 'build' as const, label: 'Montar Escala' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      className={`flex min-h-11 cursor-pointer items-center justify-center border-b-2 px-2 py-2 text-center text-xs leading-tight transition-colors sm:px-3 sm:text-sm sm:whitespace-nowrap ${
                        activeTab === tab.key
                          ? 'border-primary font-semibold text-primary'
                          : 'border-transparent text-muted hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {activeTab === 'services' ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setServiceSheetState({ open: true, service: null })}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Adicionar cultos</span>
                      </Button>
                    </div>

                    {detail.services.length === 0 ? (
                      <Card>
                        <CardContent className="py-6 text-center text-sm text-muted">
                          Nenhum culto neste mês. Clique em &quot;Adicionar cultos&quot; para criar
                          um culto avulso ou cultos semanais.
                        </CardContent>
                      </Card>
                    ) : (
                      detail.services.map((service) => (
                        <Card key={service.id}>
                          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                              <CardTitle as="h3" className="text-base">
                                {service.title}
                              </CardTitle>
                              <p className="text-xs text-muted">
                                {formatServiceDatePtBr(service.serviceDate)} às {service.startTime}
                              </p>
                              {service.notes ? (
                                <p className="mt-1 text-xs italic text-ink">
                                  Obs.: {service.notes}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setServiceSheetState({ open: true, service })}
                              >
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label={`Excluir ${service.title}`}
                                disabled={deleteServiceMutation.isPending}
                                onClick={() => {
                                  void deleteServiceMutation
                                    .mutateAsync(service.id)
                                    .then(() =>
                                      setFeedback({
                                        variant: 'success',
                                        message: 'Culto removido.',
                                      }),
                                    )
                                    .catch((err) =>
                                      setFeedback({
                                        variant: 'danger',
                                        message: getSchedulingErrorMessage(err),
                                      }),
                                    );
                                }}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </CardHeader>
                          <CardContent className="border-t border-border pt-3">
                            {service.slots.length === 0 ? (
                              <p className="text-xs text-muted">Nenhuma vaga configurada.</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {service.slots.map((slot) => (
                                  <Badge key={slot.id} variant="secondary">
                                    {slot.functionName}
                                    {slot.functionCategory === WorshipFunctionCategory.VOCAL
                                      ? ` (${SLOT_GENDER_LABELS[slot.vocalGender]})`
                                      : ''}
                                    : {slot.requiredCount}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>
                ) : null}

                {activeTab === 'constraints' ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-3">
                        <select
                          aria-label="Filtrar por membro"
                          value={filterMemberId}
                          onChange={(e) => setFilterMemberId(e.target.value)}
                          className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
                        >
                          <option value="">Todos os membros</option>
                          {activeMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.person.displayName ?? m.person.fullName}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Filtrar por tipo"
                          value={filterType}
                          onChange={(e) => setFilterType(e.target.value)}
                          className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
                        >
                          <option value="">Todos os tipos</option>
                          {Object.values(WorshipConstraintType).map((t) => (
                            <option key={t} value={t}>
                              {CONSTRAINT_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Filtrar por severidade"
                          value={filterSeverity}
                          onChange={(e) => setFilterSeverity(e.target.value)}
                          className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
                        >
                          <option value="">Todas severidades</option>
                          <option value={WorshipConstraintSeverity.HARD}>Obrigatória</option>
                          <option value={WorshipConstraintSeverity.SOFT}>Preferência</option>
                        </select>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setConstraintSheetState({ open: true, constraint: null })}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Adicionar para membro</span>
                      </Button>
                    </div>

                    {filteredConstraints.length === 0 ? (
                      <Card>
                        <CardContent className="py-6 text-center text-sm text-muted">
                          Nenhuma restrição ou preferência registrada para os filtros atuais.
                        </CardContent>
                      </Card>
                    ) : (
                      filteredConstraints.map((item) => (
                        <Card key={item.id}>
                          <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-4">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-ink">
                                  {item.memberName}
                                </span>
                                <Badge
                                  variant={
                                    item.severity === WorshipConstraintSeverity.HARD
                                      ? 'warning'
                                      : 'secondary'
                                  }
                                >
                                  {CONSTRAINT_SEVERITY_LABELS[item.severity]}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs text-ink">
                                {describeConstraintPtBr(item)}
                              </p>
                              {item.reason ? (
                                <p className="mt-0.5 text-xs text-muted">Motivo: {item.reason}</p>
                              ) : null}
                            </div>

                            <div className="flex gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setConstraintSheetState({ open: true, constraint: item })
                                }
                              >
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label={`Excluir restrição de ${item.memberName}`}
                                disabled={deleteConstraintMutation.isPending}
                                onClick={() => {
                                  void deleteConstraintMutation
                                    .mutateAsync(item.id)
                                    .then(() =>
                                      setFeedback({
                                        variant: 'success',
                                        message: 'Restrição removida.',
                                      }),
                                    )
                                    .catch((err) =>
                                      setFeedback({
                                        variant: 'danger',
                                        message: getSchedulingErrorMessage(err),
                                      }),
                                    );
                                }}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </div>
                ) : null}

                {activeTab === 'build' ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-muted">
                        Gere sugestões A/B/C com explicação de conflitos ou ajuste qualquer vaga
                        manualmente.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {detail.services.length > 0 ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setImageModalState({ open: true, service: null })}
                            >
                              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Gerar imagem</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                void copyToClipboard(formatScheduleForWhatsApp(detail), () => {
                                  setCopiedMonth(true);
                                  window.setTimeout(() => setCopiedMonth(false), 2000);
                                });
                              }}
                            >
                              {copiedMonth ? (
                                <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{copiedMonth ? 'Copiado!' : 'Copiar mês p/ WhatsApp'}</span>
                            </Button>
                          </>
                        ) : null}
                        <Button
                          type="button"
                          disabled={generateOptionsMutation.isPending}
                          onClick={() => {
                            void handleGenerateOptions();
                          }}
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {generateOptionsMutation.isPending
                              ? 'Gerando...'
                              : 'Gerar opções (A / B / C)'}
                          </span>
                        </Button>
                      </div>
                    </div>

                    <SolverOptionsPanel
                      options={solverOptions}
                      isApplying={replaceAssignmentsMutation.isPending}
                      onApplyOption={(opt) => {
                        void handleApplySolverOption(opt);
                      }}
                      onDismiss={() => setSolverOptions([])}
                    />

                    <ScheduleAssignmentsEditor
                      detail={detail}
                      functions={activeFunctions}
                      teamMembers={activeMembers}
                      canManage
                      myTeamMemberId={myMembership?.id ?? null}
                      isMutating={
                        addAssignmentMutation.isPending ||
                        updateAssignmentMutation.isPending ||
                        removeAssignmentMutation.isPending
                      }
                      copiedServiceId={copiedServiceId}
                      onAddAssignment={(serviceId, functionId, teamMemberId) => {
                        void handleAddAssignment(serviceId, functionId, teamMemberId);
                      }}
                      onUpdateAssignment={(serviceId, assignmentId, teamMemberId) => {
                        void handleUpdateAssignment(serviceId, assignmentId, teamMemberId);
                      }}
                      onRemoveAssignment={(serviceId, assignmentId) => {
                        void handleRemoveAssignment(serviceId, assignmentId);
                      }}
                      onCopyServiceWhatsApp={(svc) => {
                        void copyToClipboard(formatServiceForWhatsApp(svc), () => {
                          setCopiedServiceId(svc.id);
                          window.setTimeout(() => setCopiedServiceId(null), 2000);
                        });
                      }}
                      onOpenServiceImage={(svc) => setImageModalState({ open: true, service: svc })}
                    />
                  </div>
                ) : null}
              </>
            ) : (
              /* Member view */
              <div className="flex flex-col gap-4">
                <Card>
                  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <CardTitle as="h2" className="text-base">
                        Minhas restrições e preferências
                      </CardTitle>
                      <CardDescription>
                        Informe quando não puder servir, limite mensal ou vínculo com outro membro.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setConstraintSheetState({ open: true, constraint: null })}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Nova restrição</span>
                    </Button>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2">
                    {detail.constraints.length === 0 ? (
                      <p className="text-sm text-muted">
                        Você ainda não enviou restrições para este mês.
                      </p>
                    ) : (
                      detail.constraints.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={
                                  item.severity === WorshipConstraintSeverity.HARD
                                    ? 'warning'
                                    : 'secondary'
                                }
                              >
                                {CONSTRAINT_SEVERITY_LABELS[item.severity]}
                              </Badge>
                              <span className="text-sm font-medium text-ink">
                                {describeConstraintPtBr(item)}
                              </span>
                            </div>
                            {item.reason ? (
                              <p className="mt-1 text-xs text-muted">Motivo: {item.reason}</p>
                            ) : null}
                          </div>
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setConstraintSheetState({ open: true, constraint: item })
                              }
                            >
                              Editar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label="Excluir minha restrição"
                              onClick={() => {
                                void deleteConstraintMutation.mutateAsync(item.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                {detail.schedule.status === WorshipScheduleStatus.COLLECTING ? (
                  <Card>
                    <CardHeader>
                      <CardTitle as="h2" className="text-base">
                        Escala em montagem pela liderança
                      </CardTitle>
                      <CardDescription>
                        Assim que o líder publicar a escala oficial deste mês, ela aparecerá aqui.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2">
                      {detail.services.map((service) => (
                        <div
                          key={service.id}
                          className="rounded-md border border-border px-3 py-2 text-sm"
                        >
                          <p className="font-medium text-ink">{service.title}</p>
                          <p className="text-xs text-muted">
                            {formatServiceDatePtBr(service.serviceDate)} às {service.startTime}
                          </p>
                          {service.notes ? (
                            <p className="mt-0.5 text-xs italic text-muted">
                              Obs.: {service.notes}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ) : (
                  <ScheduleAssignmentsEditor
                    detail={detail}
                    functions={[]}
                    teamMembers={[]}
                    canManage={false}
                    myTeamMemberId={myMembership?.id ?? null}
                    isMutating={false}
                    copiedServiceId={copiedServiceId}
                    onAddAssignment={() => undefined}
                    onRemoveAssignment={() => undefined}
                    onCopyServiceWhatsApp={(svc) => {
                      void copyToClipboard(formatServiceForWhatsApp(svc), () => {
                        setCopiedServiceId(svc.id);
                        window.setTimeout(() => setCopiedServiceId(null), 2000);
                      });
                    }}
                    onOpenServiceImage={(svc) => setImageModalState({ open: true, service: svc })}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>

      {canManage ? (
        <>
          <ScheduleCreateSheet
            isOpen={isScheduleSheetOpen}
            schedule={editingScheduleMeta && detail ? detail.schedule : null}
            hasDefaultSlots={defaultSlots.length > 0}
            onClose={() => setIsScheduleSheetOpen(false)}
            onSaved={(scheduleId, msg) => {
              setIsScheduleSheetOpen(false);
              setExplicitScheduleId(scheduleId);
              setFeedback({ variant: 'success', message: msg });
            }}
          />

          <DefaultSlotsSheet
            isOpen={isDefaultSlotsOpen}
            functions={activeFunctions}
            currentDefaults={defaultSlots}
            activeSchedule={
              detail
                ? {
                    id: detail.schedule.id,
                    year: detail.schedule.year,
                    month: detail.schedule.month,
                    services: detail.services,
                  }
                : null
            }
            onClose={() => setIsDefaultSlotsOpen(false)}
            onSaved={(msg) => {
              setIsDefaultSlotsOpen(false);
              setFeedback({ variant: 'success', message: msg });
            }}
          />

          {detail ? (
            <ServiceEditorSheet
              isOpen={serviceSheetState.open}
              scheduleId={detail.schedule.id}
              year={detail.schedule.year}
              month={detail.schedule.month}
              service={serviceSheetState.service}
              functions={activeFunctions}
              defaultSlots={defaultSlots.map((d) => ({
                functionId: d.functionId,
                vocalGender: d.vocalGender,
                requiredCount: d.requiredCount,
              }))}
              onClose={() => setServiceSheetState({ open: false, service: null })}
              onSaved={(msg) => {
                setServiceSheetState({ open: false, service: null });
                setFeedback({ variant: 'success', message: msg });
              }}
            />
          ) : null}
        </>
      ) : null}

      {detail ? (
        <ConstraintSheet
          isOpen={constraintSheetState.open}
          scheduleId={detail.schedule.id}
          canManage={canManage}
          myTeamMemberId={myMembership?.id ?? null}
          constraint={constraintSheetState.constraint}
          services={detail.services}
          teamMembers={activeMembers}
          existingConstraints={detail.constraints}
          onClose={() => setConstraintSheetState({ open: false, constraint: null })}
          onSaved={(msg) => {
            setConstraintSheetState({ open: false, constraint: null });
            setFeedback({ variant: 'success', message: msg });
          }}
        />
      ) : null}
      {detail && imageModalState.open ? (
        <Suspense fallback={null}>
          <ScheduleImageModal
            isOpen={imageModalState.open}
            detail={detail}
            service={imageModalState.service}
            churchName={church?.name}
            onClose={() => setImageModalState({ open: false, service: null })}
          />
        </Suspense>
      ) : null}
    </AppShell>
  );
}
