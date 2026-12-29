import {
  ChurchRole,
  KidsRoomCheckinMode,
  KidsSessionStatus,
  KidsTeamRole,
  getZonedDateParts,
  type KidsRoomDto,
  type KidsSessionDetailDto,
  type KidsSessionSummaryDto,
} from '@comuniva/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const JARDIM_ID = '550e8400-e29b-41d4-a716-446655440030';
const JUNIORES_ID = '550e8400-e29b-41d4-a716-446655440031';
const INACTIVE_ROOM_ID = '550e8400-e29b-41d4-a716-446655440032';
const SESSION_ID = '550e8400-e29b-41d4-a716-446655440040';
const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440060';

const ROOMS: KidsRoomDto[] = [
  {
    id: JARDIM_ID,
    churchId: CHURCH_ID,
    name: 'Jardim',
    slug: 'jardim',
    minAgeYears: 3,
    maxAgeYears: 5,
    displayOrder: 10,
    capacity: 15,
    notes: null,
    checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
    isActive: true,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  },
  {
    id: JUNIORES_ID,
    churchId: CHURCH_ID,
    name: 'Juniores',
    slug: 'juniores',
    minAgeYears: 9,
    maxAgeYears: 11,
    displayOrder: 20,
    capacity: 20,
    notes: null,
    checkinMode: KidsRoomCheckinMode.ATTENDANCE,
    isActive: true,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  },
  {
    id: INACTIVE_ROOM_ID,
    churchId: CHURCH_ID,
    name: 'Sala Antiga',
    slug: 'sala-antiga',
    minAgeYears: 6,
    maxAgeYears: 8,
    displayOrder: 30,
    capacity: null,
    notes: null,
    checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
    isActive: false,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
  },
];

const OPEN_SESSION: KidsSessionSummaryDto = {
  id: SESSION_ID,
  churchId: CHURCH_ID,
  title: 'Culto Domingo Manhã',
  sessionDate: '2026-12-29',
  startTime: '09:30',
  status: KidsSessionStatus.OPEN,
  notes: null,
  scheduleId: SCHEDULE_ID,
  autoCloseTime: '12:00',
  scheduledCloseAt: null,
  safetyCloseAt: null,
  openedAutomatically: true,
  closeReason: null,
  isAwaitingCheckoutClose: false,
  isHiddenFromHistory: false,
  extendedMinutesTotal: 0,
  canCancelOpening: false,
  scheduledOpenTime: '09:00',
  activeCheckinsCount: 0,
  pendingPickupCheckinsCount: 0,
  checkedOutCount: 0,
  totalCheckinsCount: 0,
  visitorsCount: 0,
  pendingAlertsCount: 0,
  roomBreakdown: [],
  closedAt: null,
  createdAt: '2026-12-29T12:00:00.000Z',
  updatedAt: '2026-12-29T12:00:00.000Z',
};

const SESSION_DETAIL: KidsSessionDetailDto = {
  session: OPEN_SESSION,
  rooms: ROOMS,
  checkins: [],
  activeAlerts: [],
};

function createShortcutApiClient(options?: {
  role?: ChurchRole;
  canOperateKids?: boolean;
  canManageKids?: boolean;
  canViewAlerts?: boolean;
  hasKidsDependents?: boolean;
  kidsRole?: KidsTeamRole | null;
  hasOpenSession?: boolean;
  todayScheduledRoomIds?: string[];
}) {
  let hasOpenSession = options?.hasOpenSession ?? true;
  const canOperateKids = options?.canOperateKids ?? true;
  const canManageKids = options?.canManageKids ?? false;
  const canViewAlerts = options?.canViewAlerts ?? canOperateKids;
  const hasKidsDependents = options?.hasKidsDependents ?? false;
  const todayIso = getZonedDateParts(new Date(), 'America/Sao_Paulo').dateIso;
  const scheduledRooms = (options?.todayScheduledRoomIds ?? []).map((roomId) => {
    const room = ROOMS.find((r) => r.id === roomId);
    return {
      roomId,
      roomName: room?.name ?? 'Sala',
      lessonTitle: 'Lição de hoje',
      materialStatus: 'DELIVERED',
      materialUrl: null,
    };
  });

  const getMock = vi.fn(async (path: string) => {
    if (path === '/auth/me') {
      return createMockAuthSessionDto({
        role: options?.role ?? ChurchRole.MEMBER,
        access: {
          worship: { canView: false, canManage: false, role: null },
          kids: {
            canOperate: canOperateKids,
            canManage: canManageKids,
            canViewAlerts,
            canEditAlertSettings: false,
            hasKidsDependents,
            role: options?.kidsRole ?? (canOperateKids ? KidsTeamRole.VOLUNTEER : null),
          },
          canManagePeople: false,
          canManageUsers: false,
        },
      }) as never;
    }
    if (path === '/kids/me/access') {
      return {
        canManageKids,
        canOperateKids,
        canViewAlerts,
        canEditAlertSettings: false,
        hasKidsDependents,
        role: options?.kidsRole ?? (canOperateKids ? KidsTeamRole.VOLUNTEER : null),
        personId: '550e8400-e29b-41d4-a716-446655440099',
      } as never;
    }
    if (path === '/kids/rooms') {
      return { data: ROOMS } as never;
    }
    if (path.startsWith('/kids/sessions')) {
      if (path.startsWith(`/kids/sessions/${SESSION_ID}`)) {
        return SESSION_DETAIL as never;
      }
      return {
        data: hasOpenSession ? [OPEN_SESSION] : [],
        activeSessionDetail: hasOpenSession ? SESSION_DETAIL : null,
        nextScheduledSession: hasOpenSession
          ? null
          : {
              scheduleId: SCHEDULE_ID,
              title: 'Culto Domingo Manhã',
              dayOfWeek: 0,
              sessionDate: todayIso,
              openTime: '09:00',
              startTime: '09:30',
              autoCloseTime: '12:00',
              opensAt: '2026-12-29T12:00:00.000Z',
              scheduledCloseAt: '2026-12-29T15:00:00.000Z',
              isToday: true,
            },
      } as never;
    }
    if (path.startsWith('/kids/children')) {
      return { data: [] } as never;
    }
    if (path === '/kids/me/checkins') {
      return { activeCheckins: [], recentCheckouts: [] } as never;
    }
    if (path === '/kids/me/children/care') {
      return { data: [] } as never;
    }
    if (path.startsWith('/kids/alerts')) {
      return { data: [] } as never;
    }
    if (path === '/kids/settings') {
      return {
        alertDisplayMode: 'CODE_ONLY',
        alertPrefix: 'Ministério Infantil',
        alertDefaultDurationSeconds: 20,
      } as never;
    }
    if (path === '/kids-scheduling/me/upcoming') {
      return {
        assignments:
          scheduledRooms.length > 0
            ? [
                {
                  occurrenceId: '550e8400-e29b-41d4-a716-446655440070',
                  scheduleId: '550e8400-e29b-41d4-a716-446655440071',
                  serviceDate: todayIso,
                  startTime: '09:30',
                  title: 'Culto Domingo Manhã',
                  teamId: '550e8400-e29b-41d4-a716-446655440072',
                  teamName: 'Equipe Azul',
                  teamColorHex: '#2563EB',
                  rooms: scheduledRooms,
                },
              ]
            : [],
      } as never;
    }
    if (path.startsWith('/kids-scheduling/by-date')) {
      return { occurrences: [] } as never;
    }
    throw new Error(`Unexpected GET path: ${path}`);
  });

  const postMock = vi.fn(async (path: string) => {
    if (path === `/kids/schedules/${SCHEDULE_ID}/open-now`) {
      hasOpenSession = true;
      return OPEN_SESSION as never;
    }
    throw new Error(`Unexpected POST path: ${path}`);
  });

  const apiClient: ApiClient = {
    get: getMock as ApiClient['get'],
    post: postMock as ApiClient['post'],
    put: vi.fn() as ApiClient['put'],
    patch: vi.fn() as ApiClient['patch'],
    delete: vi.fn() as ApiClient['delete'],
  };

  return { apiClient, getMock, postMock };
}

describe('KidsCheckinShortcutPage (/checkin and /checkin/:roomRef)', () => {
  it('opens QuickCheckinSheet in registered mode for a PICKUP_CODE room via /checkin/:slug', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
    const { apiClient } = createShortcutApiClient({ hasOpenSession: true });

    renderAuthApp({
      initialEntries: ['/checkin/jardim'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Novo Check-in')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Buscar criança ou responsável')).toBeInTheDocument();
  });

  it('opens QuickCheckinSheet in batch mode (Fazer chamada) for an ATTENDANCE room via stable id', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
    const { apiClient } = createShortcutApiClient({ hasOpenSession: true });

    renderAuthApp({
      initialEntries: [`/checkin/${JUNIORES_ID}`],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Fazer chamada/i)).toBeInTheDocument();
  });

  it('auto-selects single scheduled room today on /checkin and opens its check-in mode', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
    const { apiClient } = createShortcutApiClient({
      hasOpenSession: true,
      todayScheduledRoomIds: [JUNIORES_ID],
    });

    renderAuthApp({
      initialEntries: ['/checkin'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Fazer chamada/i)).toBeInTheDocument();
  });

  it('falls back to all rooms with a warning when room slug is inactive or unknown', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
    const { apiClient } = createShortcutApiClient({ hasOpenSession: true });

    renderAuthApp({
      initialEntries: ['/checkin/sala-antiga'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByText(
        'A sala do atalho não foi encontrada ou está inativa. Exibindo todas as salas.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('shows early-arrival prompt when no session is open and auto-opens check-in right after confirming opening', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
    const { apiClient, postMock } = createShortcutApiClient({ hasOpenSession: false });

    renderAuthApp({
      initialEntries: ['/checkin/jardim'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Nenhum culto aberto ainda')).toBeInTheDocument();
    const openBtn = screen.getByRole('button', {
      name: 'Abrir Culto Domingo Manhã e iniciar check-in',
    });
    await user.click(openBtn);

    const confirmDialog = await screen.findByRole('dialog');
    expect(within(confirmDialog).getByText('Confirmar abertura do culto')).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole('button', { name: 'Confirmar abertura' }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        `/kids/schedules/${SCHEDULE_ID}/open-now`,
        {},
        expect.anything(),
      );
    });

    const checkinDialog = await screen.findByRole('dialog');
    expect(within(checkinDialog).getByText('Novo Check-in')).toBeInTheDocument();
  });

  it('routes MEDIA users directly to /kids/alerts without loading operational rooms', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('midia@igreja.com'));
    const { apiClient, getMock } = createShortcutApiClient({
      canOperateKids: false,
      canViewAlerts: true,
      hasKidsDependents: false,
      kidsRole: KidsTeamRole.MEDIA,
    });

    renderAuthApp({
      initialEntries: ['/checkin/jardim'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByRole('heading', { name: 'Central de Avisos' })).toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalledWith('/kids/rooms', expect.anything());
  });

  it('routes parents without Kids team role to ParentKidsView without calling /kids/rooms', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('pai@igreja.com'));
    const { apiClient, getMock } = createShortcutApiClient({
      canOperateKids: false,
      canViewAlerts: false,
      hasKidsDependents: true,
      kidsRole: null,
    });

    renderAuthApp({
      initialEntries: ['/checkin/jardim'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByText('Acompanhe em qual sala seus filhos estão e o código de retirada.'),
    ).toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalledWith('/kids/rooms', expect.anything());
  });
});
