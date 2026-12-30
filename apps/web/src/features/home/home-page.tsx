import {
  APP_BRAND,
  ChurchRole,
  KidsSessionStatus,
  WorshipScheduleStatus,
  getZonedDateParts,
} from '@comuniva/shared';
import {
  Baby,
  Bell,
  Calendar,
  ChevronRight,
  ListMusic,
  Shield,
  UserCircle,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-context';
import { useHolyricsBridgeStatusQuery } from '@/features/kids/holyrics-bridge-hooks';
import { useKidsAccessQuery } from '@/features/kids/kids-access-hook';
import {
  useKidsRoomsQuery,
  useKidsSessionsQuery,
  useMyChildrenCheckinsQuery,
} from '@/features/kids/kids-hooks';
import { useMyUpcomingKidsScheduleQuery } from '@/features/kids-scheduling/kids-scheduling-hooks';
import { formatKidsScheduleFullDate } from '@/features/kids-scheduling/kids-scheduling-helpers';
import { useMyDependentsQuery, useMyFamilyHubQuery } from '@/features/people/people-hooks';
import { useWorshipSchedulesQuery } from '@/features/worship-scheduling/worship-scheduling-hooks';
import { formatServiceDatePtBr } from '@/features/worship-scheduling/worship-scheduling-helpers';
import { cn } from '@/lib/cn';
import { HomeFamilyPendingCard } from './home-family-pending-card';
import { HomeKidsArrivalBanner } from './home-kids-arrival-banner';
import { HomeKidsStatusCard } from './home-kids-status-card';

type HomeViewMode = 'personal' | 'leadership';

export function HomePage() {
  const { user, church, role, access } = useAuth();
  const isAdmin = role === ChurchRole.ADMIN;
  const canViewWorship = access?.worship.canView ?? isAdmin;
  const canManageWorship = access?.worship.canManage ?? isAdmin;
  const canManagePeople = access?.canManagePeople ?? isAdmin;
  const canManageUsers = access?.canManageUsers ?? isAdmin;
  const isReady = Boolean(user && church);
  const kidsAccessQuery = useKidsAccessQuery(Boolean(isReady && !isAdmin && !access));
  const dependentsQuery = useMyDependentsQuery(isReady);
  const familyHubQuery = useMyFamilyHubQuery(isReady);
  const dependents = dependentsQuery.data?.data ?? [];
  const pendingInvitesCount = familyHubQuery.data?.pendingInvitationsReceived.length ?? 0;
  const pendingLinkRequestsCount = familyHubQuery.data?.pendingLinkRequestsReceived.length ?? 0;

  const canOperateKids =
    isAdmin || Boolean(access?.kids.canOperate ?? kidsAccessQuery.data?.canOperateKids);
  const canManageKids =
    isAdmin || Boolean(access?.kids.canManage ?? kidsAccessQuery.data?.canManageKids);
  const canViewKidsAlerts =
    isAdmin || Boolean(access?.kids.canViewAlerts ?? kidsAccessQuery.data?.canViewAlerts);
  const hasKidsDependents =
    dependents.length > 0 ||
    Boolean(access?.kids.hasKidsDependents ?? kidsAccessQuery.data?.hasKidsDependents);
  const hasKidsRelation = canOperateKids || canViewKidsAlerts || hasKidsDependents;
  const hasAnyLeadership = isAdmin || canManageWorship || canManageKids;

  const [viewMode, setViewMode] = useState<HomeViewMode>(
    hasAnyLeadership ? 'leadership' : 'personal',
  );

  const schedulesQuery = useWorshipSchedulesQuery(
    { includeLatestDetail: true },
    Boolean(isReady && canViewWorship),
  );

  const kidsSessionsQuery = useKidsSessionsQuery(
    Boolean(isReady && (canOperateKids || canViewKidsAlerts)),
  );
  const myChildrenCheckinsQuery = useMyChildrenCheckinsQuery({
    enabled: Boolean(isReady && hasKidsDependents),
    refetchInterval: (data) => {
      if (!hasKidsDependents) return false;
      return (data?.activeCheckins.length ?? 0) > 0 ? 15_000 : 30_000;
    },
  });
  const holyricsQuery = useHolyricsBridgeStatusQuery({
    enabled: Boolean(isReady && isAdmin),
  });
  const upcomingKidsScheduleQuery = useMyUpcomingKidsScheduleQuery(
    Boolean(isReady && canOperateKids),
  );
  const nextKidsAssignment = upcomingKidsScheduleQuery.data?.assignments?.[0] ?? null;

  const todayLocalIso = useMemo(
    () => getZonedDateParts(new Date(), church?.timezone ?? 'America/Sao_Paulo').dateIso,
    [church?.timezone],
  );
  const todayKidsAssignment =
    nextKidsAssignment && nextKidsAssignment.serviceDate === todayLocalIso
      ? nextKidsAssignment
      : null;
  const singleTodayScheduledRoomId =
    todayKidsAssignment && todayKidsAssignment.rooms.length === 1
      ? todayKidsAssignment.rooms[0]!.roomId
      : null;

  const kidsRoomsQuery = useKidsRoomsQuery(
    Boolean(isReady && canOperateKids && singleTodayScheduledRoomId),
  );
  const matchedTodayKidsRoom = useMemo(() => {
    if (!singleTodayScheduledRoomId) {
      return null;
    }
    return (
      (kidsRoomsQuery.data?.data ?? []).find(
        (room) => room.isActive && room.id === singleTodayScheduledRoomId,
      ) ?? null
    );
  }, [kidsRoomsQuery.data, singleTodayScheduledRoomId]);

  const myActiveCheckins = useMemo(
    () => myChildrenCheckinsQuery.data?.activeCheckins ?? [],
    [myChildrenCheckinsQuery.data],
  );
  const myActiveCheckinByChildId = useMemo(
    () => new Map(myActiveCheckins.map((item) => [item.childPersonId, item])),
    [myActiveCheckins],
  );
  const myKidsTarget = canOperateKids ? '/kids?tab=my-kids' : '/kids';

  const schedulesList = useMemo(() => schedulesQuery.data?.data ?? [], [schedulesQuery.data]);
  const openKidsSessions = useMemo(
    () => (kidsSessionsQuery.data?.data ?? []).filter((s) => s.status === KidsSessionStatus.OPEN),
    [kidsSessionsQuery.data],
  );

  const collectingSchedule = useMemo(
    () => schedulesList.find((item) => item.status === WorshipScheduleStatus.COLLECTING) ?? null,
    [schedulesList],
  );

  const upcomingServices = useMemo(() => {
    const services = schedulesQuery.data?.initialDetail?.services ?? [];
    if (services.length === 0) {
      return [];
    }
    const today = new Date().toISOString().slice(0, 10);
    const future = services.filter((s) => s.serviceDate >= today);
    return (future.length > 0 ? future : services).slice(0, 3);
  }, [schedulesQuery.data]);

  const nextService = upcomingServices[0] ?? null;
  const openKidsSession = openKidsSessions[0] ?? null;
  const holyricsStatus = holyricsQuery.data ?? null;
  const holyricsIsOnline = holyricsStatus !== null && holyricsStatus.onlineCount > 0;

  if (!user || !church || !role) {
    return null;
  }

  const showPeopleDirectory = canManagePeople;
  const effectiveView: HomeViewMode = hasAnyLeadership ? viewMode : 'personal';

  return (
    <AppShell>
      <PageHeader
        subtitle={church.name}
        title={`Olá, ${user.name}`}
        action={
          isAdmin && holyricsStatus ? (
            <Badge
              variant={holyricsIsOnline ? 'success' : 'danger'}
              dot
              aria-label={holyricsIsOnline ? 'Holyrics online' : 'Holyrics offline'}
            >
              Holyrics
            </Badge>
          ) : undefined
        }
      />

      {myActiveCheckins.length > 0 ? (
        <HomeKidsStatusCard activeCheckins={myActiveCheckins} targetHref={myKidsTarget} />
      ) : null}

      {canOperateKids && (openKidsSession || todayKidsAssignment) ? (
        <HomeKidsArrivalBanner
          openSession={openKidsSession}
          todayAssignment={todayKidsAssignment}
          matchedRoom={matchedTodayKidsRoom}
        />
      ) : null}

      {effectiveView === 'personal' && nextKidsAssignment ? (
        <Link
          to="/kids/schedules"
          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: nextKidsAssignment.teamColorHex }}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-primary">Próxima escala — Infantil</span>
              <Badge variant="outline">
                {formatKidsScheduleFullDate(nextKidsAssignment.serviceDate)}
                {nextKidsAssignment.startTime ? ` · ${nextKidsAssignment.startTime}` : ''}
              </Badge>
            </div>
            <p className="truncate text-sm font-semibold text-ink">
              {nextKidsAssignment.teamName} ·{' '}
              {nextKidsAssignment.rooms.map((r) => r.roomName).join(', ')}
            </p>
            <p className="truncate text-xs text-muted">
              {nextKidsAssignment.rooms
                .map((r) =>
                  r.lessonTitle
                    ? `${r.roomName}: ${r.lessonTitle}`
                    : `${r.roomName}: Lição a definir`,
                )
                .join(' · ')}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </Link>
      ) : null}

      {pendingInvitesCount > 0 || pendingLinkRequestsCount > 0 ? (
        <HomeFamilyPendingCard
          pendingInvitesCount={pendingInvitesCount}
          pendingLinkRequestsCount={pendingLinkRequestsCount}
        />
      ) : null}

      {hasAnyLeadership ? (
        <div className="max-w-md">
          <SegmentedTabs
            ariaLabel="Perspectiva da tela inicial"
            items={[
              { id: 'personal', label: 'Minha agenda' },
              { id: 'leadership', label: 'Visão liderança' },
            ]}
            activeId={effectiveView}
            onChange={setViewMode}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main column */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {canViewWorship ? (
            <section
              aria-label="Próximo culto"
              className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-fg sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/14 px-2.5 py-1 text-xs font-semibold text-white">
                  {nextService
                    ? `${formatServiceDatePtBr(nextService.serviceDate)} · ${nextService.startTime}`
                    : 'Agenda de Louvor'}
                </span>
                {collectingSchedule ? (
                  <span className="text-xs font-semibold text-[#f6c58f]">Escala em coleta</span>
                ) : nextService ? (
                  <span className="text-xs font-semibold text-[#a7f3d0]">Escala ativa</span>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                <h2 className="font-display text-2xl font-medium leading-tight tracking-[-0.015em] text-white sm:text-[26px]">
                  {nextService ? nextService.title : 'Pronto para o próximo culto'}
                </h2>
                <p className="text-sm text-primary-muted">
                  {nextService
                    ? `${nextService.assignments.length} escalado(s) · Acompanhe o repertório e as vagas do culto.`
                    : 'Organize escalas mensais, monte o repertório e compartilhe tudo no WhatsApp em 1 clique.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  to={nextService ? '/worship/repertoire' : '/worship/schedules'}
                  className={cn(
                    buttonVariants({ variant: 'onDark', size: 'sm' }),
                    'flex-1 sm:flex-none',
                  )}
                >
                  {nextService ? 'Abrir repertório' : 'Abrir escalas'}
                </Link>
                <Link
                  to="/worship/team"
                  className={cn(
                    buttonVariants({ variant: 'onDarkGhost', size: 'sm' }),
                    'flex-1 sm:flex-none',
                  )}
                >
                  Ver equipe
                </Link>
              </div>
            </section>
          ) : (
            <section
              aria-label="Boas-vindas"
              className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-fg sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/14 px-2.5 py-1 text-xs font-semibold text-white">
                  {church.name}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-2xl font-medium leading-tight tracking-[-0.015em] text-white sm:text-[26px]">
                  {canOperateKids
                    ? openKidsSession
                      ? `Infantil · ${openKidsSession.title}`
                      : 'Ministério Infantil'
                    : hasKidsDependents
                      ? 'Acompanhe seus filhos'
                      : `Bem-vindo(a) ao ${APP_BRAND.name}`}
                </h2>
                <p className="text-sm text-primary-muted">
                  {canOperateKids
                    ? openKidsSession
                      ? `${openKidsSession.activeCheckinsCount} criança(s) presente(s) agora.`
                      : 'Gerencie salas, check-in seguro e avisos aos pais.'
                    : hasKidsDependents
                      ? 'Veja o código de retirada e os cuidados cadastrados dos seus filhos.'
                      : 'Mantenha seu perfil, contato e informações familiares atualizados.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  to={
                    hasKidsRelation
                      ? canOperateKids || hasKidsDependents
                        ? '/kids'
                        : '/kids/alerts'
                      : '/profile'
                  }
                  className={cn(
                    buttonVariants({ variant: 'onDark', size: 'sm' }),
                    'flex-1 sm:flex-none',
                  )}
                >
                  {canOperateKids
                    ? 'Abrir check-in'
                    : hasKidsDependents
                      ? 'Ver meus filhos'
                      : canViewKidsAlerts
                        ? 'Central de Avisos'
                        : 'Atualizar Meu Perfil'}
                </Link>
              </div>
            </section>
          )}

          {/* Atenção agora (lista aberta com hairlines, sem cards empilhados) */}
          {canViewWorship || hasKidsRelation ? (
            <section aria-label="Atenção agora" className="flex flex-col">
              <h2 className="pb-2 text-[13px] font-semibold text-muted">
                {effectiveView === 'leadership' ? 'Atenção agora' : 'Sua rotina'}
              </h2>

              <div className="divide-y divide-border border-t border-b border-border">
                {canViewWorship ? (
                  <Link
                    to="/worship/schedules"
                    className="flex min-h-16 items-center gap-3 py-3 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-accent-bg text-accent">
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {collectingSchedule
                          ? `Escala ${String(collectingSchedule.month).padStart(2, '0')}/${collectingSchedule.year} em coleta`
                          : 'Escalas de Louvor'}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {collectingSchedule
                          ? 'Acompanhe indisponibilidades e gere opções A, B e C.'
                          : 'Consulte os cultos do mês, vagas e publicações.'}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                ) : null}

                {hasKidsRelation ? (
                  <Link
                    to={
                      !canOperateKids && !hasKidsDependents && canViewKidsAlerts
                        ? '/kids/alerts'
                        : '/kids'
                    }
                    className="flex min-h-16 items-center gap-3 py-3 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-success-bg text-success">
                      {!canOperateKids && !hasKidsDependents && canViewKidsAlerts ? (
                        <Bell className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Baby className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      {canOperateKids ? (
                        <>
                          <p className="truncate text-sm font-semibold text-ink">
                            {openKidsSession
                              ? `Infantil · ${openKidsSession.title}`
                              : 'Ministério Infantil'}
                          </p>
                          <p className="truncate text-xs text-muted">
                            {openKidsSession
                              ? `${openKidsSession.activeCheckinsCount} criança(s) presente(s) · Check-in aberto.`
                              : 'Salas por idade, check-in com código e Central de Avisos.'}
                          </p>
                        </>
                      ) : hasKidsDependents ? (
                        <>
                          <p className="truncate text-sm font-semibold text-ink">
                            {myActiveCheckins.length > 0
                              ? `Infantil · ${myActiveCheckins.length} filho(s) em sala`
                              : 'Ministério Infantil'}
                          </p>
                          <p className="truncate text-xs text-muted">
                            {myActiveCheckins.length > 0
                              ? myActiveCheckins
                                  .map((c) =>
                                    c.pickupCode ? `${c.roomName} · #${c.pickupCode}` : c.roomName,
                                  )
                                  .join(' · ')
                              : 'Acompanhe sala e código de retirada dos seus filhos.'}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="truncate text-sm font-semibold text-ink">
                            Central de Avisos
                          </p>
                          <p className="truncate text-xs text-muted">
                            Acompanhe os chamados do Ministério Infantil para o telão.
                          </p>
                        </>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                ) : null}

                {canOperateKids ? (
                  <Link
                    to="/kids/schedules"
                    className="flex min-h-16 items-center gap-3 py-3 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary">
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">Escalas do Infantil</p>
                      <p className="truncate text-xs text-muted">
                        Calendário anual por equipe, lições e material por sala.
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                ) : null}

                {canViewWorship ? (
                  <Link
                    to="/worship/repertoire"
                    className="flex min-h-16 items-center gap-3 py-3 transition-colors hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary">
                      <ListMusic className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        Repertório de Louvor
                      </p>
                      <p className="truncate text-xs text-muted">
                        Catálogo de canções, tons por ministro e alerta de repetição.
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Próximas datas */}
          {canViewWorship && upcomingServices.length > 1 ? (
            <section aria-label="Próximos cultos" className="flex flex-col gap-2.5">
              <h2 className="text-[13px] font-semibold text-muted">Próximos cultos</h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {upcomingServices.slice(1, 3).map((service) => (
                  <Link
                    key={service.id}
                    to="/worship/schedules"
                    className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-3.5 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <p className="text-xs font-medium text-muted">
                      {formatServiceDatePtBr(service.serviceDate)} · {service.startTime}
                    </p>
                    <p className="truncate text-sm font-semibold text-ink">{service.title}</p>
                    <p className="text-xs font-semibold text-primary">
                      {service.assignments.length} escalado(s)
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* Side / Pulse column */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {effectiveView === 'leadership' &&
          (canViewWorship || canOperateKids || canViewKidsAlerts) ? (
            <section
              aria-label="Pulso de hoje"
              className="flex divide-x divide-border rounded-lg border border-border bg-surface py-3.5"
            >
              {canViewWorship ? (
                <>
                  <div className="flex flex-1 flex-col gap-0.5 px-3.5">
                    <span className="text-lg font-bold tabular-nums text-ink">
                      {nextService ? nextService.startTime : '—'}
                    </span>
                    <span className="text-xs font-medium text-muted">Próximo culto</span>
                  </div>
                  <div className="flex flex-1 flex-col gap-0.5 px-3.5">
                    <span
                      className={cn(
                        'text-lg font-bold tabular-nums',
                        collectingSchedule ? 'text-accent' : 'text-ink',
                      )}
                    >
                      {schedulesQuery.data ? schedulesList.length : '—'}
                    </span>
                    <span className="text-xs font-medium text-muted">Escalas</span>
                  </div>
                </>
              ) : null}
              {canOperateKids || canViewKidsAlerts ? (
                <div className="flex flex-1 flex-col gap-0.5 px-3.5">
                  <span className="text-lg font-bold tabular-nums text-success">
                    {openKidsSession ? openKidsSession.activeCheckinsCount : '—'}
                  </span>
                  <span className="text-xs font-medium text-muted">Infantil</span>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Ações de 1 toque */}
          {hasKidsRelation ? (
            <section aria-label="Ações rápidas" className="grid grid-cols-2 gap-2.5">
              {canOperateKids ? (
                <Link
                  to="/kids"
                  className="flex min-h-16 items-center gap-2.5 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-success">
                    <Baby className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">Check-in</p>
                    <p className="truncate text-xs text-muted">
                      {openKidsSession
                        ? `${openKidsSession.activeCheckinsCount} presentes`
                        : 'Infantil'}
                    </p>
                  </div>
                </Link>
              ) : hasKidsDependents ? (
                <Link
                  to="/kids"
                  className="flex min-h-16 items-center gap-2.5 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-success">
                    <Baby className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">Meus filhos</p>
                    <p className="truncate text-xs text-muted">
                      {myActiveCheckins.length > 0
                        ? `${myActiveCheckins.length} em sala`
                        : 'Ver salinha'}
                    </p>
                  </div>
                </Link>
              ) : null}

              {canViewKidsAlerts ? (
                <Link
                  to="/kids/alerts"
                  className="flex min-h-16 items-center gap-2.5 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-bg text-accent">
                    <Bell className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">Avisos</p>
                    <p className="truncate text-xs text-muted">Telão / Holyrics</p>
                  </div>
                </Link>
              ) : null}
            </section>
          ) : null}

          {/* Família (exibido quando houver dependentes cadastrados) */}
          {dependents.length > 0 ? (
            <section
              aria-label="Minha família"
              className="flex flex-col gap-2 rounded-lg border border-warning-border bg-accent-bg p-4"
            >
              <p className="text-xs font-bold text-accent">Meus filhos e dependentes</p>
              <div className="flex flex-col gap-1.5">
                {dependents.slice(0, 3).map((dep) => {
                  const activeCheckin = myActiveCheckinByChildId.get(dep.dependentPersonId);
                  return (
                    <div
                      key={dep.dependentPersonId}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <p className="text-sm font-semibold text-ink">{dep.fullName}</p>
                      {activeCheckin ? (
                        <Badge variant="success" dot>
                          {activeCheckin.pickupCode
                            ? `${activeCheckin.roomName} · #${activeCheckin.pickupCode}`
                            : activeCheckin.roomName}
                        </Badge>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {myActiveCheckins.length > 0 ? (
                  <Link
                    to={myKidsTarget}
                    className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    Ver sala e código
                  </Link>
                ) : null}
                <Link
                  to="/profile"
                  className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Gerenciar cuidados e perfil
                </Link>
              </div>
            </section>
          ) : null}

          {/* Atalhos da igreja */}
          <section aria-label="Atalhos da igreja" className="flex flex-col gap-2">
            <h2 className="text-[13px] font-semibold text-muted">Atalhos</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {showPeopleDirectory ? (
                <Link
                  to="/people"
                  className="flex items-center gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm font-semibold text-ink transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Users className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">Pessoas</span>
                </Link>
              ) : null}
              {canManageUsers ? (
                <Link
                  to="/users"
                  className="flex items-center gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm font-semibold text-ink transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Shield className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">Acessos</span>
                </Link>
              ) : null}
              {canViewWorship ? (
                <Link
                  to="/worship/team"
                  className="flex items-center gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm font-semibold text-ink transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Users className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">Equipe</span>
                </Link>
              ) : null}
              <Link
                to="/profile"
                className="flex items-center gap-2.5 rounded-lg border border-border bg-surface p-3 text-sm font-semibold text-ink transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <UserCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">Meu Perfil</span>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
