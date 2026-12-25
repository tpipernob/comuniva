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
    expect(await screen.findByText('Área do Ministério Infantil')).toBeInTheDocument();
    expect(screen.getByText(/cadastre-os em Meu Perfil/i)).toBeInTheDocument();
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
        if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true')
          return { data: [SESSION] } as never;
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

  it('shows only cancel for registered child and both edit and cancel for visitor child', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const VISITOR_CHECKIN_ID = '550e8400-e29b-41d4-a716-446655440051';
    const VISITOR_CHILD_ID = '550e8400-e29b-41d4-a716-446655440022';
    const VISITOR_GUARDIAN_ID = '550e8400-e29b-41d4-a716-446655440023';

    const visitorCheckin: KidsCheckinDto = {
      ...CHECKIN,
      id: VISITOR_CHECKIN_ID,
      childPersonId: VISITOR_CHILD_ID,
      childFullName: 'Sofia Costa',
      childDisplayName: null,
      childAffiliation: PersonAffiliation.VISITOR,
      pickupNumber: 2,
      pickupCode: '02',
      care: { allergies: null, medicalNotes: null, specialNeeds: null },
      guardians: [
        {
          linkId: '550e8400-e29b-41d4-a716-446655440091',
          guardianPersonId: VISITOR_GUARDIAN_ID,
          fullName: 'Fernanda Costa',
          displayName: null,
          phone: '11988887777',
          relationship: GuardianRelationship.PARENT,
          isPrimary: true,
          canPickup: true,
        },
      ],
    };

    const postMock = vi.fn(async (path: string) => {
      if (path === `/kids/checkins/${CHECKIN_ID}/cancel`) {
        return { ...CHECKIN, status: KidsCheckinStatus.CANCELLED } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string) => {
      if (path === `/kids/checkins/${VISITOR_CHECKIN_ID}/visitor`) {
        return { ...visitorCheckin, childFullName: 'Sofia Oliveira' } as never;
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
        if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true')
          return { data: [SESSION] } as never;
        if (path === '/kids/rooms') return { data: [ROOM] } as never;
        if (path === `/kids/sessions/${SESSION_ID}`) {
          return {
            ...DETAIL,
            checkins: [CHECKIN, visitorCheckin],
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
    expect(screen.getByText('Sofia Costa')).toBeInTheDocument();

    // Only the visitor card renders "Editar visitante"
    expect(screen.getAllByRole('button', { name: 'Editar visitante' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Cancelar check-in' })).toHaveLength(2);

    // Edit visitor
    await user.click(screen.getByRole('button', { name: 'Editar visitante' }));
    const editDialog = await screen.findByRole('dialog');
    const childNameInput = within(editDialog).getByLabelText('Nome da criança');
    await user.clear(childNameInput);
    await user.type(childNameInput, 'Sofia Oliveira');
    const phoneInput = within(editDialog).getByLabelText('WhatsApp / Telefone');
    await user.clear(phoneInput);
    await user.type(phoneInput, '11977776666');
    await user.click(within(editDialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/kids/checkins/${VISITOR_CHECKIN_ID}/visitor`,
        expect.objectContaining({
          childFullName: 'Sofia Oliveira',
          guardianPhone: '11977776666',
        }),
        expect.anything(),
      );
    });
    expect(await screen.findByText('Dados do visitante atualizados.')).toBeInTheDocument();

    // Cancel registered child check-in (first button corresponds to Pedro)
    const cancelButtons = screen.getAllByRole('button', { name: 'Cancelar check-in' });
    await user.click(cancelButtons[0]!);
    const cancelDialog = await screen.findByRole('dialog');
    expect(within(cancelDialog).getByText(/Pedro Henrique Silva/)).toBeInTheDocument();
    await user.click(within(cancelDialog).getByRole('button', { name: 'Confirmar cancelamento' }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        `/kids/checkins/${CHECKIN_ID}/cancel`,
        undefined,
        expect.anything(),
      );
    });
    expect(
      await screen.findByText('Check-in de Pedro Henrique Silva (#01) cancelado.'),
    ).toBeInTheDocument();
  });

  it('shows parent view with active room, pickup code, alert banner, and allergies for parent MEMBER', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('pai@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: false,
            canOperateKids: false,
            canViewAlerts: false,
            canEditAlertSettings: false,
            hasKidsDependents: true,
            role: null,
          } as never;
        }
        if (path === '/kids/me/checkins') {
          return {
            activeCheckins: [
              {
                id: CHECKIN_ID,
                sessionId: SESSION_ID,
                sessionTitle: 'Culto Domingo Manhã',
                sessionDate: '2026-12-20',
                sessionStartTime: '09:30',
                sessionStatus: KidsSessionStatus.OPEN,
                childPersonId: CHILD_ID,
                childFullName: 'Pedro Henrique Silva',
                childDisplayName: 'Pedro',
                roomId: ROOM_ID,
                roomName: 'Jardim',
                pickupNumber: 4,
                pickupCode: '04',
                status: KidsCheckinStatus.CHECKED_IN,
                droppedOffByName: 'Carlos Silva',
                checkedInAt: '2026-12-20T12:30:00.000Z',
                checkedOutByName: null,
                checkedOutAt: null,
                checkinNotes: null,
                care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
                activeAlert: {
                  id: '550e8400-e29b-41d4-a716-446655440060',
                  status: KidsAlertStatus.PENDING,
                  displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
                  triggeredAt: '2026-12-20T12:40:00.000Z',
                  displayedAt: null,
                },
              },
            ],
            recentCheckouts: [],
            children: [
              {
                childPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
              },
            ],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(screen.getByText('Jardim')).toBeInTheDocument();
    expect(screen.getAllByText('#04').length).toBeGreaterThan(0);
    expect(screen.getByText('A equipe do Infantil está chamando você!')).toBeInTheDocument();
    expect(screen.getByText(/Alergia: Amendoim/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chamar pais' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar retirada' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Central de Avisos' })).not.toBeInTheDocument();
  });

  it('shows empty state and registered children list for parent MEMBER with no active check-in', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('pai@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: false,
            canOperateKids: false,
            canViewAlerts: false,
            canEditAlertSettings: false,
            hasKidsDependents: true,
            role: null,
          } as never;
        }
        if (path === '/kids/me/checkins') {
          return {
            activeCheckins: [],
            recentCheckouts: [],
            children: [
              {
                childPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                care: { allergies: null, medicalNotes: null, specialNeeds: null },
              },
            ],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Nenhuma criança em sala neste momento')).toBeInTheDocument();
    expect(screen.getByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gerenciar filhos e cuidados' })).toHaveAttribute(
      'href',
      '/profile',
    );
  });

  it('shows Meus filhos tab for ADMIN who also has registered dependents and supports ?tab=my-kids', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin-pai@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });
    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: true,
            canOperateKids: true,
            canViewAlerts: true,
            canEditAlertSettings: true,
            hasKidsDependents: true,
            role: null,
          } as never;
        }
        if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true') {
          return { data: [SESSION] } as never;
        }
        if (path === '/kids/rooms') return { data: [ROOM] } as never;
        if (path === `/kids/sessions/${SESSION_ID}`) return DETAIL as never;
        if (path === '/kids/me/checkins') {
          return {
            activeCheckins: [
              {
                id: CHECKIN_ID,
                sessionId: SESSION_ID,
                sessionTitle: 'Culto Domingo Manhã',
                sessionDate: '2026-12-20',
                sessionStartTime: '09:30',
                sessionStatus: KidsSessionStatus.OPEN,
                childPersonId: CHILD_ID,
                childFullName: 'Pedro Henrique Silva',
                childDisplayName: 'Pedro',
                roomId: ROOM_ID,
                roomName: 'Jardim',
                pickupNumber: 4,
                pickupCode: '04',
                status: KidsCheckinStatus.CHECKED_IN,
                droppedOffByName: 'Carlos Silva',
                checkedInAt: '2026-12-20T12:30:00.000Z',
                checkedOutByName: null,
                checkedOutAt: null,
                checkinNotes: null,
                care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
                activeAlert: null,
              },
            ],
            recentCheckouts: [],
            children: [
              {
                childPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
              },
            ],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/kids?tab=my-kids'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByRole('button', { name: 'Meus filhos' })).toBeInTheDocument();
    expect(await screen.findByText('Em sala agora')).toBeInTheDocument();
    expect(screen.getByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(screen.getAllByText('#04').length).toBeGreaterThan(0);
  });
});
