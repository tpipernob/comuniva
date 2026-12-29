import {
  ChurchRole,
  KidsAnnualScheduleStatus,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  formatKidsMonthWhatsApp,
  formatKidsRoomLessonsWhatsApp,
  type KidsRotationTeamDto,
  type KidsScheduleOccurrenceDto,
  type KidsScheduleRoomLessonDto,
} from '@comuniva/shared';
import {
  CalendarPlus,
  Check,
  Copy,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-context';
import { useKidsAccessQuery } from '@/features/kids/kids-access-hook';
import { KidsSubNav } from '@/features/kids/kids-subnav';
import { KidsAddVolunteerSheet } from './kids-add-volunteer-sheet';
import { KidsGenerateOccurrencesSheet } from './kids-generate-occurrences-sheet';
import { KidsLessonEditorSheet } from './kids-lesson-editor-sheet';
import { KidsOccurrenceEditorSheet } from './kids-occurrence-editor-sheet';
import {
  KIDS_MATERIAL_STATUS_LABELS,
  KIDS_MONTH_NAMES_PT_BR,
  KIDS_PERIOD_PRESET_LABELS,
  KIDS_SCHEDULE_STATUS_LABELS,
  KIDS_WEEKDAY_INITIALS_PT_BR,
  formatKidsScheduleFullDate,
  formatKidsScheduleShortDate,
  getContrastTextColor,
  getCurrentQuarterPreset,
  getKidsPeriodDateRange,
  getKidsSchedulingErrorMessage,
  getMemberShortName,
  type KidsLessonPeriodPreset,
} from './kids-scheduling-helpers';
import {
  useDeleteKidsAnnualScheduleMutation,
  useKidsAnnualScheduleDetailQuery,
  useKidsAnnualSchedulesQuery,
  useMyUpcomingKidsScheduleQuery,
  usePublishKidsAnnualScheduleMutation,
  useUnpublishKidsAnnualScheduleMutation,
} from './kids-scheduling-hooks';
import { KidsTeamEditorSheet } from './kids-team-editor-sheet';
import { KidsYearCreateSheet } from './kids-year-create-sheet';

const LazyKidsScheduleImageModal = lazy(() =>
  import('./kids-schedule-image-modal').then((m) => ({ default: m.KidsScheduleImageModal })),
);

type PageTab = 'teams' | 'calendar' | 'lessons';
const MAX_VISIBLE_UNASSIGNED = 6;

export function KidsSchedulingPage() {
  const { church, role, access } = useAuth();
  const isAdmin = role === ChurchRole.ADMIN;
  const kidsAccessQuery = useKidsAccessQuery(role === ChurchRole.MEMBER && !access);
  const canOperateKids =
    isAdmin || Boolean(access?.kids.canOperate ?? kidsAccessQuery.data?.canOperateKids);
  const canManageKids =
    isAdmin || Boolean(access?.kids.canManage ?? kidsAccessQuery.data?.canManageKids);

  const [tab, setTab] = useState<PageTab>('calendar');
  const initializedYearIdRef = useRef<string | null>(null);
  const [selectedYearId, setSelectedYearId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [periodPreset, setPeriodPreset] =
    useState<KidsLessonPeriodPreset>(getCurrentQuarterPreset());
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger' | 'warning';
    message: string;
  } | null>(null);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [showAllUnassigned, setShowAllUnassigned] = useState(false);

  // Sheets & modals
  const [yearCreateOpen, setYearCreateOpen] = useState(false);
  const [addVolunteerOpen, setAddVolunteerOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [teamEditorOpen, setTeamEditorOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<KidsRotationTeamDto | null>(null);
  const [occurrenceEditorOpen, setOccurrenceEditorOpen] = useState(false);
  const [editingOccurrence, setEditingOccurrence] = useState<KidsScheduleOccurrenceDto | null>(
    null,
  );
  const [lessonTarget, setLessonTarget] = useState<{
    occurrence: KidsScheduleOccurrenceDto;
    roomId: string;
    roomName: string;
    existingLesson: KidsScheduleRoomLessonDto | null;
  } | null>(null);
  const [imageModalState, setImageModalState] = useState<{
    isOpen: boolean;
    mode: 'annual' | 'room';
  }>({ isOpen: false, mode: 'annual' });

  const yearsQuery = useKidsAnnualSchedulesQuery(canOperateKids, { includeLatestDetail: true });
  const years = useMemo(() => yearsQuery.data?.data ?? [], [yearsQuery.data]);
  const activeYearId =
    selectedYearId && years.some((y) => y.id === selectedYearId)
      ? selectedYearId
      : (yearsQuery.data?.initialDetail?.id ?? years[0]?.id ?? null);

  const detailQuery = useKidsAnnualScheduleDetailQuery(
    activeYearId,
    canOperateKids && Boolean(activeYearId) && activeYearId !== yearsQuery.data?.initialDetail?.id,
  );
  const detail =
    activeYearId && yearsQuery.data?.initialDetail?.id === activeYearId
      ? yearsQuery.data.initialDetail
      : (detailQuery.data ?? null);

  useEffect(() => {
    if (!detail || initializedYearIdRef.current === detail.id) {
      return;
    }
    initializedYearIdRef.current = detail.id;
    const allocatedCount = detail.teams.reduce((sum, team) => sum + team.members.length, 0);
    if (canManageKids && detail.status === KidsAnnualScheduleStatus.DRAFT && allocatedCount === 0) {
      setTab('teams');
    } else {
      setTab('calendar');
    }
  }, [detail, canManageKids]);

  const upcomingQuery = useMyUpcomingKidsScheduleQuery(canOperateKids);
  const nextAssignment = upcomingQuery.data?.assignments?.[0] ?? null;

  const publishMutation = usePublishKidsAnnualScheduleMutation();
  const unpublishMutation = useUnpublishKidsAnnualScheduleMutation();
  const deleteYearMutation = useDeleteKidsAnnualScheduleMutation();

  const effectiveRoomId =
    selectedRoomId && detail?.eligibleRooms.some((r) => r.id === selectedRoomId)
      ? selectedRoomId
      : (detail?.eligibleRooms.find((r) => r.isActive)?.id ?? detail?.eligibleRooms[0]?.id ?? '');

  const periodRange = useMemo(
    () => getKidsPeriodDateRange(detail?.year ?? new Date().getFullYear(), periodPreset),
    [detail?.year, periodPreset],
  );

  const occurrencesByDate = useMemo(() => {
    const map = new Map<string, KidsScheduleOccurrenceDto[]>();
    for (const occ of detail?.occurrences ?? []) {
      const list = map.get(occ.serviceDate) ?? [];
      list.push(occ);
      map.set(occ.serviceDate, list);
    }
    return map;
  }, [detail]);

  const assignedMemberIds = useMemo(() => {
    const set = new Set<string>();
    for (const team of detail?.teams ?? []) {
      for (const m of team.members) {
        set.add(m.kidsTeamMemberId);
      }
    }
    return set;
  }, [detail]);

  const unassignedMembers = useMemo(
    () =>
      (detail?.eligibleMembers ?? []).filter(
        (member) => !assignedMemberIds.has(member.kidsTeamMemberId),
      ),
    [detail?.eligibleMembers, assignedMemberIds],
  );
  const visibleUnassigned = showAllUnassigned
    ? unassignedMembers
    : unassignedMembers.slice(0, MAX_VISIBLE_UNASSIGNED);
  const hiddenUnassignedCount = unassignedMembers.length - visibleUnassigned.length;

  if (!isAdmin && !access && kidsAccessQuery.isLoading) {
    return (
      <AppShell>
        <div className="py-12 text-center text-sm text-muted">Carregando permissões...</div>
      </AppShell>
    );
  }

  if (!canOperateKids) {
    return <Navigate to="/" replace />;
  }

  async function handleCopyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhatsApp(true);
      setFeedback({ variant: 'success', message: successMessage });
      setTimeout(() => setCopiedWhatsApp(false), 2000);
    } catch {
      setFeedback({
        variant: 'danger',
        message: 'Não foi possível copiar o texto automaticamente.',
      });
    }
  }

  async function handleTogglePublish() {
    if (!detail) return;
    setFeedback(null);
    try {
      if (detail.status === KidsAnnualScheduleStatus.PUBLISHED) {
        await unpublishMutation.mutateAsync(detail.id);
        setFeedback({ variant: 'success', message: `Escala ${detail.year} voltou para rascunho.` });
      } else {
        await publishMutation.mutateAsync(detail.id);
        setFeedback({ variant: 'success', message: `Escala ${detail.year} publicada!` });
      }
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsSchedulingErrorMessage(error, 'Não foi possível alterar o status.'),
      });
    }
  }

  async function handleDeleteYear() {
    if (!detail) return;
    setFeedback(null);
    try {
      await deleteYearMutation.mutateAsync(detail.id);
      initializedYearIdRef.current = null;
      setSelectedYearId(null);
      setFeedback({ variant: 'success', message: `Rascunho ${detail.year} excluído.` });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsSchedulingErrorMessage(error, 'Não foi possível excluir o rascunho.'),
      });
    }
  }

  function handleCopyCurrentMonthWhatsApp() {
    if (!detail) return;
    const nowMonth = new Date().getMonth();
    const prefix = `${detail.year}-${String(nowMonth + 1).padStart(2, '0')}-`;
    const monthOccs = detail.occurrences.filter((o) => o.serviceDate.startsWith(prefix));
    const text = formatKidsMonthWhatsApp({
      churchName: church?.name,
      year: detail.year,
      monthLabel: KIDS_MONTH_NAMES_PT_BR[nowMonth]!,
      occurrences: monthOccs.map((o) => ({
        serviceDate: o.serviceDate,
        startTime: o.startTime,
        title: o.title,
        status: o.status,
        teamName: o.teamName,
      })),
    });
    void handleCopyText(text, `Escala de ${KIDS_MONTH_NAMES_PT_BR[nowMonth]} copiada!`);
  }

  function handleCopyRoomWhatsApp() {
    if (!detail || !effectiveRoomId) return;
    const room = detail.eligibleRooms.find((r) => r.id === effectiveRoomId);
    const items = detail.occurrences
      .filter((o) => o.serviceDate >= periodRange.startDate && o.serviceDate <= periodRange.endDate)
      .map((occ) => {
        const lesson = occ.lessons.find((l) => l.roomId === effectiveRoomId);
        return {
          serviceDate: occ.serviceDate,
          teamName: occ.teamName,
          status: occ.status,
          lessonTitle: lesson?.lessonTitle ?? null,
          materialStatus: lesson?.materialStatus ?? KidsLessonMaterialStatus.PENDING,
        };
      });
    const text = formatKidsRoomLessonsWhatsApp({
      churchName: church?.name,
      roomName: room?.name ?? 'Sala',
      periodLabel: periodRange.label,
      items,
    });
    void handleCopyText(text, `Programação da sala ${room?.name ?? ''} copiada!`);
  }

  const activeRoomName =
    detail?.eligibleRooms.find((r) => r.id === effectiveRoomId)?.name ?? 'Sala';
  const filteredLessonsOccs = (detail?.occurrences ?? []).filter(
    (occ) =>
      occ.status === KidsRotationOccurrenceStatus.SCHEDULED &&
      occ.serviceDate >= periodRange.startDate &&
      occ.serviceDate <= periodRange.endDate,
  );
  const activeTeamsCount = detail?.teams.filter((t) => t.isActive).length ?? 0;

  return (
    <AppShell>
      <KidsSubNav />

      <PageHeader
        subtitle="Ministério Infantil"
        title="Escalas"
        action={
          canManageKids ? (
            <Button size="sm" onClick={() => setYearCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Novo ano</span>
            </Button>
          ) : undefined
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

      {nextAssignment ? (
        <Card className="border-primary/25 bg-primary-soft/50">
          <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ backgroundColor: nextAssignment.teamColorHex }}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-primary">Sua próxima escala</span>
                <Badge variant="outline">
                  {formatKidsScheduleFullDate(nextAssignment.serviceDate)}
                  {nextAssignment.startTime ? ` · ${nextAssignment.startTime}` : ''}
                </Badge>
              </div>
              <p className="text-sm font-semibold text-ink">
                {nextAssignment.teamName} · {nextAssignment.rooms.map((r) => r.roomName).join(', ')}
              </p>
              {nextAssignment.rooms.map((room) => (
                <p key={room.roomId} className="text-xs text-muted">
                  <strong>{room.roomName}:</strong>{' '}
                  {room.lessonTitle ? room.lessonTitle : 'Lição a definir'} (
                  {KIDS_MATERIAL_STATUS_LABELS[room.materialStatus]})
                </p>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={() => setTab('teams')}>
              Ver colegas da sala
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {yearsQuery.isLoading ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Carregando escalas do Ministério Infantil...
          </CardContent>
        </Card>
      ) : !detail ? (
        <Card>
          <CardHeader>
            <CardTitle as="h2" className="text-base">
              Nenhuma escala anual cadastrada
            </CardTitle>
            <CardDescription>
              {canManageKids
                ? 'Crie o primeiro ano para organizar as equipes por sala, gerar o calendário e planejar as lições.'
                : 'A liderança ainda não publicou nenhuma escala anual.'}
            </CardDescription>
          </CardHeader>
          {canManageKids ? (
            <CardContent>
              <Button size="sm" onClick={() => setYearCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Criar primeira escala</span>
              </Button>
            </CardContent>
          ) : null}
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <label htmlFor="kids-year-selector" className="sr-only">
                  Selecionar ano da escala
                </label>
                <select
                  id="kids-year-selector"
                  aria-label="Selecionar ano da escala"
                  value={detail.id}
                  onChange={(e) => setSelectedYearId(e.target.value)}
                  className="h-10 rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink"
                >
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.year}
                    </option>
                  ))}
                </select>
                <Badge
                  variant={
                    detail.status === KidsAnnualScheduleStatus.PUBLISHED ? 'success' : 'warning'
                  }
                >
                  {KIDS_SCHEDULE_STATUS_LABELS[detail.status]}
                </Badge>
              </div>

              {canManageKids ? (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={
                      detail.status === KidsAnnualScheduleStatus.PUBLISHED ? 'outline' : 'primary'
                    }
                    disabled={publishMutation.isPending || unpublishMutation.isPending}
                    onClick={() => void handleTogglePublish()}
                  >
                    {detail.status === KidsAnnualScheduleStatus.PUBLISHED
                      ? 'Voltar p/ rascunho'
                      : 'Publicar escala'}
                  </Button>
                  {detail.status === KidsAnnualScheduleStatus.DRAFT ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Excluir rascunho"
                      disabled={deleteYearMutation.isPending}
                      onClick={() => void handleDeleteYear()}
                    >
                      <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <div className="max-w-md">
            <SegmentedTabs
              ariaLabel="Visões da escala do Infantil"
              items={[
                { id: 'teams', label: 'Equipes' },
                { id: 'calendar', label: 'Calendário' },
                { id: 'lessons', label: 'Lições' },
              ]}
              activeId={tab}
              onChange={setTab}
            />
          </div>

          {tab === 'teams' ? (
            <div className="flex flex-col gap-4">
              {canManageKids ? (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingTeam(null);
                      setTeamEditorOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Nova equipe</span>
                  </Button>
                </div>
              ) : null}

              {canManageKids ? (
                detail.eligibleMembers.length === 0 ? (
                  <Alert variant="warning">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>Ainda não há voluntários ativos no Ministério Infantil.</span>
                      <Button size="sm" variant="outline" onClick={() => setAddVolunteerOpen(true)}>
                        Adicionar voluntário
                      </Button>
                    </div>
                  </Alert>
                ) : unassignedMembers.length > 0 ? (
                  <Card>
                    <CardContent className="flex flex-col gap-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-muted">
                          Voluntários ainda sem equipe neste ano ({unassignedMembers.length})
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setAddVolunteerOpen(true)}
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Adicionar voluntário</span>
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {visibleUnassigned.map((m) => (
                          <Badge key={m.kidsTeamMemberId} variant="secondary">
                            {m.displayName?.trim() || m.fullName.split(' ')[0]}
                          </Badge>
                        ))}
                        {unassignedMembers.length > MAX_VISIBLE_UNASSIGNED ? (
                          <button
                            type="button"
                            onClick={() => setShowAllUnassigned((prev) => !prev)}
                            className="cursor-pointer rounded-full px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            {showAllUnassigned
                              ? 'Mostrar menos'
                              : `+${hiddenUnassignedCount} ver todos`}
                          </button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                ) : null
              ) : null}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {detail.teams.map((team) => {
                  const byRoom = new Map<string, typeof team.members>();
                  for (const m of team.members) {
                    const list = byRoom.get(m.roomName) ?? [];
                    list.push(m);
                    byRoom.set(m.roomName, list);
                  }
                  return (
                    <Card key={team.id}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 rounded-full"
                              style={{ backgroundColor: team.colorHex }}
                              aria-hidden="true"
                            />
                            <CardTitle className="text-base">{team.name}</CardTitle>
                          </div>
                          {!team.isActive ? <Badge variant="outline">Pausada</Badge> : null}
                        </div>
                        <CardDescription>
                          Ordem no rodízio: {team.rotationOrder + 1}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-3">
                        {byRoom.size === 0 ? (
                          <p className="text-xs text-muted">Nenhum voluntário vinculado ainda.</p>
                        ) : (
                          [...byRoom.entries()].map(([roomName, members]) => (
                            <div key={roomName} className="space-y-1">
                              <p className="text-xs font-semibold text-ink">{roomName}</p>
                              <div className="flex flex-wrap gap-1.5">
                                {members.map((m) => (
                                  <Badge
                                    key={m.id}
                                    variant={m.isTeamMemberActive ? 'secondary' : 'warning'}
                                  >
                                    {getMemberShortName(m)}
                                    {!m.isTeamMemberActive ? ' (inativo)' : ''}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                        {canManageKids ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-1 self-start"
                            onClick={() => {
                              setEditingTeam(team);
                              setTeamEditorOpen(true);
                            }}
                          >
                            Editar equipe
                          </Button>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ) : null}

          {tab === 'calendar' ? (
            detail.occurrences.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle as="h2" className="text-base">
                    Nenhuma data gerada para {detail.year}
                  </CardTitle>
                  <CardDescription>
                    {canManageKids
                      ? 'Gere os domingos do ano em rodízio automático ou adicione uma data avulsa.'
                      : 'As datas deste ano ainda não foram divulgadas.'}
                  </CardDescription>
                </CardHeader>
                {canManageKids ? (
                  <CardContent className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={activeTeamsCount === 0}
                      onClick={() => setGenerateOpen(true)}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>Gerar rodízio</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingOccurrence(null);
                        setOccurrenceEditorOpen(true);
                      }}
                    >
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Data extra</span>
                    </Button>
                  </CardContent>
                ) : null}
              </Card>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {canManageKids ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={activeTeamsCount === 0}
                          onClick={() => setGenerateOpen(true)}
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Gerar rodízio</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingOccurrence(null);
                            setOccurrenceEditorOpen(true);
                          }}
                        >
                          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                          <span>Data extra</span>
                        </Button>
                      </>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setImageModalState({ isOpen: true, mode: 'annual' })}
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      <span>Exportar PNG</span>
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleCopyCurrentMonthWhatsApp}>
                      {copiedWhatsApp ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>Copiar mês</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {KIDS_MONTH_NAMES_PT_BR.map((monthName, monthIndex) => {
                    const firstWeekday = new Date(Date.UTC(detail.year, monthIndex, 1)).getUTCDay();
                    const daysInMonth = new Date(
                      Date.UTC(detail.year, monthIndex + 1, 0),
                    ).getUTCDate();
                    const cells: Array<number | null> = [
                      ...Array.from({ length: firstWeekday }, () => null),
                      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                    ];

                    return (
                      <Card key={monthName}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-bold uppercase tracking-wide">
                            {monthName}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">
                            {KIDS_WEEKDAY_INITIALS_PT_BR.map((wd, idx) => (
                              <span key={`${monthName}-${idx}`}>{wd}</span>
                            ))}
                          </div>
                          <div className="mt-1.5 grid grid-cols-7 gap-1 text-center text-xs">
                            {cells.map((day, idx) => {
                              if (day === null) return <span key={`empty-${idx}`} />;
                              const iso = `${detail.year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                              const occs = occurrencesByDate.get(iso) ?? [];
                              const primaryOcc = occs[0] ?? null;

                              if (!primaryOcc) {
                                return (
                                  <span
                                    key={iso}
                                    className="flex h-7 w-7 items-center justify-center rounded-full text-ink/70"
                                  >
                                    {day}
                                  </span>
                                );
                              }

                              const isNoKids =
                                primaryOcc.status === KidsRotationOccurrenceStatus.NO_KIDS;
                              const bg = isNoKids
                                ? '#E2E8F0'
                                : (primaryOcc.teamColorHex ?? '#0E86A8');
                              const fg = isNoKids ? '#475569' : getContrastTextColor(bg);

                              if (!canManageKids) {
                                return (
                                  <span
                                    key={iso}
                                    title={`${primaryOcc.title} — ${isNoKids ? 'Sem infantil' : (primaryOcc.teamName ?? '')}`}
                                    className="mx-auto flex h-7 w-7 items-center justify-center rounded-full font-bold"
                                    style={{ backgroundColor: bg, color: fg }}
                                  >
                                    {day}
                                  </span>
                                );
                              }

                              return (
                                <button
                                  key={iso}
                                  type="button"
                                  aria-label={`Editar ${formatKidsScheduleFullDate(iso)}`}
                                  title={`${primaryOcc.title} — ${isNoKids ? 'Sem infantil' : (primaryOcc.teamName ?? '')}`}
                                  onClick={() => {
                                    setEditingOccurrence(primaryOcc);
                                    setOccurrenceEditorOpen(true);
                                  }}
                                  className="mx-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-full font-bold transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                  style={{ backgroundColor: bg, color: fg }}
                                >
                                  {day}
                                </button>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {detail.teams.length > 0 ? (
                  <Card>
                    <CardContent className="flex flex-col gap-2 pt-4">
                      {detail.teams.map((team) => {
                        const byRoom = new Map<string, string[]>();
                        for (const m of team.members) {
                          const list = byRoom.get(m.roomName) ?? [];
                          list.push(getMemberShortName(m));
                          byRoom.set(m.roomName, list);
                        }
                        return (
                          <div key={team.id} className="flex items-start gap-2.5 text-xs">
                            <span
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full"
                              style={{ backgroundColor: team.colorHex }}
                              aria-hidden="true"
                            />
                            <p className="text-ink">
                              <strong>{team.name}:</strong>{' '}
                              {byRoom.size > 0
                                ? [...byRoom.entries()]
                                    .map(([r, names]) => `${r} (${names.join(', ')})`)
                                    .join(' · ')
                                : 'Sem voluntários vinculados'}
                            </p>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                ) : null}
              </div>
            )
          ) : null}

          {tab === 'lessons' ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filtrar sala"
                    value={effectiveRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                  >
                    {detail.eligibleRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrar período"
                    value={periodPreset}
                    onChange={(e) => setPeriodPreset(e.target.value as KidsLessonPeriodPreset)}
                    className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                  >
                    {(Object.keys(KIDS_PERIOD_PRESET_LABELS) as KidsLessonPeriodPreset[]).map(
                      (key) => (
                        <option key={key} value={key}>
                          {KIDS_PERIOD_PRESET_LABELS[key]}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                {filteredLessonsOccs.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setImageModalState({ isOpen: true, mode: 'room' })}
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      <span>Tabela PNG</span>
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleCopyRoomWhatsApp}>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Copiar sala</span>
                    </Button>
                  </div>
                ) : null}
              </div>

              {detail.teams.length === 0 || filteredLessonsOccs.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-sm text-muted">
                    Nenhuma data agendada neste período. Gere o rodízio na aba Calendário.
                  </CardContent>
                </Card>
              ) : (
                <div className="flex flex-col gap-3">
                  {detail.teams.map((team) => {
                    const teamMembers = team.members
                      .filter((m) => m.roomId === effectiveRoomId)
                      .map((m) => getMemberShortName(m));
                    const teamOccs = filteredLessonsOccs.filter((o) => o.teamId === team.id);
                    return (
                      <Card key={team.id}>
                        <CardHeader className="pb-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: team.colorHex }}
                              aria-hidden="true"
                            />
                            <CardTitle className="text-base">{team.name}</CardTitle>
                          </div>
                          <CardDescription>
                            {teamMembers.length > 0
                              ? `${activeRoomName}: ${teamMembers.join(', ')}`
                              : `Sem voluntários vinculados em ${activeRoomName}`}
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {teamOccs.map((occ) => {
                              const lesson =
                                occ.lessons.find((l) => l.roomId === effectiveRoomId) ?? null;
                              const isDelivered =
                                lesson?.materialStatus === KidsLessonMaterialStatus.DELIVERED;
                              return (
                                <button
                                  key={occ.id}
                                  type="button"
                                  disabled={!canManageKids}
                                  onClick={() =>
                                    setLessonTarget({
                                      occurrence: occ,
                                      roomId: effectiveRoomId,
                                      roomName: activeRoomName,
                                      existingLesson: lesson,
                                    })
                                  }
                                  className="flex flex-col gap-1 rounded-lg border border-border bg-bg p-3 text-left transition-colors enabled:cursor-pointer enabled:hover:border-primary"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-ink">
                                      {formatKidsScheduleShortDate(occ.serviceDate)}
                                    </span>
                                    <Badge variant={isDelivered ? 'success' : 'warning'}>
                                      {isDelivered ? 'Entregue' : 'Pendente'}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-muted">
                                    {lesson?.lessonTitle ?? 'Lição a definir'}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </>
      )}

      {yearCreateOpen ? (
        <KidsYearCreateSheet
          isOpen={yearCreateOpen}
          existingYears={years}
          onClose={() => setYearCreateOpen(false)}
          onCreated={(id) => {
            initializedYearIdRef.current = id;
            setSelectedYearId(id);
            setTab('teams');
          }}
        />
      ) : null}

      <KidsAddVolunteerSheet isOpen={addVolunteerOpen} onClose={() => setAddVolunteerOpen(false)} />

      {detail && generateOpen ? (
        <KidsGenerateOccurrencesSheet
          isOpen={generateOpen}
          yearId={detail.id}
          year={detail.year}
          teams={detail.teams}
          onClose={() => setGenerateOpen(false)}
        />
      ) : null}

      {detail && teamEditorOpen ? (
        <KidsTeamEditorSheet
          isOpen={teamEditorOpen}
          yearId={detail.id}
          team={editingTeam}
          allTeams={detail.teams}
          eligibleRooms={detail.eligibleRooms}
          eligibleMembers={detail.eligibleMembers}
          defaultRotationOrder={detail.teams.length}
          onClose={() => setTeamEditorOpen(false)}
        />
      ) : null}

      {detail && occurrenceEditorOpen ? (
        <KidsOccurrenceEditorSheet
          isOpen={occurrenceEditorOpen}
          yearId={detail.id}
          year={detail.year}
          occurrence={editingOccurrence}
          teams={detail.teams}
          onClose={() => setOccurrenceEditorOpen(false)}
        />
      ) : null}

      {detail && lessonTarget ? (
        <KidsLessonEditorSheet
          isOpen={Boolean(lessonTarget)}
          yearId={detail.id}
          occurrence={lessonTarget.occurrence}
          roomId={lessonTarget.roomId}
          roomName={lessonTarget.roomName}
          existingLesson={lessonTarget.existingLesson}
          onClose={() => setLessonTarget(null)}
        />
      ) : null}

      {detail && imageModalState.isOpen ? (
        <Suspense fallback={null}>
          <LazyKidsScheduleImageModal
            isOpen={imageModalState.isOpen}
            detail={detail}
            initialMode={imageModalState.mode}
            initialRoomId={effectiveRoomId}
            initialPeriodPreset={periodPreset}
            churchName={church?.name}
            onClose={() => setImageModalState({ isOpen: false, mode: 'annual' })}
          />
        </Suspense>
      ) : null}
    </AppShell>
  );
}
