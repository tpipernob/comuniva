import {
  ChurchRole,
  KidsAlertDisplayMode,
  KidsCheckinStatus,
  KidsSessionCloseReason,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  evaluateKidsRoomAgeMatch,
  type KidsCheckinDto,
  type KidsRoomDto,
  type KidsServiceScheduleDto,
  type KidsSessionSummaryDto,
  type NextScheduledKidsSessionDto,
} from '@comuniva/shared';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  Sparkles,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { useKidsScheduleByDateQuery } from '@/features/kids-scheduling/kids-scheduling-hooks';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { formatRelationshipLabel, getTodayIsoLocal } from '@/features/people/people-helpers';
import { ChildCareSheet } from './child-care-sheet';
import { CheckoutSheet } from './checkout-sheet';
import { EditVisitorCheckinSheet } from './edit-visitor-checkin-sheet';
import { HolyricsBridgeSection } from './holyrics-bridge-section';
import {
  KIDS_ALERT_DISPLAY_MODE_LABELS,
  KIDS_SESSION_CLOSE_REASON_LABELS,
  KIDS_SESSION_STATUS_LABELS,
  KIDS_TEAM_ROLE_LABELS,
  KIDS_WEEKDAY_LABELS,
  formatKidsDate,
  formatKidsTime,
  getKidsErrorMessage,
} from './kids-helpers';
import {
  useAddKidsTeamMemberMutation,
  useApproveKidsDependentLinkRequestMutation,
  useCancelKidsCheckinMutation,
  useCancelKidsSessionOpeningMutation,
  useChangeCheckinRoomMutation,
  useCloseKidsSessionMutation,
  useDeleteKidsScheduleMutation,
  useExtendKidsSessionMutation,
  useKidsAccessQuery,
  useKidsDependentLinkRequestsQuery,
  useKidsRoomsQuery,
  useKidsSchedulesQuery,
  useKidsSessionDetailQuery,
  useKidsSessionsQuery,
  useKidsSettingsQuery,
  useKidsTeamQuery,
  useOpenKidsScheduleNowMutation,
  useOpenKidsSessionMutation,
  useRejectKidsDependentLinkRequestMutation,
  useSeedKidsRoomsMutation,
  useUpdateKidsScheduleMutation,
  useUpdateKidsSettingsMutation,
  useUpdateKidsTeamMemberMutation,
} from './kids-hooks';
import { KidsSubNav } from './kids-subnav';
import { KidsRoomSheet } from './kids-room-sheet';
import { KidsScheduleSheet } from './kids-schedule-sheet';
import { LinkChildGuardianSheet } from './link-child-guardian-sheet';
import { ParentKidsView } from './parent-kids-view';
import { QuickCheckinSheet } from './quick-checkin-sheet';
import { RoomAgeMismatchNotice } from './room-age-mismatch-notice';
import { TriggerAlertSheet } from './trigger-alert-sheet';

type Tab = 'session' | 'my-kids' | 'history' | 'settings';

export function KidsPage() {
  const { role } = useAuth();
  const [searchParams] = useSearchParams();
  const accessQuery = useKidsAccessQuery(true);
  const access = accessQuery.data;

  const [tab, setTab] = useState<Tab>(() =>
    searchParams.get('tab') === 'my-kids' ? 'my-kids' : 'session',
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [roomFilterId, setRoomFilterId] = useState<string>('all');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger' | 'warning';
    message: string;
  } | null>(null);

  // Open session form
  const [showOpenSession, setShowOpenSession] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('Culto de Domingo');
  const [sessionDate, setSessionDate] = useState(getTodayIsoLocal());
  const [sessionStartTime, setSessionStartTime] = useState('09:30');
  const [sessionAutoCloseTime, setSessionAutoCloseTime] = useState('');
  const [confirmOpenSchedule, setConfirmOpenSchedule] =
    useState<NextScheduledKidsSessionDto | null>(null);
  const [confirmCloseSession, setConfirmCloseSession] = useState<KidsSessionSummaryDto | null>(
    null,
  );
  const [confirmCancelOpeningSession, setConfirmCancelOpeningSession] =
    useState<KidsSessionSummaryDto | null>(null);

  // Sheets
  const [checkinSheetOpen, setCheckinSheetOpen] = useState(false);
  const [checkoutTarget, setCheckoutTarget] = useState<KidsCheckinDto | null>(null);
  const [alertTarget, setAlertTarget] = useState<KidsCheckinDto | null>(null);
  const [careTarget, setCareTarget] = useState<KidsCheckinDto | null>(null);
  const [editVisitorTarget, setEditVisitorTarget] = useState<KidsCheckinDto | null>(null);
  const [linkGuardianTarget, setLinkGuardianTarget] = useState<KidsCheckinDto | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KidsCheckinDto | null>(null);
  const [pendingRoomMove, setPendingRoomMove] = useState<{
    checkinId: string;
    targetRoomId: string;
  } | null>(null);
  const [roomSheetOpen, setRoomSheetOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<KidsRoomDto | null>(null);
  const [scheduleSheetOpen, setScheduleSheetOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<KidsServiceScheduleDto | null>(null);

  // Team add form
  const [newMemberPersonId, setNewMemberPersonId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<KidsTeamRole>(KidsTeamRole.VOLUNTEER);

  // Settings form state
  const [draftMode, setDraftMode] = useState<KidsAlertDisplayMode | null>(null);
  const [draftPrefix, setDraftPrefix] = useState<string | null>(null);
  const [draftDuration, setDraftDuration] = useState<string | null>(null);

  const isAdmin = role === ChurchRole.ADMIN;
  const canOperate = isAdmin || Boolean(access?.canOperateKids);
  const canManage = isAdmin || Boolean(access?.canManageKids);
  const canViewAlerts = isAdmin || Boolean(access?.canViewAlerts);
  const hasKidsDependents = Boolean(access?.hasKidsDependents);
  const canEditSettings = isAdmin || Boolean(access?.canEditAlertSettings);
  const effectiveTab: Tab = tab === 'my-kids' && !hasKidsDependents ? 'session' : tab;

  const sessionsQuery = useKidsSessionsQuery(canOperate, { includeActiveDetail: true });
  const roomsQuery = useKidsRoomsQuery(canOperate);
  const teamQuery = useKidsTeamQuery(canManage && effectiveTab === 'settings');
  const settingsQuery = useKidsSettingsQuery(canManage && effectiveTab === 'settings');
  const schedulesQuery = useKidsSchedulesQuery(canManage && effectiveTab === 'settings');
  const pendingLinkRequestsQuery = useKidsDependentLinkRequestsQuery(canManage);
  const approveLinkRequestMutation = useApproveKidsDependentLinkRequestMutation();
  const rejectLinkRequestMutation = useRejectKidsDependentLinkRequestMutation();

  const openSessions = (sessionsQuery.data?.data ?? []).filter(
    (s) => s.status === KidsSessionStatus.OPEN,
  );
  const closedSessions = (sessionsQuery.data?.data ?? []).filter(
    (s) => s.status === KidsSessionStatus.CLOSED,
  );
  const activeSessionId =
    selectedSessionId && openSessions.some((s) => s.id === selectedSessionId)
      ? selectedSessionId
      : (openSessions[0]?.id ?? null);

  const detailQuery = useKidsSessionDetailQuery(
    activeSessionId,
    canOperate && effectiveTab === 'session',
  );
  const activeSessionDate = detailQuery.data?.session.sessionDate ?? null;
  const kidsScheduleByDateQuery = useKidsScheduleByDateQuery(
    activeSessionDate,
    canOperate && effectiveTab === 'session' && Boolean(activeSessionDate),
  );
  const dayScheduleOccurrence =
    kidsScheduleByDateQuery.data?.occurrences?.find((occ) => occ.status === 'SCHEDULED') ?? null;
  const filteredRoomLesson =
    dayScheduleOccurrence && roomFilterId !== 'all'
      ? (dayScheduleOccurrence.rooms.find((r) => r.roomId === roomFilterId) ?? null)
      : null;

  const openSessionMutation = useOpenKidsSessionMutation();
  const openScheduleNowMutation = useOpenKidsScheduleNowMutation();
  const extendSessionMutation = useExtendKidsSessionMutation();
  const closeSessionMutation = useCloseKidsSessionMutation();
  const cancelSessionOpeningMutation = useCancelKidsSessionOpeningMutation();
  const changeRoomMutation = useChangeCheckinRoomMutation();
  const cancelCheckinMutation = useCancelKidsCheckinMutation();
  const seedRoomsMutation = useSeedKidsRoomsMutation();
  const updateScheduleMutation = useUpdateKidsScheduleMutation();
  const deleteScheduleMutation = useDeleteKidsScheduleMutation();
  const addTeamMutation = useAddKidsTeamMemberMutation();
  const updateTeamMutation = useUpdateKidsTeamMemberMutation();
  const updateSettingsMutation = useUpdateKidsSettingsMutation();

  if (accessQuery.isSuccess && !canOperate && !hasKidsDependents && access?.canViewAlerts) {
    return <Navigate to="/kids/alerts" replace />;
  }

  const rooms = roomsQuery.data?.data ?? [];
  const activeRooms = rooms.filter((r) => r.isActive);
  const checkins = (detailQuery.data?.checkins ?? []).filter(
    (c) => c.status === KidsCheckinStatus.CHECKED_IN,
  );
  const filteredCheckins =
    roomFilterId === 'all' ? checkins : checkins.filter((c) => c.roomId === roomFilterId);

  const currentSettings = settingsQuery.data;
  const effectiveMode =
    draftMode ?? currentSettings?.alertDisplayMode ?? KidsAlertDisplayMode.CODE_ONLY;
  const effectivePrefix = draftPrefix ?? currentSettings?.alertPrefix ?? 'Ministério Infantil';
  const effectiveDuration =
    draftDuration ?? String(currentSettings?.alertDefaultDurationSeconds ?? 20);

  async function handleOpenSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    try {
      const created = await openSessionMutation.mutateAsync({
        title: sessionTitle,
        sessionDate,
        startTime: sessionStartTime || null,
        autoCloseTime: sessionAutoCloseTime || null,
      });
      setSelectedSessionId(created.id);
      setSessionAutoCloseTime('');
      setShowOpenSession(false);
      setFeedback({ variant: 'success', message: `Culto "${created.title}" aberto.` });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível abrir o culto.'),
      });
    }
  }

  async function handleOpenScheduledNow(scheduleId: string) {
    setFeedback(null);
    try {
      const opened = await openScheduleNowMutation.mutateAsync(scheduleId);
      setConfirmOpenSchedule(null);
      setSelectedSessionId(opened.id);
      setFeedback({ variant: 'success', message: `Culto "${opened.title}" aberto.` });
    } catch (error) {
      setConfirmOpenSchedule(null);
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível abrir o culto programado.'),
      });
    }
  }

  async function handleConfirmCancelOpeningSession() {
    if (!confirmCancelOpeningSession) return;
    setFeedback(null);
    const target = confirmCancelOpeningSession;
    try {
      await cancelSessionOpeningMutation.mutateAsync(target.id);
      setConfirmCancelOpeningSession(null);
      setSelectedSessionId(null);
      setFeedback({
        variant: 'success',
        message: target.scheduledOpenTime
          ? `Abertura de "${target.title}" cancelada. O culto automático seguirá programado para abrir às ${target.scheduledOpenTime}.`
          : `Abertura de "${target.title}" cancelada.`,
      });
    } catch (error) {
      setConfirmCancelOpeningSession(null);
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível cancelar a abertura do culto.'),
      });
    }
  }

  async function handleExtendSession(sessionId: string) {
    setFeedback(null);
    try {
      await extendSessionMutation.mutateAsync({ sessionId, input: { minutes: 30 } });
      setFeedback({ variant: 'success', message: 'Encerramento prorrogado em +30 minutos.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível prorrogar o culto.'),
      });
    }
  }

  async function handleCloseSession(sessionId: string, force: boolean) {
    setFeedback(null);
    try {
      await closeSessionMutation.mutateAsync({
        sessionId,
        input: { forceCloseWithActiveCheckins: force },
      });
      setConfirmCloseSession(null);
      setSelectedSessionId(null);
      setFeedback({ variant: 'success', message: 'Culto encerrado com sucesso.' });
    } catch (error) {
      setConfirmCloseSession(null);
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível encerrar o culto.'),
      });
    }
  }

  async function handleMoveRoom(checkinId: string, roomId: string) {
    setFeedback(null);
    try {
      await changeRoomMutation.mutateAsync({ checkinId, input: { roomId } });
      setFeedback({ variant: 'success', message: 'Criança movida de sala.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível trocar a sala.'),
      });
    }
  }

  async function handleConfirmCancelCheckin() {
    if (!cancelTarget) return;
    setFeedback(null);
    const target = cancelTarget;
    try {
      await cancelCheckinMutation.mutateAsync(target.id);
      setCancelTarget(null);
      setFeedback({
        variant: 'success',
        message: `Check-in de ${target.childFullName} (#${target.pickupCode}) cancelado.`,
      });
    } catch (error) {
      setCancelTarget(null);
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível cancelar o check-in.'),
      });
    }
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    try {
      await updateSettingsMutation.mutateAsync({
        alertDisplayMode: effectiveMode,
        alertPrefix: effectivePrefix,
        alertDefaultDurationSeconds: Number(effectiveDuration),
      });
      setDraftMode(null);
      setDraftPrefix(null);
      setDraftDuration(null);
      setFeedback({ variant: 'success', message: 'Configuração de privacidade salva.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível salvar a configuração.'),
      });
    }
  }

  return (
    <AppShell>
      <KidsSubNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
            Ministério Infantil
          </h1>
          <p className="text-sm text-muted">
            {!canOperate && hasKidsDependents
              ? 'Acompanhe em qual sala seus filhos estão e o código de retirada.'
              : 'Check-in, salas por faixa etária, alergias e avisos para os pais.'}
          </p>
        </div>

        {canOperate || canViewAlerts ? (
          <Link
            to="/kids/alerts"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Central de Avisos</span>
          </Link>
        ) : null}
      </div>

      {accessQuery.isPending ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Verificando permissões do Ministério Infantil...
          </CardContent>
        </Card>
      ) : null}

      {accessQuery.isSuccess && !canOperate && hasKidsDependents ? <ParentKidsView /> : null}

      {accessQuery.isSuccess && !canOperate && !hasKidsDependents ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Área do Ministério Infantil</CardTitle>
            <CardDescription>
              Esta área exibe a operação para a equipe do Infantil e o acompanhamento da sala e
              código de retirada para pais com filhos cadastrados. Se você tem filhos na igreja,
              cadastre-os em Meu Perfil para acompanhar por aqui.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              to="/profile"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:opacity-90"
            >
              Ir para Meu Perfil
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {canOperate ? (
        <>
          {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={effectiveTab === 'session' ? 'primary' : 'outline'}
              onClick={() => setTab('session')}
            >
              Culto & Salas
            </Button>
            {hasKidsDependents ? (
              <Button
                size="sm"
                variant={effectiveTab === 'my-kids' ? 'primary' : 'outline'}
                onClick={() => setTab('my-kids')}
              >
                Meus filhos
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={effectiveTab === 'history' ? 'primary' : 'outline'}
              onClick={() => setTab('history')}
            >
              Histórico
            </Button>
            {canManage ? (
              <Button
                size="sm"
                variant={effectiveTab === 'settings' ? 'primary' : 'outline'}
                onClick={() => setTab('settings')}
              >
                Configuração
              </Button>
            ) : null}
          </div>

          {effectiveTab === 'my-kids' ? <ParentKidsView /> : null}

          {effectiveTab === 'session' ? (
            <div className="flex flex-col gap-4">
              <Card>
                <CardContent className="flex flex-col gap-3 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {openSessions.length > 0 ? (
                        <select
                          aria-label="Selecionar culto aberto"
                          value={activeSessionId ?? ''}
                          onChange={(e) => setSelectedSessionId(e.target.value)}
                          className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                        >
                          {openSessions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title} ({s.sessionDate})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-sm text-muted">Nenhum culto aberto no momento.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSessionId ? (
                        <Button size="sm" onClick={() => setCheckinSheetOpen(true)}>
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Novo Check-in</span>
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setShowOpenSession((prev) => !prev)}
                      >
                        {showOpenSession ? 'Fechar' : 'Abrir culto avulso'}
                      </Button>
                    </div>
                  </div>

                  {openSessions.length === 0 && sessionsQuery.data?.nextScheduledSession ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-muted px-3 py-2.5">
                      <div className="flex items-start gap-2.5">
                        <CalendarClock
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <div className="text-sm">
                          <p className="font-medium text-ink">
                            Próximo culto automático:{' '}
                            {sessionsQuery.data.nextScheduledSession.title}
                          </p>
                          <p className="text-xs text-muted">
                            {KIDS_WEEKDAY_LABELS[sessionsQuery.data.nextScheduledSession.dayOfWeek]}{' '}
                            · Abre às {sessionsQuery.data.nextScheduledSession.openTime} · Culto às{' '}
                            {sessionsQuery.data.nextScheduledSession.startTime} · Encerra às{' '}
                            {sessionsQuery.data.nextScheduledSession.autoCloseTime}
                          </p>
                        </div>
                      </div>
                      {sessionsQuery.data.nextScheduledSession.isToday ? (
                        <Button
                          size="sm"
                          disabled={openScheduleNowMutation.isPending}
                          onClick={() => {
                            setConfirmOpenSchedule(sessionsQuery.data!.nextScheduledSession!);
                          }}
                        >
                          Abrir agora
                        </Button>
                      ) : null}
                    </div>
                  ) : null}

                  {showOpenSession ? (
                    <form
                      onSubmit={(e) => {
                        void handleOpenSession(e);
                      }}
                      className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-4"
                    >
                      <Input
                        aria-label="Título do culto"
                        value={sessionTitle}
                        onChange={(e) => setSessionTitle(e.target.value)}
                        placeholder="Ex.: Culto Domingo Manhã"
                        className="sm:col-span-2"
                        required
                      />
                      <Input
                        aria-label="Data do culto"
                        type="date"
                        value={sessionDate}
                        onChange={(e) => setSessionDate(e.target.value)}
                        required
                      />
                      <Input
                        aria-label="Horário"
                        type="time"
                        value={sessionStartTime}
                        onChange={(e) => setSessionStartTime(e.target.value)}
                      />
                      <div className="flex flex-col gap-1 sm:col-span-2">
                        <label
                          htmlFor="kids-manual-auto-close"
                          className="text-xs font-medium text-muted"
                        >
                          Encerramento automático (opcional)
                        </label>
                        <Input
                          id="kids-manual-auto-close"
                          aria-label="Encerramento automático"
                          type="time"
                          value={sessionAutoCloseTime}
                          onChange={(e) => setSessionAutoCloseTime(e.target.value)}
                        />
                      </div>
                      <div className="flex items-end justify-end sm:col-span-2">
                        <Button type="submit" size="sm" disabled={openSessionMutation.isPending}>
                          Confirmar abertura
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </CardContent>
              </Card>

              {canManage && (pendingLinkRequestsQuery.data?.data.length ?? 0) > 0 ? (
                <Card className="border-primary/30 bg-primary/5">
                  <CardContent className="space-y-3 pt-4">
                    <p className="text-sm font-semibold text-ink">
                      Solicitações pendentes de vínculo de responsável
                    </p>
                    <div className="space-y-2">
                      {(pendingLinkRequestsQuery.data?.data ?? []).map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="text-sm">
                            <p className="font-medium text-ink">
                              {req.requesterFullName} → {req.dependentFullName}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                              <span>{formatRelationshipLabel(req.relationship)}</span>
                              {!req.hasAccountGuardian ? (
                                <Badge variant="warning">Sem responsável com conta</Badge>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <Button
                              size="sm"
                              disabled={approveLinkRequestMutation.isPending}
                              onClick={() => {
                                void approveLinkRequestMutation
                                  .mutateAsync(req.id)
                                  .then(() =>
                                    setFeedback({
                                      variant: 'success',
                                      message: `Vínculo aprovado para ${req.requesterFullName}.`,
                                    }),
                                  )
                                  .catch((err) =>
                                    setFeedback({
                                      variant: 'danger',
                                      message: getKidsErrorMessage(
                                        err,
                                        'Não foi possível aprovar a solicitação.',
                                      ),
                                    }),
                                  );
                              }}
                            >
                              Aprovar
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={rejectLinkRequestMutation.isPending}
                              onClick={() => {
                                void rejectLinkRequestMutation.mutateAsync(req.id).then(() =>
                                  setFeedback({
                                    variant: 'success',
                                    message: 'Solicitação recusada.',
                                  }),
                                );
                              }}
                            >
                              Recusar
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              {detailQuery.data ? (
                <>
                  {detailQuery.data.session.isAwaitingCheckoutClose ? (
                    <Alert variant="warning">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Horário previsto encerrado às{' '}
                          <strong>
                            {detailQuery.data.session.autoCloseTime ??
                              (detailQuery.data.session.scheduledCloseAt
                                ? formatKidsTime(
                                    detailQuery.data.session.scheduledCloseAt,
                                    sessionsQuery.data?.churchTimezone,
                                  )
                                : '')}
                          </strong>{' '}
                          — aguardando retirada de {detailQuery.data.session.activeCheckinsCount}{' '}
                          criança(s).
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={extendSessionMutation.isPending}
                            onClick={() => {
                              void handleExtendSession(detailQuery.data!.session.id);
                            }}
                          >
                            Prorrogar +30 min
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setConfirmCloseSession(detailQuery.data!.session);
                            }}
                          >
                            Encerrar agora
                          </Button>
                        </div>
                      </div>
                    </Alert>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary">
                        {detailQuery.data.session.activeCheckinsCount} presentes
                      </Badge>
                      <Badge variant="secondary">
                        {detailQuery.data.session.checkedOutCount} retiradas
                      </Badge>
                      <Badge variant="outline">
                        {detailQuery.data.session.visitorsCount} visitantes
                      </Badge>
                      {detailQuery.data.session.scheduledCloseAt &&
                      !detailQuery.data.session.isAwaitingCheckoutClose ? (
                        <Badge variant="outline">
                          <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
                          Encerra às{' '}
                          {detailQuery.data.session.autoCloseTime ??
                            formatKidsTime(
                              detailQuery.data.session.scheduledCloseAt,
                              sessionsQuery.data?.churchTimezone,
                            )}
                        </Badge>
                      ) : null}
                      {detailQuery.data.session.pendingAlertsCount > 0 ? (
                        <Badge variant="warning">
                          {detailQuery.data.session.pendingAlertsCount} aviso(s) ativo(s)
                        </Badge>
                      ) : null}
                      {dayScheduleOccurrence?.teamName ? (
                        <Link to="/kids/schedules">
                          <Badge variant="outline" className="gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: dayScheduleOccurrence.teamColorHex ?? '#0E86A8',
                              }}
                              aria-hidden="true"
                            />
                            {dayScheduleOccurrence.teamName}
                          </Badge>
                        </Link>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {detailQuery.data.session.scheduledCloseAt &&
                      !detailQuery.data.session.isAwaitingCheckoutClose ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={extendSessionMutation.isPending}
                          onClick={() => {
                            void handleExtendSession(detailQuery.data!.session.id);
                          }}
                        >
                          Prorrogar +30 min
                        </Button>
                      ) : null}
                      {detailQuery.data.session.canCancelOpening ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={cancelSessionOpeningMutation.isPending}
                          onClick={() => {
                            setConfirmCancelOpeningSession(detailQuery.data!.session);
                          }}
                        >
                          Cancelar abertura
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setConfirmCloseSession(detailQuery.data!.session);
                        }}
                      >
                        Encerrar culto
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant={roomFilterId === 'all' ? 'primary' : 'outline'}
                      onClick={() => setRoomFilterId('all')}
                    >
                      Todas ({checkins.length})
                    </Button>
                    {activeRooms.map((room) => {
                      const count = checkins.filter((c) => c.roomId === room.id).length;
                      return (
                        <Button
                          key={room.id}
                          size="sm"
                          variant={roomFilterId === room.id ? 'primary' : 'outline'}
                          onClick={() => setRoomFilterId(room.id)}
                        >
                          {room.name} ({count})
                        </Button>
                      );
                    })}
                  </div>

                  {filteredRoomLesson?.lessonTitle ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs">
                      <span className="text-ink">
                        <strong>Lição ({filteredRoomLesson.roomName}):</strong>{' '}
                        {filteredRoomLesson.lessonTitle}
                      </span>
                      <Badge
                        variant={
                          filteredRoomLesson.materialStatus === 'DELIVERED' ? 'success' : 'warning'
                        }
                      >
                        {filteredRoomLesson.materialStatus === 'DELIVERED'
                          ? 'Material entregue'
                          : 'Material pendente'}
                      </Badge>
                    </div>
                  ) : null}

                  {filteredCheckins.length === 0 ? (
                    <Card>
                      <CardContent className="py-8 text-center text-sm text-muted">
                        Nenhuma criança presente nesta visão.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {filteredCheckins.map((checkin) => {
                        const hasCare = Boolean(
                          checkin.care.allergies ||
                          checkin.care.medicalNotes ||
                          checkin.care.specialNeeds,
                        );
                        const currentRoomEval = evaluateKidsRoomAgeMatch({
                          rooms,
                          selectedRoomId: checkin.roomId,
                          ageYears: checkin.childAgeYears,
                          defaultRoomId: checkin.defaultRoomId,
                        });
                        const pendingMoveTargetId =
                          pendingRoomMove?.checkinId === checkin.id
                            ? pendingRoomMove.targetRoomId
                            : null;
                        const pendingMoveEval = pendingMoveTargetId
                          ? evaluateKidsRoomAgeMatch({
                              rooms: activeRooms,
                              selectedRoomId: pendingMoveTargetId,
                              ageYears: checkin.childAgeYears,
                              defaultRoomId: checkin.defaultRoomId,
                            })
                          : null;
                        const suggestedMoveRoom =
                          pendingMoveEval?.ageSuggestedRoom &&
                          pendingMoveEval.ageSuggestedRoom.id !== checkin.roomId
                            ? pendingMoveEval.ageSuggestedRoom
                            : null;
                        return (
                          <Card key={checkin.id} className={hasCare ? 'border-warning-border' : ''}>
                            <CardContent className="flex flex-col gap-3 pt-4">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex h-8 items-center rounded-md bg-primary px-2.5 text-sm font-bold text-primary-fg">
                                      #{checkin.pickupCode}
                                    </span>
                                    <h3 className="text-base font-semibold text-ink">
                                      {checkin.childFullName}
                                    </h3>
                                    <Badge variant="outline">{checkin.roomName}</Badge>
                                    {currentRoomEval.isOutsideRoomRange ? (
                                      <Badge
                                        variant="warning"
                                        title={
                                          currentRoomEval.selectedRoom
                                            ? `${checkin.childAgeYears} anos em ${currentRoomEval.selectedRoom.name} (${currentRoomEval.selectedRoom.minAgeYears}–${currentRoomEval.selectedRoom.maxAgeYears} anos)`
                                            : undefined
                                        }
                                      >
                                        Fora da faixa
                                      </Badge>
                                    ) : null}
                                    {checkin.childAffiliation === PersonAffiliation.VISITOR ? (
                                      <Badge variant="warning">Visitante</Badge>
                                    ) : null}
                                    {checkin.childAgeYears !== null ? (
                                      <Badge variant="secondary">
                                        {checkin.childAgeYears} anos
                                      </Badge>
                                    ) : null}
                                  </div>

                                  {hasCare ? (
                                    <div className="flex flex-wrap items-center gap-1.5 rounded bg-warning-bg px-2.5 py-1.5 text-xs text-warning">
                                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                      <span>
                                        {checkin.care.allergies
                                          ? `Alergia: ${checkin.care.allergies}. `
                                          : ''}
                                        {checkin.care.medicalNotes
                                          ? `Médico: ${checkin.care.medicalNotes}. `
                                          : ''}
                                        {checkin.care.specialNeeds ?? ''}
                                      </span>
                                    </div>
                                  ) : null}

                                  {checkin.guardians.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                                      {checkin.guardians.map((g) => (
                                        <span
                                          key={g.linkId}
                                          className="inline-flex items-center gap-1"
                                        >
                                          <span>
                                            {g.displayName || g.fullName}
                                            {g.phone ? ` (${g.phone})` : ''}
                                          </span>
                                          {g.phone ? (
                                            <a
                                              href={`https://wa.me/${g.phone.replace(/\D/g, '').length <= 11 ? '55' : ''}${g.phone.replace(/\D/g, '')}`}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="text-primary"
                                              aria-label={`WhatsApp de ${g.fullName}`}
                                            >
                                              <ExternalLink className="h-3 w-3" />
                                            </a>
                                          ) : null}
                                        </span>
                                      ))}
                                    </div>
                                  ) : null}
                                </div>

                                <select
                                  aria-label={`Trocar sala de ${checkin.childFullName}`}
                                  value={pendingMoveTargetId ?? checkin.roomId}
                                  onChange={(e) => {
                                    const nextRoomId = e.target.value;
                                    if (nextRoomId === checkin.roomId) {
                                      setPendingRoomMove(null);
                                      return;
                                    }
                                    const moveEval = evaluateKidsRoomAgeMatch({
                                      rooms: activeRooms,
                                      selectedRoomId: nextRoomId,
                                      ageYears: checkin.childAgeYears,
                                      defaultRoomId: checkin.defaultRoomId,
                                    });
                                    if (moveEval.requiresConfirmation) {
                                      setPendingRoomMove({
                                        checkinId: checkin.id,
                                        targetRoomId: nextRoomId,
                                      });
                                      return;
                                    }
                                    setPendingRoomMove(null);
                                    void handleMoveRoom(checkin.id, nextRoomId);
                                  }}
                                  className="h-10 rounded-md border border-border bg-surface px-2.5 text-base text-ink md:h-8 md:px-2 md:text-xs"
                                >
                                  {activeRooms.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.name}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {pendingMoveEval?.selectedRoom && checkin.childAgeYears !== null ? (
                                <RoomAgeMismatchNotice
                                  childName={checkin.childDisplayName || checkin.childFullName}
                                  ageYears={checkin.childAgeYears}
                                  selectedRoom={pendingMoveEval.selectedRoom}
                                  suggestedRoom={suggestedMoveRoom}
                                  confirmLabel={`Mover para ${pendingMoveEval.selectedRoom.name} mesmo assim`}
                                  isPending={changeRoomMutation.isPending}
                                  onUseSuggestedRoom={
                                    suggestedMoveRoom
                                      ? () => {
                                          setPendingRoomMove(null);
                                          void handleMoveRoom(checkin.id, suggestedMoveRoom.id);
                                        }
                                      : undefined
                                  }
                                  onConfirmOverride={() => {
                                    const targetId = pendingMoveEval.selectedRoom!.id;
                                    setPendingRoomMove(null);
                                    void handleMoveRoom(checkin.id, targetId);
                                  }}
                                  onCancel={() => setPendingRoomMove(null)}
                                />
                              ) : null}

                              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setAlertTarget(checkin)}
                                >
                                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Chamar pais</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setCareTarget(checkin)}
                                >
                                  Cuidados
                                </Button>
                                {canManage ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setLinkGuardianTarget(checkin)}
                                  >
                                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Responsáveis</span>
                                  </Button>
                                ) : null}
                                {checkin.childAffiliation === PersonAffiliation.VISITOR ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setEditVisitorTarget(checkin)}
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Editar visitante</span>
                                  </Button>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setCancelTarget(checkin)}
                                >
                                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Cancelar check-in</span>
                                </Button>
                                <Button size="sm" onClick={() => setCheckoutTarget(checkin)}>
                                  Registrar retirada
                                </Button>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          ) : null}

          {effectiveTab === 'history' ? (
            <div className="flex flex-col gap-3">
              {closedSessions.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-sm text-muted">
                    Nenhum culto encerrado ainda.
                  </CardContent>
                </Card>
              ) : (
                closedSessions.map((s) => (
                  <Card key={s.id}>
                    <CardContent className="flex flex-col gap-2 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-base font-semibold text-ink">{s.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {s.closeReason && s.closeReason !== KidsSessionCloseReason.MANUAL ? (
                            <Badge variant="secondary">
                              {KIDS_SESSION_CLOSE_REASON_LABELS[s.closeReason]}
                            </Badge>
                          ) : null}
                          <Badge variant="outline">{KIDS_SESSION_STATUS_LABELS[s.status]}</Badge>
                        </div>
                      </div>
                      <p className="text-xs text-muted">
                        Data: {s.sessionDate}
                        {s.startTime ? ` · ${s.startTime}` : ''} · Total: {s.totalCheckinsCount} (
                        {s.visitorsCount} visitantes)
                      </p>
                      {s.roomBreakdown.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.roomBreakdown.map((rb) => (
                            <Badge key={rb.roomId} variant="secondary">
                              {rb.roomName}: {rb.totalCount}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          ) : null}

          {effectiveTab === 'settings' && canManage ? (
            <div className="flex flex-col gap-4">
              {canEditSettings ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Privacidade do Telão (ADMIN)</CardTitle>
                    <CardDescription>
                      Define como o aviso aparece no telão do Holyrics e na Central de Avisos.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form
                      onSubmit={(e) => {
                        void handleSaveSettings(e);
                      }}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex flex-col gap-1">
                        <label htmlFor="kids-display-mode" className="text-sm font-medium text-ink">
                          Modo de exibição
                        </label>
                        <select
                          id="kids-display-mode"
                          value={effectiveMode}
                          onChange={(e) => setDraftMode(e.target.value as KidsAlertDisplayMode)}
                          className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                        >
                          {Object.entries(KIDS_ALERT_DISPLAY_MODE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor="kids-alert-prefix"
                            className="text-sm font-medium text-ink"
                          >
                            Prefixo do aviso
                          </label>
                          <Input
                            id="kids-alert-prefix"
                            value={effectivePrefix}
                            onChange={(e) => setDraftPrefix(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor="kids-alert-duration"
                            className="text-sm font-medium text-ink"
                          >
                            Duração padrão (seg)
                          </label>
                          <Input
                            id="kids-alert-duration"
                            type="number"
                            min={5}
                            max={120}
                            value={effectiveDuration}
                            onChange={(e) => setDraftDuration(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <Button type="submit" size="sm" disabled={updateSettingsMutation.isPending}>
                          Salvar privacidade
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              ) : null}

              {canEditSettings ? <HolyricsBridgeSection /> : null}

              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">Programação automática de cultos</CardTitle>
                      <CardDescription>
                        Abre e encerra sessões automaticamente nos horários definidos.
                      </CardDescription>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setEditingSchedule(null);
                        setScheduleSheetOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Novo horário</span>
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  {(schedulesQuery.data?.data ?? []).length === 0 ? (
                    <p className="text-sm text-muted">
                      Nenhum horário automático configurado ainda.
                    </p>
                  ) : (
                    (schedulesQuery.data?.data ?? []).map((schedule) => (
                      <div
                        key={schedule.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-ink">{schedule.title}</p>
                            <Badge variant={schedule.isActive ? 'primary' : 'warning'}>
                              {schedule.isActive ? 'Ativo' : 'Pausado'}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted">
                            {KIDS_WEEKDAY_LABELS[schedule.dayOfWeek]} · Abre às {schedule.openTime}{' '}
                            · Culto às {schedule.startTime} · Encerra às {schedule.autoCloseTime}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingSchedule(schedule);
                              setScheduleSheetOpen(true);
                            }}
                          >
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={updateScheduleMutation.isPending}
                            onClick={() => {
                              setFeedback(null);
                              void updateScheduleMutation
                                .mutateAsync({
                                  id: schedule.id,
                                  input: { isActive: !schedule.isActive },
                                })
                                .then(() =>
                                  setFeedback({
                                    variant: 'success',
                                    message: schedule.isActive
                                      ? 'Horário pausado.'
                                      : 'Horário reativado.',
                                  }),
                                )
                                .catch((error) =>
                                  setFeedback({
                                    variant: 'danger',
                                    message: getKidsErrorMessage(
                                      error,
                                      'Não foi possível atualizar o horário.',
                                    ),
                                  }),
                                );
                            }}
                          >
                            {schedule.isActive ? 'Pausar' : 'Ativar'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={deleteScheduleMutation.isPending}
                            onClick={() => {
                              setFeedback(null);
                              void deleteScheduleMutation
                                .mutateAsync(schedule.id)
                                .then(() =>
                                  setFeedback({
                                    variant: 'success',
                                    message: 'Horário automático removido.',
                                  }),
                                )
                                .catch((error) =>
                                  setFeedback({
                                    variant: 'danger',
                                    message: getKidsErrorMessage(
                                      error,
                                      'Não foi possível remover o horário.',
                                    ),
                                  }),
                                );
                            }}
                          >
                            Excluir
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">Salas por faixa etária</CardTitle>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={seedRoomsMutation.isPending}
                        onClick={() => {
                          void (async () => {
                            try {
                              const res = await seedRoomsMutation.mutateAsync();
                              setFeedback({
                                variant: 'success',
                                message: `${res.createdCount} sala(s) padrão carregada(s).`,
                              });
                            } catch (error) {
                              setFeedback({
                                variant: 'danger',
                                message: getKidsErrorMessage(
                                  error,
                                  'Não foi possível carregar os presets.',
                                ),
                              });
                            }
                          })();
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Carregar presets</span>
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditingRoom(null);
                          setRoomSheetOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Nova sala</span>
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  {rooms.length === 0 ? (
                    <p className="text-sm text-muted">Nenhuma sala cadastrada ainda.</p>
                  ) : (
                    rooms.map((room) => (
                      <div
                        key={room.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-ink">{room.name}</p>
                            <Badge variant={room.isActive ? 'primary' : 'warning'}>
                              {room.isActive ? 'Ativa' : 'Inativa'}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted">
                            {room.minAgeYears}–{room.maxAgeYears} anos
                            {room.capacity ? ` · Capacidade: ${room.capacity}` : ''}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingRoom(room);
                            setRoomSheetOpen(true);
                          }}
                        >
                          Editar
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Equipe do Ministério Infantil</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      aria-label="Pessoa para equipe infantil"
                      value={newMemberPersonId}
                      onChange={(e) => setNewMemberPersonId(e.target.value)}
                      className="h-9 flex-1 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                    >
                      <option value="">Selecionar pessoa...</option>
                      {(teamQuery.data?.eligiblePeople ?? []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Papel na equipe infantil"
                      value={newMemberRole}
                      onChange={(e) => setNewMemberRole(e.target.value as KidsTeamRole)}
                      className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                    >
                      {Object.entries(KIDS_TEAM_ROLE_LABELS)
                        .filter(([value]) => isAdmin || value !== KidsTeamRole.LEADER)
                        .map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={!newMemberPersonId || addTeamMutation.isPending}
                      onClick={() => {
                        void (async () => {
                          try {
                            await addTeamMutation.mutateAsync({
                              personId: newMemberPersonId,
                              role: newMemberRole,
                            });
                            setNewMemberPersonId('');
                            setFeedback({
                              variant: 'success',
                              message: 'Integrante adicionado à equipe.',
                            });
                          } catch (error) {
                            setFeedback({
                              variant: 'danger',
                              message: getKidsErrorMessage(
                                error,
                                'Não foi possível adicionar integrante.',
                              ),
                            });
                          }
                        })();
                      }}
                    >
                      Adicionar
                    </Button>
                  </div>

                  {!isAdmin ? (
                    <p className="text-xs text-muted">
                      Somente administradores podem promover, alterar ou desativar líderes do
                      Ministério Infantil.
                    </p>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    {(teamQuery.data?.members ?? []).map((member) => {
                      const isLeaderLocked = !isAdmin && member.role === KidsTeamRole.LEADER;
                      return (
                        <div
                          key={member.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-ink">{member.fullName}</span>
                            <Badge
                              variant={member.role === KidsTeamRole.LEADER ? 'warning' : 'outline'}
                            >
                              {KIDS_TEAM_ROLE_LABELS[member.role]}
                            </Badge>
                            {!member.isActive ? <Badge variant="danger">Inativo</Badge> : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={`Alterar papel de ${member.fullName} no Infantil`}
                              value={member.role}
                              disabled={isLeaderLocked || updateTeamMutation.isPending}
                              onChange={(event) => {
                                const nextRole = event.target.value as KidsTeamRole;
                                if (nextRole === member.role) {
                                  return;
                                }
                                setFeedback(null);
                                void updateTeamMutation
                                  .mutateAsync({ id: member.id, input: { role: nextRole } })
                                  .then(() => {
                                    setFeedback({
                                      variant: 'success',
                                      message: `Papel de ${member.fullName} atualizado para ${KIDS_TEAM_ROLE_LABELS[nextRole]}.`,
                                    });
                                  })
                                  .catch((error) => {
                                    setFeedback({
                                      variant: 'danger',
                                      message: getKidsErrorMessage(
                                        error,
                                        'Não foi possível atualizar o papel.',
                                      ),
                                    });
                                  });
                              }}
                              className="h-8 rounded-md border border-border bg-surface px-2 text-xs text-ink disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {Object.entries(KIDS_TEAM_ROLE_LABELS)
                                .filter(
                                  ([value]) =>
                                    isAdmin || isLeaderLocked || value !== KidsTeamRole.LEADER,
                                )
                                .map(([value, label]) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ))}
                            </select>
                            {isLeaderLocked ? (
                              <span className="text-xs text-muted">Gerido por Admin</span>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={updateTeamMutation.isPending}
                                onClick={() => {
                                  setFeedback(null);
                                  void updateTeamMutation
                                    .mutateAsync({
                                      id: member.id,
                                      input: { isActive: !member.isActive },
                                    })
                                    .catch((error) => {
                                      setFeedback({
                                        variant: 'danger',
                                        message: getKidsErrorMessage(
                                          error,
                                          'Não foi possível atualizar o integrante.',
                                        ),
                                      });
                                    });
                                }}
                              >
                                {member.isActive ? 'Desativar' : 'Reativar'}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </>
      ) : null}

      <QuickCheckinSheet
        isOpen={checkinSheetOpen}
        sessionId={activeSessionId}
        sessionTitle={detailQuery.data?.session.title ?? 'Culto'}
        rooms={rooms}
        onClose={() => setCheckinSheetOpen(false)}
      />

      <CheckoutSheet
        isOpen={checkoutTarget !== null}
        checkin={checkoutTarget}
        onClose={() => setCheckoutTarget(null)}
        onSaved={(message) => {
          setCheckoutTarget(null);
          setFeedback({ variant: 'success', message });
        }}
      />

      <TriggerAlertSheet
        isOpen={alertTarget !== null}
        checkin={alertTarget}
        onClose={() => setAlertTarget(null)}
        onSaved={(message) => {
          setAlertTarget(null);
          setFeedback({ variant: 'success', message });
        }}
      />

      <ChildCareSheet
        isOpen={careTarget !== null}
        mode="team"
        childPersonId={careTarget?.childPersonId ?? null}
        childName={careTarget?.childFullName ?? ''}
        initialAllergies={careTarget?.care.allergies}
        initialMedicalNotes={careTarget?.care.medicalNotes}
        initialSpecialNeeds={careTarget?.care.specialNeeds}
        initialDefaultRoomId={careTarget?.defaultRoomId}
        initialInternalNotes={careTarget?.internalNotes}
        rooms={rooms}
        onClose={() => setCareTarget(null)}
        onSaved={(message) => {
          setCareTarget(null);
          setFeedback({ variant: 'success', message });
        }}
      />

      <KidsRoomSheet
        isOpen={roomSheetOpen}
        room={editingRoom}
        onClose={() => setRoomSheetOpen(false)}
        onSaved={(message) => {
          setRoomSheetOpen(false);
          setFeedback({ variant: 'success', message });
        }}
      />

      <KidsScheduleSheet
        isOpen={scheduleSheetOpen}
        schedule={editingSchedule}
        onClose={() => setScheduleSheetOpen(false)}
        onSaved={(message) => {
          setScheduleSheetOpen(false);
          setFeedback({ variant: 'success', message });
        }}
      />

      <EditVisitorCheckinSheet
        isOpen={editVisitorTarget !== null}
        checkin={editVisitorTarget}
        rooms={rooms}
        onClose={() => setEditVisitorTarget(null)}
        onSaved={(message) => {
          setEditVisitorTarget(null);
          setFeedback({ variant: 'success', message });
        }}
      />

      <LinkChildGuardianSheet
        target={linkGuardianTarget}
        onClose={() => setLinkGuardianTarget(null)}
        onLinked={(message) => {
          setLinkGuardianTarget(null);
          setFeedback({ variant: 'success', message });
        }}
      />

      {confirmOpenSchedule ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !openScheduleNowMutation.isPending) {
              setConfirmOpenSchedule(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-open-schedule-title"
            className="flex w-full max-w-md flex-col gap-4 rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
          >
            <div className="space-y-1.5">
              <h2 id="confirm-open-schedule-title" className="text-base font-semibold text-ink">
                Confirmar abertura do culto
              </h2>
              <p className="text-sm text-muted">
                Deseja abrir o culto{' '}
                <strong className="text-ink">{confirmOpenSchedule.title}</strong> (
                {formatKidsDate(confirmOpenSchedule.sessionDate)} às {confirmOpenSchedule.startTime}
                ) agora?
              </p>
              <p className="text-xs text-muted">
                O encerramento automático continuará previsto para as{' '}
                <strong>{confirmOpenSchedule.autoCloseTime}</strong>.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={openScheduleNowMutation.isPending}
                onClick={() => setConfirmOpenSchedule(null)}
              >
                Voltar
              </Button>
              <Button
                type="button"
                disabled={openScheduleNowMutation.isPending}
                onClick={() => {
                  void handleOpenScheduledNow(confirmOpenSchedule.scheduleId);
                }}
              >
                {openScheduleNowMutation.isPending ? 'Abrindo...' : 'Confirmar abertura'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmCancelOpeningSession ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !cancelSessionOpeningMutation.isPending) {
              setConfirmCancelOpeningSession(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-cancel-opening-title"
            className="flex w-full max-w-md flex-col gap-4 rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
          >
            <div className="space-y-1.5">
              <h2 id="confirm-cancel-opening-title" className="text-base font-semibold text-ink">
                Cancelar abertura do culto
              </h2>
              <p className="text-sm text-muted">
                A sessão <strong className="text-ink">{confirmCancelOpeningSession.title}</strong>{' '}
                ainda não possui nenhuma criança registrada e será removida sem aparecer no
                Histórico.
              </p>
              {confirmCancelOpeningSession.scheduledOpenTime ? (
                <p className="text-xs text-muted">
                  A abertura automática seguirá programada normalmente para as{' '}
                  <strong>{confirmCancelOpeningSession.scheduledOpenTime}</strong>.
                </p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={cancelSessionOpeningMutation.isPending}
                onClick={() => setConfirmCancelOpeningSession(null)}
              >
                Voltar
              </Button>
              <Button
                type="button"
                disabled={cancelSessionOpeningMutation.isPending}
                onClick={() => {
                  void handleConfirmCancelOpeningSession();
                }}
              >
                {cancelSessionOpeningMutation.isPending
                  ? 'Cancelando...'
                  : 'Confirmar cancelamento'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmCloseSession ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !closeSessionMutation.isPending) {
              setConfirmCloseSession(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-close-session-title"
            className="flex w-full max-w-md flex-col gap-4 rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
          >
            <div className="space-y-2">
              <h2 id="confirm-close-session-title" className="text-base font-semibold text-ink">
                Confirmar encerramento do culto
              </h2>
              <p className="text-sm text-muted">
                Culto: <strong className="text-ink">{confirmCloseSession.title}</strong> (
                {formatKidsDate(confirmCloseSession.sessionDate)}
                {confirmCloseSession.startTime ? ` às ${confirmCloseSession.startTime}` : ''})
              </p>
              {confirmCloseSession.activeCheckinsCount > 0 ? (
                <Alert variant="warning">
                  Ainda há{' '}
                  <strong>
                    {confirmCloseSession.activeCheckinsCount} criança(s) sem retirada registrada
                  </strong>
                  . Ao encerrar agora, o status &ldquo;Em sala&rdquo; dos pais será fechado e
                  eventuais avisos pendentes serão cancelados.
                </Alert>
              ) : null}
              {confirmCloseSession.scheduleId ? (
                <p className="text-xs text-muted">
                  Este culto faz parte da programação automática e{' '}
                  <strong>não será reaberto automaticamente hoje</strong>.
                </p>
              ) : null}
              {confirmCloseSession.canCancelOpening ? (
                <p className="text-xs text-muted">
                  Abriu por engano? Volte e use <strong>Cancelar abertura</strong> para manter a
                  abertura automática programada.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={closeSessionMutation.isPending}
                onClick={() => setConfirmCloseSession(null)}
              >
                Voltar
              </Button>
              <Button
                type="button"
                disabled={closeSessionMutation.isPending}
                onClick={() => {
                  void handleCloseSession(
                    confirmCloseSession.id,
                    confirmCloseSession.activeCheckinsCount > 0,
                  );
                }}
              >
                {closeSessionMutation.isPending
                  ? 'Encerrando...'
                  : confirmCloseSession.activeCheckinsCount > 0
                    ? `Encerrar mesmo com ${confirmCloseSession.activeCheckinsCount} criança(s) presentes`
                    : 'Confirmar encerramento'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {cancelTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !cancelCheckinMutation.isPending) {
              setCancelTarget(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-checkin-title"
            className="flex w-full max-w-md flex-col gap-4 rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
          >
            <div className="space-y-1">
              <h2 id="cancel-checkin-title" className="text-base font-semibold text-ink">
                Cancelar check-in
              </h2>
              <p className="text-sm text-muted">
                Tem certeza que deseja cancelar o check-in de{' '}
                <strong className="text-ink">
                  #{cancelTarget.pickupCode} · {cancelTarget.childFullName}
                </strong>
                ?
              </p>
              <p className="text-xs text-muted">
                A criança será removida da lista de presentes e eventuais avisos ativos também serão
                cancelados.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={cancelCheckinMutation.isPending}
                onClick={() => setCancelTarget(null)}
              >
                Voltar
              </Button>
              <Button
                type="button"
                disabled={cancelCheckinMutation.isPending}
                onClick={() => {
                  void handleConfirmCancelCheckin();
                }}
              >
                {cancelCheckinMutation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
