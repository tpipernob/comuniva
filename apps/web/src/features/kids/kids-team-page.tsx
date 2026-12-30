import {
  APP_BRAND,
  ChurchRole,
  KidsRoomCheckinMode,
  KidsTeamRole,
  type KidsRoomDto,
} from '@comuniva/shared';
import { Calendar, Plus, QrCode, Search, Sparkles, UserPlus } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-context';
import { useKidsAccessQuery } from './kids-access-hook';
import {
  KIDS_ROOM_CHECKIN_MODE_LABELS,
  KIDS_TEAM_ROLE_LABELS,
  getKidsErrorMessage,
} from './kids-helpers';
import {
  useAddKidsTeamMemberMutation,
  useKidsRoomsQuery,
  useKidsTeamQuery,
  useSeedKidsRoomsMutation,
  useUpdateKidsTeamMemberMutation,
} from './kids-hooks';
import { KidsRoomSheet } from './kids-room-sheet';
import { KidsSubNav } from './kids-subnav';

const KidsCheckinShortcutsModal = lazy(() =>
  import('./kids-checkin-shortcuts-modal').then((m) => ({
    default: m.KidsCheckinShortcutsModal,
  })),
);

type TeamPageTab = 'volunteers' | 'rooms';
type MemberFilter = 'ALL' | 'ACTIVE' | 'INACTIVE' | KidsTeamRole;

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function KidsTeamPage() {
  const { role, church, access } = useAuth();
  const [searchParams] = useSearchParams();
  const isAdmin = role === ChurchRole.ADMIN;
  const kidsAccessQuery = useKidsAccessQuery(role === ChurchRole.MEMBER && !access);

  const canOperateKids =
    isAdmin || Boolean(access?.kids.canOperate ?? kidsAccessQuery.data?.canOperateKids);
  const canManageKids =
    isAdmin || Boolean(access?.kids.canManage ?? kidsAccessQuery.data?.canManageKids);

  const [tab, setTab] = useState<TeamPageTab>(() =>
    searchParams.get('tab') === 'rooms' ? 'rooms' : 'volunteers',
  );
  const [addSearch, setAddSearch] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<KidsTeamRole>(KidsTeamRole.VOLUNTEER);
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('ALL');
  const [roomSheetOpen, setRoomSheetOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<KidsRoomDto | null>(null);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  const teamQuery = useKidsTeamQuery(canManageKids);
  const roomsQuery = useKidsRoomsQuery(canManageKids);
  const addTeamMutation = useAddKidsTeamMemberMutation();
  const updateTeamMutation = useUpdateKidsTeamMemberMutation();
  const seedRoomsMutation = useSeedKidsRoomsMutation();

  const filteredEligible = useMemo(() => {
    const people = teamQuery.data?.eligiblePeople ?? [];
    const term = normalizeSearch(addSearch);
    if (!term) return [];
    return people.filter((p) => {
      const full = normalizeSearch(p.fullName);
      const display = normalizeSearch(p.displayName ?? '');
      return full.includes(term) || display.includes(term);
    });
  }, [teamQuery.data?.eligiblePeople, addSearch]);

  const filteredMembers = useMemo(() => {
    const members = teamQuery.data?.members ?? [];
    switch (memberFilter) {
      case 'ACTIVE':
        return members.filter((m) => m.isActive);
      case 'INACTIVE':
        return members.filter((m) => !m.isActive);
      case KidsTeamRole.LEADER:
      case KidsTeamRole.VOLUNTEER:
      case KidsTeamRole.MEDIA:
        return members.filter((m) => m.role === memberFilter);
      case 'ALL':
      default:
        return members;
    }
  }, [teamQuery.data?.members, memberFilter]);

  if (!isAdmin && !access && kidsAccessQuery.isLoading) {
    return (
      <AppShell>
        <div className="py-12 text-center text-sm text-muted">Carregando permissões...</div>
      </AppShell>
    );
  }

  if (!canManageKids) {
    return <Navigate to={canOperateKids ? '/kids' : '/'} replace />;
  }

  const rooms = roomsQuery.data?.data ?? [];

  async function handleAddMember(personId: string, fullName: string) {
    setFeedback(null);
    try {
      await addTeamMutation.mutateAsync({ personId, role: newMemberRole });
      setAddSearch('');
      setFeedback({
        variant: 'success',
        message: `${fullName} adicionado(a) como ${KIDS_TEAM_ROLE_LABELS[newMemberRole]}.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível adicionar à equipe.'),
      });
    }
  }

  return (
    <AppShell>
      <KidsSubNav />

      <PageHeader
        subtitle="Ministério Infantil"
        title="Equipe e Salas"
        action={
          <Link to="/kids/schedules" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Ir para Escalas</span>
          </Link>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

      <div className="max-w-sm">
        <SegmentedTabs
          ariaLabel="Seções de Equipe e Salas"
          items={[
            { id: 'volunteers', label: 'Voluntários' },
            { id: 'rooms', label: 'Salas' },
          ]}
          activeId={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'volunteers' ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Adicionar pessoa à equipe</CardTitle>
              <CardDescription>
                Busque uma pessoa cadastrada na igreja para vinculá-la ao Ministério Infantil.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label="Buscar pessoa para adicionar ao Infantil"
                    value={addSearch}
                    onChange={(e) => setAddSearch(e.target.value)}
                    placeholder="Digite o nome da pessoa..."
                    className="pl-9"
                  />
                </div>
                <select
                  aria-label="Papel no infantil"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as KidsTeamRole)}
                  className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink sm:w-44"
                >
                  {Object.entries(KIDS_TEAM_ROLE_LABELS)
                    .filter(([value]) => isAdmin || value !== KidsTeamRole.LEADER)
                    .map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>

              {addSearch.trim().length > 0 ? (
                filteredEligible.length === 0 ? (
                  <p className="rounded-lg border border-border bg-bg px-3 py-4 text-center text-xs text-muted">
                    Nenhuma pessoa elegível encontrada para &ldquo;{addSearch.trim()}&rdquo;.
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-lg border border-border bg-bg">
                    {filteredEligible.slice(0, 12).map((person) => (
                      <div
                        key={person.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{person.fullName}</p>
                          {person.displayName && person.displayName !== person.fullName ? (
                            <p className="truncate text-xs text-muted">{person.displayName}</p>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={addTeamMutation.isPending}
                          onClick={() => void handleAddMember(person.id, person.fullName)}
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Adicionar</span>
                        </Button>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">Integrantes do Infantil</CardTitle>
                <Badge variant="outline">
                  {(teamQuery.data?.members ?? []).filter((m) => m.isActive).length} ativo(s)
                </Badge>
              </div>
              {!isAdmin ? (
                <CardDescription>
                  Somente administradores podem promover, alterar ou desativar líderes do Ministério
                  Infantil.
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['ALL', 'Todos'],
                    ['ACTIVE', 'Ativos'],
                    ['INACTIVE', 'Inativos'],
                    [KidsTeamRole.LEADER, 'Líder'],
                    [KidsTeamRole.VOLUNTEER, 'Voluntário'],
                    [KidsTeamRole.MEDIA, 'Mídia'],
                  ] as const
                ).map(([value, label]) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={memberFilter === value ? 'primary' : 'outline'}
                    onClick={() => setMemberFilter(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              {teamQuery.isLoading ? (
                <p className="py-6 text-center text-sm text-muted">Carregando equipe...</p>
              ) : filteredMembers.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  Nenhum integrante encontrado neste filtro.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {filteredMembers.map((member) => {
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
                              if (nextRole === member.role) return;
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
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Salas por faixa etária</CardTitle>
                <CardDescription>
                  Usadas tanto no check-in automático quanto na distribuição das equipes de rodízio.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setShortcutsModalOpen(true)}>
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>QR Codes e Links</span>
                </Button>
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
            {roomsQuery.isLoading ? (
              <p className="py-6 text-center text-sm text-muted">Carregando salas...</p>
            ) : rooms.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Nenhuma sala cadastrada ainda.</p>
            ) : (
              rooms.map((room) => (
                <div
                  key={room.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{room.name}</p>
                      <Badge variant={room.isActive ? 'primary' : 'warning'}>
                        {room.isActive ? 'Ativa' : 'Inativa'}
                      </Badge>
                      <Badge
                        variant={
                          room.checkinMode === KidsRoomCheckinMode.ATTENDANCE
                            ? 'secondary'
                            : 'outline'
                        }
                      >
                        {KIDS_ROOM_CHECKIN_MODE_LABELS[room.checkinMode]}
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
      )}

      <KidsRoomSheet
        isOpen={roomSheetOpen}
        room={editingRoom}
        onClose={() => setRoomSheetOpen(false)}
        onSaved={(message) => {
          setRoomSheetOpen(false);
          setFeedback({ variant: 'success', message });
        }}
      />
      {shortcutsModalOpen ? (
        <Suspense fallback={null}>
          <KidsCheckinShortcutsModal
            isOpen={shortcutsModalOpen}
            churchName={church?.name ?? APP_BRAND.name}
            rooms={rooms}
            onClose={() => setShortcutsModalOpen(false)}
          />
        </Suspense>
      ) : null}
    </AppShell>
  );
}
