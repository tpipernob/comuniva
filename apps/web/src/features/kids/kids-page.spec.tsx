import {
  ChurchRole,
  GuardianRelationship,
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  type KidsCheckinDto,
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
const ROOM_ID = '550e8400-e29b-41d4-a716-446655440030';
const SESSION_ID = '550e8400-e29b-41d4-a716-446655440040';
const CHECKIN_ID = '550e8400-e29b-41d4-a716-446655440050';
const CHILD_ID = '550e8400-e29b-41d4-a716-446655440021';
const PARENT_ID = '550e8400-e29b-41d4-a716-446655440020';

const ROOM: KidsRoomDto = {
  id: ROOM_ID,
  churchId: CHURCH_ID,
  name: 'Jardim',
  slug: 'jardim',
  minAgeYears: 3,
  maxAgeYears: 5,
  displayOrder: 20,
  capacity: 15,
  notes: null,
  isActive: true,
  createdAt: '2026-12-20T12:00:00.000Z',
  updatedAt: '2026-12-20T12:00:00.000Z',
};

const SESSION: KidsSessionSummaryDto = {
  id: SESSION_ID,
  churchId: CHURCH_ID,
  title: 'Culto Domingo Manhã',
  sessionDate: '2026-12-20',
  startTime: '09:30',
  status: KidsSessionStatus.OPEN,
  notes: null,
  activeCheckinsCount: 1,
  checkedOutCount: 0,
  totalCheckinsCount: 1,
  visitorsCount: 0,
  pendingAlertsCount: 0,
  roomBreakdown: [
    { roomId: ROOM_ID, roomName: 'Jardim', activeCount: 1, checkedOutCount: 0, totalCount: 1 },
  ],
  closedAt: null,
  createdAt: '2026-12-20T12:00:00.000Z',
  updatedAt: '2026-12-20T12:00:00.000Z',
};

const CHECKIN: KidsCheckinDto = {
  id: CHECKIN_ID,
  churchId: CHURCH_ID,
  sessionId: SESSION_ID,
  childPersonId: CHILD_ID,
  childFullName: 'Pedro Henrique Silva',
  childDisplayName: 'Pedro',
  childBirthDate: '2022-05-10',
  childAgeYears: 4,
  childAffiliation: PersonAffiliation.CHURCH,
  roomId: ROOM_ID,
  roomName: 'Jardim',
  pickupNumber: 1,
  pickupCode: '01',
  status: KidsCheckinStatus.CHECKED_IN,
  care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
  internalNotes: null,
  guardians: [
    {
      linkId: '550e8400-e29b-41d4-a716-446655440090',
      guardianPersonId: PARENT_ID,
      fullName: 'Carlos Silva',
      displayName: 'Carlos',
      phone: '11999990000',
      relationship: GuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
    },
  ],
  droppedOffByPersonId: PARENT_ID,
  droppedOffByName: 'Carlos Silva',
  checkedInAt: '2026-12-20T12:30:00.000Z',
  checkedOutByPersonId: null,
  checkedOutByName: null,
  checkedOutAt: null,
  checkinNotes: null,
  activeAlert: null,
};

const DETAIL: KidsSessionDetailDto = {
  session: SESSION,
  rooms: [ROOM],
  checkins: [CHECKIN],
  activeAlerts: [],
};

describe('KidsPage (/kids)', () => {
  it('shows restricted state to non-team MEMBER without firing protected queries', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/kids/me/access') {
        return {
          canManageKids: false,
          canOperateKids: false,
          canViewAlerts: false,
          canEditAlertSettings: false,
          role: null,
        } as never;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });
    expect(await screen.findByText('Acesso restrito à equipe')).toBeInTheDocument();
  });

  it('redirects MEDIA-only user to /kids/alerts', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('media@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: false,
            canOperateKids: false,
            canViewAlerts: true,
            canEditAlertSettings: false,
            role: KidsTeamRole.MEDIA,
          } as never;
        }
        if (path.startsWith('/kids/alerts')) return { data: [] } as never;
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });
    expect(await screen.findByRole('heading', { name: 'Central de Avisos' })).toBeInTheDocument();
  });

  it('renders open session with allergy badge, triggers alert, checks out, and shows ADMIN privacy settings', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const postMock = vi.fn(async (path: string) => {
      if (path === `/kids/checkins/${CHECKIN_ID}/alerts`) {
        return {
          id: '550e8400-e29b-41d4-a716-446655440060',
          churchId: CHURCH_ID,
          sessionId: SESSION_ID,
          checkinId: CHECKIN_ID,
          roomId: ROOM_ID,
          roomName: 'Jardim',
          pickupCode: '01',
          reason: KidsAlertReason.CRYING,
          internalNote: null,
          displayMessage: 'Ministério Infantil (Jardim) — Código #01, favor comparecer',
          displayModeSnapshot: KidsAlertDisplayMode.CODE_ONLY,
          durationSeconds: 20,
          status: KidsAlertStatus.PENDING,
          triggeredAt: '2026-12-20T12:40:00.000Z',
          displayedAt: null,
          displayedBySource: null,
          resolvedAt: null,
        } as never;
      }
      if (path === `/kids/checkins/${CHECKIN_ID}/checkout`) {
        return { ...CHECKIN, status: KidsCheckinStatus.CHECKED_OUT } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string) => {
      if (path === '/kids/settings') {
        return {
          churchId: CHURCH_ID,
          alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
          alertPrefix: 'Ministério Infantil',
          alertDefaultDurationSeconds: 20,
          updatedAt: '2026-12-20T12:45:00.000Z',
        } as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: true,
            canOperateKids: true,
            canViewAlerts: true,
            canEditAlertSettings: true,
            role: null,
          } as never;
        }
        if (path === '/kids/sessions') return { data: [SESSION] } as never;
        if (path === '/kids/rooms') return { data: [ROOM] } as never;
        if (path === `/kids/sessions/${SESSION_ID}`) return DETAIL as never;
        if (path === '/kids/team') return { members: [], eligiblePeople: [] } as never;
        if (path === '/holyrics-bridge') return { data: [] } as never;
        if (path === '/kids/settings') {
          return {
            churchId: CHURCH_ID,
            alertDisplayMode: KidsAlertDisplayMode.CODE_ONLY,
            alertPrefix: 'Ministério Infantil',
            alertDefaultDurationSeconds: 20,
            updatedAt: null,
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(screen.getByText(/Alergia: Amendoim/)).toBeInTheDocument();

    // Trigger alert
    await user.click(screen.getByRole('button', { name: 'Chamar pais' }));
    const alertDialog = await screen.findByRole('dialog');
    await user.click(within(alertDialog).getByRole('button', { name: 'Chamar pais no telão' }));
    expect(await screen.findByText(/Aviso enviado para o telão/)).toBeInTheDocument();

    // Checkout
    await user.click(screen.getByRole('button', { name: 'Registrar retirada' }));
    const outDialog = await screen.findByRole('dialog');
    await user.click(within(outDialog).getByRole('button', { name: 'Confirmar retirada' }));
    expect(await screen.findByText(/Retirada registrada/)).toBeInTheDocument();

    // Settings tab (ADMIN)
    await user.click(screen.getByRole('button', { name: 'Configuração' }));
    expect(await screen.findByText('Privacidade do Telão (ADMIN)')).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText('Modo de exibição'),
      KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
    );
    await user.click(screen.getByRole('button', { name: 'Salvar privacidade' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        '/kids/settings',
        expect.objectContaining({ alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME }),
        expect.anything(),
      );
    });
  });
});
