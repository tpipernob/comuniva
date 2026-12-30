import {
  ChurchRole,
  GuardianRelationship,
  KidsAlertDisplayMode,
  KidsAlertReason,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsRoomCheckinMode,
  KidsSessionCloseReason,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  type KidsCheckinDto,
  type KidsRoomDto,
  type KidsServiceScheduleDto,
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
  checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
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
  scheduleId: null,
  autoCloseTime: null,
  scheduledCloseAt: null,
  safetyCloseAt: null,
  openedAutomatically: false,
  closeReason: null,
  isAwaitingCheckoutClose: false,
  isHiddenFromHistory: false,
  extendedMinutesTotal: 0,
  canCancelOpening: false,
  scheduledOpenTime: null,
  activeCheckinsCount: 1,
  pendingPickupCheckinsCount: 1,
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
  checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
  pickupNumber: 1,
  pickupCode: '01',
  status: KidsCheckinStatus.CHECKED_IN,
  care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
  defaultRoomId: null,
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
    await user.click(screen.getByRole('button', { name: 'Chamar pais no telão' }));
    const alertDialog = await screen.findByRole('dialog');
    expect(
      within(alertDialog).getByRole('heading', { name: 'Chamar pais no telão da igreja' }),
    ).toBeInTheDocument();
    await user.click(within(alertDialog).getByRole('button', { name: 'Chamar pais no telão' }));
    expect(await screen.findByText(/Aviso enviado para o telão/)).toBeInTheDocument();

    // Checkout
    await user.click(screen.getByRole('button', { name: 'Registrar retirada' }));
    const outDialog = await screen.findByRole('dialog');
    await user.click(within(outDialog).getByRole('button', { name: 'Confirmar retirada' }));
    expect(await screen.findByText(/Retirada registrada/)).toBeInTheDocument();

    // Confirm Horários tab is visible and Config/Salas/Telão moved out of /kids
    expect(screen.getByRole('button', { name: 'Horários' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Configuração' })).not.toBeInTheDocument();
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
    expect(screen.queryByRole('button', { name: /Chamar pais/i })).not.toBeInTheDocument();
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

  describe('room age suggestion and mismatch confirmation (BL-013)', () => {
    const NURSERY_ROOM_ID = '550e8400-e29b-41d4-a716-446655440031';
    const NURSERY_ROOM: KidsRoomDto = {
      ...ROOM,
      id: NURSERY_ROOM_ID,
      name: 'Berçário',
      slug: 'bercario',
      minAgeYears: 0,
      maxAgeYears: 1,
      displayOrder: 10,
    };
    const TWO_ROOMS = [NURSERY_ROOM, ROOM];

    function makeAdminApi(overrides?: {
      checkins?: KidsCheckinDto[];
      childrenSearch?: unknown[];
      postMock?: ReturnType<typeof vi.fn>;
      patchMock?: ReturnType<typeof vi.fn>;
    }): ApiClient {
      const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });
      const checkins = overrides?.checkins ?? [CHECKIN];
      return {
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
          if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true') {
            return { data: [SESSION] } as never;
          }
          if (path === '/kids/rooms') return { data: TWO_ROOMS } as never;
          if (path === `/kids/sessions/${SESSION_ID}`) {
            return { ...DETAIL, rooms: TWO_ROOMS, checkins } as never;
          }
          if (path.startsWith('/kids/children')) {
            return { data: overrides?.childrenSearch ?? [] } as never;
          }
          throw new Error(`Unexpected GET ${path}`);
        }) as ApiClient['get'],
        post: (overrides?.postMock ?? vi.fn()) as ApiClient['post'],
        patch: (overrides?.patchMock ?? vi.fn()) as ApiClient['patch'],
        put: vi.fn(),
        delete: vi.fn(),
      };
    }

    it('Visitante expresso: starts room empty, requires age, auto-selects by age (including 0), and confirms mismatch', async () => {
      const user = userEvent.setup();
      const postMock = vi.fn(async (_path: string, body: { roomId: string }) => {
        const roomName = body.roomId === ROOM_ID ? 'Jardim' : 'Berçário';
        return {
          ...CHECKIN,
          id: '550e8400-e29b-41d4-a716-446655440099',
          childFullName: 'Helena Souza',
          childAffiliation: PersonAffiliation.VISITOR,
          roomId: body.roomId,
          roomName,
          pickupNumber: 2,
          pickupCode: '02',
        } as never;
      });

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({ postMock }),
      });

      await user.click(await screen.findByRole('button', { name: 'Novo Check-in' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Visitante expresso' }));

      const roomSelect = within(dialog).getByLabelText('Sala') as HTMLSelectElement;
      expect(roomSelect.value).toBe('');

      await user.type(within(dialog).getByLabelText('Nome da criança'), 'Helena Souza');
      await user.type(within(dialog).getByLabelText('Nome do responsável'), 'Maria Souza');

      // Submit without age -> error
      await user.click(within(dialog).getByRole('button', { name: 'Fazer check-in' }));
      expect(
        await within(dialog).findByText('Informe a idade aproximada da criança.'),
      ).toBeInTheDocument();
      expect(postMock).not.toHaveBeenCalled();

      // Age 0 selects Berçário (falsy 0 safety)
      const ageInput = within(dialog).getByLabelText('Idade aprox. (anos)');
      await user.type(ageInput, '0');
      expect(roomSelect.value).toBe(NURSERY_ROOM_ID);
      expect(within(dialog).getByText('Sugerida automaticamente pela idade.')).toBeInTheDocument();

      // Age 4 switches automatically to Jardim
      await user.clear(ageInput);
      await user.type(ageInput, '4');
      expect(roomSelect.value).toBe(ROOM_ID);

      // Manually switch to Berçário -> submit prompts confirmation
      await user.selectOptions(roomSelect, NURSERY_ROOM_ID);
      await user.click(within(dialog).getByRole('button', { name: 'Fazer check-in' }));
      expect(postMock).not.toHaveBeenCalled();
      expect(await within(dialog).findByText(/A sala sugerida pela idade é Jardim/)).toBeVisible();

      // Click "Usar Jardim" sends POST with Jardim
      await user.click(within(dialog).getByRole('button', { name: 'Usar Jardim' }));
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/quick-visitor-checkin`,
          expect.objectContaining({ roomId: ROOM_ID, childApproximateAgeYears: 4 }),
          expect.anything(),
        );
      });
    });

    it('Visitante expresso: allows override and handles age outside all active rooms', async () => {
      const user = userEvent.setup();
      const postMock = vi.fn(async (_path: string, body: { roomId: string }) => {
        return {
          ...CHECKIN,
          id: '550e8400-e29b-41d4-a716-446655440098',
          childFullName: 'Lucas Lima',
          childAffiliation: PersonAffiliation.VISITOR,
          roomId: body.roomId,
          roomName: 'Jardim',
          pickupNumber: 3,
          pickupCode: '03',
        } as never;
      });

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({ postMock }),
      });

      await user.click(await screen.findByRole('button', { name: 'Novo Check-in' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Visitante expresso' }));

      await user.type(within(dialog).getByLabelText('Nome da criança'), 'Lucas Lima');
      await user.type(within(dialog).getByLabelText('Idade aprox. (anos)'), '13');
      await user.type(within(dialog).getByLabelText('Nome do responsável'), 'João Lima');

      expect(
        within(dialog).getByText('Nenhuma sala ativa cobre esta idade. Selecione manualmente.'),
      ).toBeInTheDocument();

      await user.selectOptions(within(dialog).getByLabelText('Sala'), ROOM_ID);
      await user.click(within(dialog).getByRole('button', { name: 'Fazer check-in' }));
      expect(
        await within(dialog).findByText(/nenhuma sala ativa cobre essa idade/),
      ).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /^Usar / })).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Manter Jardim mesmo assim' }));
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/quick-visitor-checkin`,
          expect.objectContaining({ roomId: ROOM_ID, childApproximateAgeYears: 13 }),
          expect.anything(),
        );
      });
    });

    it('Cadastrados: keeps room empty when no suggestion, respects defaultRoomId, and confirms manual mismatch', async () => {
      const user = userEvent.setup();
      const NO_AGE_ID = '550e8400-e29b-41d4-a716-446655440071';
      const DEFAULT_ID = '550e8400-e29b-41d4-a716-446655440072';
      const FOUR_ID = '550e8400-e29b-41d4-a716-446655440073';

      const postMock = vi.fn(
        async (_path: string, body: { childPersonId: string; roomId: string }) => {
          return {
            ...CHECKIN,
            childPersonId: body.childPersonId,
            roomId: body.roomId,
            roomName: body.roomId === ROOM_ID ? 'Jardim' : 'Berçário',
          } as never;
        },
      );

      const childrenSearch = [
        {
          childPersonId: NO_AGE_ID,
          fullName: 'Sem Idade',
          displayName: null,
          birthDate: null,
          ageYears: null,
          gender: null,
          affiliation: PersonAffiliation.CHURCH,
          care: { allergies: null, medicalNotes: null, specialNeeds: null },
          defaultRoomId: null,
          internalNotes: null,
          suggestedRoomId: null,
          isCheckedInActiveSession: false,
          guardians: [],
        },
        {
          childPersonId: DEFAULT_ID,
          fullName: 'Com Sala Padrão',
          displayName: null,
          birthDate: '2022-05-10',
          ageYears: 4,
          gender: null,
          affiliation: PersonAffiliation.CHURCH,
          care: { allergies: null, medicalNotes: null, specialNeeds: null },
          defaultRoomId: NURSERY_ROOM_ID,
          internalNotes: null,
          suggestedRoomId: NURSERY_ROOM_ID,
          isCheckedInActiveSession: false,
          guardians: [],
        },
        {
          childPersonId: FOUR_ID,
          fullName: 'Helena Cadastrada',
          displayName: null,
          birthDate: '2022-05-10',
          ageYears: 4,
          gender: null,
          affiliation: PersonAffiliation.CHURCH,
          care: { allergies: null, medicalNotes: null, specialNeeds: null },
          defaultRoomId: null,
          internalNotes: null,
          suggestedRoomId: ROOM_ID,
          isCheckedInActiveSession: false,
          guardians: [],
        },
      ];

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({ childrenSearch, postMock }),
      });

      await user.click(await screen.findByRole('button', { name: 'Novo Check-in' }));
      const dialog = await screen.findByRole('dialog');

      const noAgeSelect = (await within(dialog).findByLabelText(
        'Sala para Sem Idade',
      )) as HTMLSelectElement;
      expect(noAgeSelect.value).toBe('');

      // Change Helena (4yo, no defaultRoomId) to Berçário -> prompts confirmation
      const helenaSelect = within(dialog).getByLabelText('Sala para Helena Cadastrada');
      await user.selectOptions(helenaSelect, NURSERY_ROOM_ID);
      const confirmButtons = within(dialog).getAllByRole('button', { name: 'Confirmar' });
      await user.click(confirmButtons[2]!);
      expect(postMock).not.toHaveBeenCalled();
      expect(
        await within(dialog).findByText(/A sala sugerida pela idade é Jardim/),
      ).toBeInTheDocument();

      // Override with "Manter Berçário mesmo assim"
      await user.click(within(dialog).getByRole('button', { name: 'Manter Berçário mesmo assim' }));
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/checkins`,
          { childPersonId: FOUR_ID, roomId: NURSERY_ROOM_ID },
          expect.anything(),
        );
      });
    });

    it('Cadastrados: confirms child with defaultRoomId directly without mismatch prompt', async () => {
      const user = userEvent.setup();
      const DEFAULT_ID = '550e8400-e29b-41d4-a716-446655440072';
      const postMock = vi.fn(
        async (_path: string, body: { childPersonId: string; roomId: string }) => {
          return {
            ...CHECKIN,
            childPersonId: body.childPersonId,
            roomId: body.roomId,
            roomName: 'Berçário',
          } as never;
        },
      );

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({
          postMock,
          childrenSearch: [
            {
              childPersonId: DEFAULT_ID,
              fullName: 'Com Sala Padrão',
              displayName: null,
              birthDate: '2022-05-10',
              ageYears: 4,
              gender: null,
              affiliation: PersonAffiliation.CHURCH,
              care: { allergies: null, medicalNotes: null, specialNeeds: null },
              defaultRoomId: NURSERY_ROOM_ID,
              internalNotes: null,
              suggestedRoomId: NURSERY_ROOM_ID,
              isCheckedInActiveSession: false,
              guardians: [],
            },
          ],
        }),
      });

      await user.click(await screen.findByRole('button', { name: 'Novo Check-in' }));
      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByText('Sala padrão definida pela equipe.')).toBeVisible();
      await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }));
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/checkins`,
          { childPersonId: DEFAULT_ID, roomId: NURSERY_ROOM_ID },
          expect.anything(),
        );
      });
    });

    it('Editar visitante: auto-adjusts room when age changes and confirms manual mismatch', async () => {
      const user = userEvent.setup();
      const VISITOR_ID = '550e8400-e29b-41d4-a716-446655440051';
      const visitorInNursery: KidsCheckinDto = {
        ...CHECKIN,
        id: VISITOR_ID,
        childFullName: 'Sofia Visitante',
        childAffiliation: PersonAffiliation.VISITOR,
        childAgeYears: 1,
        roomId: NURSERY_ROOM_ID,
        roomName: 'Berçário',
        guardians: [],
      };
      const patchMock = vi.fn(async () => ({ ...visitorInNursery, roomId: ROOM_ID }) as never);

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({ checkins: [visitorInNursery], patchMock }),
      });

      await user.click(await screen.findByRole('button', { name: 'Editar visitante' }));
      const dialog = await screen.findByRole('dialog');
      const ageInput = within(dialog).getByLabelText('Idade aprox. (anos)');
      const roomSelect = within(dialog).getByLabelText('Sala') as HTMLSelectElement;

      expect(roomSelect.value).toBe(NURSERY_ROOM_ID);
      await user.clear(ageInput);
      await user.type(ageInput, '4');
      expect(roomSelect.value).toBe(ROOM_ID);
      expect(
        within(dialog).getByText('Ajustada automaticamente pela nova idade.'),
      ).toBeInTheDocument();

      // Switch back to Berçário manually -> submit prompts confirmation
      await user.selectOptions(roomSelect, NURSERY_ROOM_ID);
      await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
      expect(patchMock).not.toHaveBeenCalled();
      expect(
        await within(dialog).findByText(/A sala sugerida pela idade é Jardim/),
      ).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Usar Jardim' }));
      await waitFor(() => {
        expect(patchMock).toHaveBeenCalledWith(
          `/kids/checkins/${VISITOR_ID}/visitor`,
          expect.objectContaining({ childApproximateAgeYears: 4, roomId: ROOM_ID }),
          expect.anything(),
        );
      });
    });

    it('Trocar sala: shows "Fora da faixa" badge and asks inline confirmation before moving outside age range', async () => {
      const user = userEvent.setup();
      const mismatchedCheckin: KidsCheckinDto = {
        ...CHECKIN,
        childAgeYears: 4,
        roomId: NURSERY_ROOM_ID,
        roomName: 'Berçário',
        defaultRoomId: null,
      };
      const patchMock = vi.fn(async (_path: string, body: { roomId: string }) => {
        return {
          ...mismatchedCheckin,
          roomId: body.roomId,
          roomName: body.roomId === ROOM_ID ? 'Jardim' : 'Berçário',
        } as never;
      });

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({ checkins: [mismatchedCheckin], patchMock }),
      });

      expect(await screen.findByText('Fora da faixa')).toBeInTheDocument();

      // Move to compatible room Jardim -> immediate PATCH
      const select = screen.getByLabelText('Trocar sala de Pedro Henrique Silva');
      await user.selectOptions(select, ROOM_ID);
      await waitFor(() => {
        expect(patchMock).toHaveBeenCalledWith(
          `/kids/checkins/${CHECKIN_ID}/room`,
          { roomId: ROOM_ID },
          expect.anything(),
        );
      });
    });

    it('Trocar sala: confirms or cancels moving a compatible child to a room outside age range', async () => {
      const user = userEvent.setup();
      const patchMock = vi.fn(async () => ({ ...CHECKIN, roomId: NURSERY_ROOM_ID }) as never);

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient: makeAdminApi({ checkins: [CHECKIN], patchMock }),
      });

      const select = (await screen.findByLabelText(
        'Trocar sala de Pedro Henrique Silva',
      )) as HTMLSelectElement;

      // Try to move 4yo Pedro from Jardim to Berçário -> inline confirmation
      await user.selectOptions(select, NURSERY_ROOM_ID);
      expect(patchMock).not.toHaveBeenCalled();
      expect(
        await screen.findByRole('button', { name: 'Mover para Berçário mesmo assim' }),
      ).toBeInTheDocument();

      // Cancel reverts without calling PATCH
      await user.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(patchMock).not.toHaveBeenCalled();
      expect(select.value).toBe(ROOM_ID);

      // Select again and confirm
      await user.selectOptions(select, NURSERY_ROOM_ID);
      await user.click(
        await screen.findByRole('button', { name: 'Mover para Berçário mesmo assim' }),
      );
      await waitFor(() => {
        expect(patchMock).toHaveBeenCalledWith(
          `/kids/checkins/${CHECKIN_ID}/room`,
          { roomId: NURSERY_ROOM_ID },
          expect.anything(),
        );
      });
    });
  });

  describe('Automatic sessions & weekly schedules (BL-012)', () => {
    const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440088';
    const SCHEDULE: KidsServiceScheduleDto = {
      id: SCHEDULE_ID,
      churchId: CHURCH_ID,
      title: 'Culto Domingo Manhã',
      dayOfWeek: 0,
      startTime: '09:30',
      openMinutesBefore: 30,
      openTime: '09:00',
      autoCloseTime: '12:00',
      isActive: true,
      displayOrder: 0,
      notes: null,
      createdAt: '2026-12-20T12:00:00.000Z',
      updatedAt: '2026-12-20T12:00:00.000Z',
    };

    it('displays next scheduled session with "Abrir agora" when no session is open', async () => {
      const user = userEvent.setup();
      const postMock = vi.fn(async (path: string) => {
        if (path === `/kids/schedules/${SCHEDULE_ID}/open-now`) {
          return { ...SESSION, scheduleId: SCHEDULE_ID, autoCloseTime: '12:00' };
        }
        return {} as never;
      });
      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.ADMIN });
          if (path === '/kids/me/access') {
            return {
              canManageKids: true,
              canOperateKids: true,
              canViewAlerts: true,
              canEditAlertSettings: true,
              hasKidsDependents: false,
              role: null,
            };
          }
          if (path.startsWith('/kids/sessions?')) {
            return {
              data: [],
              nextScheduledSession: {
                scheduleId: SCHEDULE_ID,
                title: 'Culto Domingo Manhã',
                dayOfWeek: 0,
                sessionDate: '2026-12-27',
                startTime: '09:30',
                openTime: '09:00',
                autoCloseTime: '12:00',
                opensAt: '2026-12-27T12:00:00.000Z',
                scheduledCloseAt: '2026-12-27T15:00:00.000Z',
                isToday: true,
                isOpenWindowNow: false,
              },
              churchTimezone: 'America/Sao_Paulo',
            };
          }
          if (path === '/kids/rooms') return { data: [ROOM] };
          if (path === '/kids/dependent-link-requests') return { data: [] };
          return {};
        }),
        post: postMock,
        patch: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      expect(
        await screen.findByText(/Próximo culto automático: Culto Domingo Manhã/i),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Abrir agora' }));

      // Modal must confirm before calling open-now API
      expect(postMock).not.toHaveBeenCalled();
      expect(await screen.findByText('Confirmar abertura do culto')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Confirmar abertura' }));

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/schedules/${SCHEDULE_ID}/open-now`,
          {},
          expect.anything(),
        );
      });
    });

    it('hides "Abrir agora" when next scheduled session is not today', async () => {
      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.ADMIN });
          if (path === '/kids/me/access') {
            return {
              canManageKids: true,
              canOperateKids: true,
              canViewAlerts: true,
              canEditAlertSettings: true,
              hasKidsDependents: false,
              role: null,
            };
          }
          if (path.startsWith('/kids/sessions?')) {
            return {
              data: [],
              nextScheduledSession: {
                scheduleId: SCHEDULE_ID,
                title: 'Culto Domingo Manhã',
                dayOfWeek: 0,
                sessionDate: '2027-01-03',
                startTime: '09:30',
                openTime: '09:00',
                autoCloseTime: '12:00',
                opensAt: '2027-01-03T12:00:00.000Z',
                scheduledCloseAt: '2027-01-03T15:00:00.000Z',
                isToday: false,
                isOpenWindowNow: false,
              },
              churchTimezone: 'America/Sao_Paulo',
            };
          }
          if (path === '/kids/rooms') return { data: [ROOM] };
          if (path === '/kids/dependent-link-requests') return { data: [] };
          return {};
        }),
        post: vi.fn(),
        patch: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      expect(
        await screen.findByText(/Próximo culto automático: Culto Domingo Manhã/i),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Abrir agora' })).not.toBeInTheDocument();
    });

    it('confirms close and cancel-opening via modals before calling API', async () => {
      const user = userEvent.setup();
      const patchMock = vi.fn(async () => ({ ...SESSION, status: KidsSessionStatus.CLOSED }));
      const deleteMock = vi.fn(async () => undefined);
      const earlySession: KidsSessionSummaryDto = {
        ...SESSION,
        scheduleId: SCHEDULE_ID,
        canCancelOpening: true,
        scheduledOpenTime: '09:00',
        activeCheckinsCount: 1,
      };
      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.ADMIN });
          if (path === '/kids/me/access') {
            return {
              canManageKids: true,
              canOperateKids: true,
              canViewAlerts: true,
              canEditAlertSettings: true,
              hasKidsDependents: false,
              role: null,
            };
          }
          if (path.startsWith('/kids/sessions?')) {
            return {
              data: [earlySession],
              initialDetail: { ...DETAIL, session: earlySession },
              nextScheduledSession: null,
              churchTimezone: 'America/Sao_Paulo',
            };
          }
          if (path === `/kids/sessions/${SESSION_ID}`) {
            return { ...DETAIL, session: earlySession };
          }
          if (path === '/kids/rooms') return { data: [ROOM] };
          if (path === '/kids/dependent-link-requests') return { data: [] };
          return {};
        }),
        post: vi.fn(),
        patch: patchMock,
        put: vi.fn(),
        delete: deleteMock,
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      // Cancel opening modal
      await user.click(await screen.findByRole('button', { name: 'Cancelar abertura' }));
      expect(deleteMock).not.toHaveBeenCalled();
      expect(await screen.findByText('Cancelar abertura do culto')).toBeInTheDocument();
      expect(screen.getByText(/09:00/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Voltar' }));
      expect(deleteMock).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Cancelar abertura' }));
      await user.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }));
      await waitFor(() => {
        expect(deleteMock).toHaveBeenCalledWith(`/kids/sessions/${SESSION_ID}`);
      });

      // Close session modal with active children warning
      await user.click(screen.getByRole('button', { name: 'Encerrar culto' }));
      expect(patchMock).not.toHaveBeenCalled();
      expect(await screen.findByText('Confirmar encerramento do culto')).toBeInTheDocument();
      expect(screen.getByText(/1 criança\(s\) sem retirada registrada/i)).toBeInTheDocument();
      expect(screen.getByText(/não será reaberto automaticamente hoje/i)).toBeInTheDocument();
      await user.click(
        screen.getByRole('button', { name: /Encerrar mesmo com 1 criança\(s\) presentes/i }),
      );
      await waitFor(() => {
        expect(patchMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/close`,
          { forceCloseWithActiveCheckins: true },
          expect.anything(),
        );
      });
    });

    it('shows awaiting checkout banner with "Prorrogar +30 min" and auto-close badges in Histórico', async () => {
      const user = userEvent.setup();
      const postMock = vi.fn(async (path: string) => {
        if (path === `/kids/sessions/${SESSION_ID}/extend`) {
          return {
            ...SESSION,
            scheduledCloseAt: '2026-12-20T15:30:00.000Z',
            extendedMinutesTotal: 30,
          };
        }
        return {} as never;
      });
      const awaitingSession: KidsSessionSummaryDto = {
        ...SESSION,
        scheduleId: SCHEDULE_ID,
        autoCloseTime: '12:00',
        scheduledCloseAt: '2026-12-20T15:00:00.000Z',
        safetyCloseAt: '2026-12-20T17:00:00.000Z',
        isAwaitingCheckoutClose: true,
      };
      const closedAutoSession: KidsSessionSummaryDto = {
        ...SESSION,
        id: '550e8400-e29b-41d4-a716-446655440041',
        title: 'Culto Anterior',
        status: KidsSessionStatus.CLOSED,
        closeReason: KidsSessionCloseReason.AUTO_AFTER_LAST_CHECKOUT,
        closedAt: '2026-12-13T15:10:00.000Z',
      };

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.ADMIN });
          if (path === '/kids/me/access') {
            return {
              canManageKids: true,
              canOperateKids: true,
              canViewAlerts: true,
              canEditAlertSettings: true,
              hasKidsDependents: false,
              role: null,
            };
          }
          if (path.startsWith('/kids/sessions?')) {
            return {
              data: [awaitingSession, closedAutoSession],
              initialDetail: { ...DETAIL, session: awaitingSession },
              nextScheduledSession: null,
              churchTimezone: 'America/Sao_Paulo',
            };
          }
          if (path === `/kids/sessions/${SESSION_ID}`) {
            return { ...DETAIL, session: awaitingSession };
          }
          if (path === '/kids/rooms') return { data: [ROOM] };
          if (path === '/kids/dependent-link-requests') return { data: [] };
          if (path === '/kids/schedules') {
            return {
              data: [SCHEDULE],
              nextScheduledSession: null,
              churchTimezone: 'America/Sao_Paulo',
            };
          }
          if (path === '/kids/team') return { members: [], eligiblePeople: [] };
          if (path === '/kids/settings') {
            return {
              churchId: CHURCH_ID,
              alertDisplayMode: KidsAlertDisplayMode.CODE_ONLY,
              alertPrefix: 'Infantil',
              alertDefaultDurationSeconds: 20,
              updatedAt: null,
            };
          }
          return {};
        }),
        post: postMock,
        patch: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      expect(await screen.findByText(/Horário previsto encerrado às/i)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Prorrogar +30 min' }));
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/extend`,
          { minutes: 30 },
          expect.anything(),
        );
      });

      await user.click(screen.getByRole('button', { name: 'Histórico' }));
      expect(await screen.findByText('Encerrado após última retirada')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Horários' }));
      expect(await screen.findByText('Programação automática de cultos')).toBeInTheDocument();
      expect(
        await screen.findByText(/Abre às 09:00 · Culto às 09:30 · Encerra às 12:00/i),
      ).toBeInTheDocument();
    });
  });

  describe('kids-batch-checkin (BL-016)', () => {
    const JUNIORES_ROOM_ID = '550e8400-e29b-41d4-a716-446655440035';
    const JUNIOR_CHILD_1_ID = '550e8400-e29b-41d4-a716-446655440061';
    const JUNIOR_CHILD_2_ID = '550e8400-e29b-41d4-a716-446655440062';
    const JUNIOR_CHECKIN_ID = '550e8400-e29b-41d4-a716-446655440071';

    const JUNIORES_ROOM: KidsRoomDto = {
      ...ROOM,
      id: JUNIORES_ROOM_ID,
      name: 'Juniores',
      slug: 'juniores',
      minAgeYears: 9,
      maxAgeYears: 11,
      displayOrder: 40,
      checkinMode: KidsRoomCheckinMode.ATTENDANCE,
    };

    const JUNIOR_CHECKIN: KidsCheckinDto = {
      ...CHECKIN,
      id: JUNIOR_CHECKIN_ID,
      childPersonId: JUNIOR_CHILD_1_ID,
      childFullName: 'Tiago Mendes',
      childDisplayName: 'Tiago',
      childAgeYears: 10,
      roomId: JUNIORES_ROOM_ID,
      roomName: 'Juniores',
      checkinMode: KidsRoomCheckinMode.ATTENDANCE,
      pickupNumber: null,
      pickupCode: null,
    };

    it('opens "Fazer chamada" for ATTENDANCE room, confirms batch check-in without receipt, and allows 1-click exit', async () => {
      const user = userEvent.setup();
      const postMock = vi.fn(async (path: string) => {
        if (path === `/kids/sessions/${SESSION_ID}/checkins/batch`) {
          return {
            created: [
              {
                ...JUNIOR_CHECKIN,
                id: '550e8400-e29b-41d4-a716-446655440072',
                childPersonId: JUNIOR_CHILD_2_ID,
                childFullName: 'Beatriz Rocha',
                childDisplayName: 'Bia',
              },
            ],
            skippedAlreadyCheckedInIds: [],
          };
        }
        if (path === `/kids/checkins/${JUNIOR_CHECKIN_ID}/checkout`) {
          return { ...JUNIOR_CHECKIN, status: KidsCheckinStatus.CHECKED_OUT };
        }
        return {};
      });

      const attendanceDetail: KidsSessionDetailDto = {
        session: {
          ...SESSION,
          activeCheckinsCount: 1,
          pendingPickupCheckinsCount: 0,
          roomBreakdown: [
            {
              roomId: JUNIORES_ROOM_ID,
              roomName: 'Juniores',
              activeCount: 1,
              checkedOutCount: 0,
              totalCount: 1,
            },
          ],
        },
        rooms: [ROOM, JUNIORES_ROOM],
        checkins: [JUNIOR_CHECKIN],
        activeAlerts: [],
      };

      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.ADMIN });
          if (path === '/kids/me/access') {
            return {
              canManageKids: true,
              canOperateKids: true,
              canViewAlerts: true,
              canEditAlertSettings: true,
              hasKidsDependents: false,
              role: null,
            };
          }
          if (path.startsWith('/kids/sessions?')) {
            return {
              data: [attendanceDetail.session],
              initialDetail: attendanceDetail,
              nextScheduledSession: null,
              churchTimezone: 'America/Sao_Paulo',
            };
          }
          if (path === `/kids/sessions/${SESSION_ID}`) return attendanceDetail;
          if (path === '/kids/rooms') return { data: [ROOM, JUNIORES_ROOM] };
          if (path === '/kids/dependent-link-requests') return { data: [] };
          if (path.startsWith('/kids/children')) {
            return {
              data: [
                {
                  childPersonId: JUNIOR_CHILD_1_ID,
                  fullName: 'Tiago Mendes',
                  displayName: 'Tiago',
                  birthDate: '2016-05-10',
                  ageYears: 10,
                  gender: null,
                  affiliation: PersonAffiliation.CHURCH,
                  care: { allergies: null, medicalNotes: null, specialNeeds: null },
                  defaultRoomId: null,
                  internalNotes: null,
                  suggestedRoomId: JUNIORES_ROOM_ID,
                  isCheckedInActiveSession: true,
                  guardians: [],
                },
                {
                  childPersonId: JUNIOR_CHILD_2_ID,
                  fullName: 'Beatriz Rocha',
                  displayName: 'Bia',
                  birthDate: '2016-03-12',
                  ageYears: 10,
                  gender: null,
                  affiliation: PersonAffiliation.CHURCH,
                  care: { allergies: null, medicalNotes: null, specialNeeds: null },
                  defaultRoomId: null,
                  internalNotes: null,
                  suggestedRoomId: JUNIORES_ROOM_ID,
                  isCheckedInActiveSession: false,
                  guardians: [],
                },
              ],
            };
          }
          return {};
        }),
        post: postMock,
        patch: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      // Filter by ATTENDANCE room -> shows "Fazer chamada" button and 1-click "Registrar saída"
      await user.click(await screen.findByRole('button', { name: 'Juniores (1)' }));
      expect(await screen.findByText('Tiago Mendes')).toBeInTheDocument();
      expect(screen.queryByText('#null')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Registrar saída' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Fazer chamada' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByLabelText('Marcar presença de Tiago Mendes')).toBeDisabled();
      await user.click(within(dialog).getByLabelText('Marcar presença de Beatriz Rocha'));
      await user.click(within(dialog).getByRole('button', { name: 'Confirmar presença (1)' }));

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/sessions/${SESSION_ID}/checkins/batch`,
          { roomId: JUNIORES_ROOM_ID, childPersonIds: [JUNIOR_CHILD_2_ID] },
          expect.anything(),
        );
      });
      expect(
        await screen.findByText('Presença confirmada para 1 criança(s) em Juniores.'),
      ).toBeInTheDocument();

      // 1-click exit sends empty object without opening CheckoutSheet
      await user.click(screen.getByRole('button', { name: 'Registrar saída' }));
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          `/kids/checkins/${JUNIOR_CHECKIN_ID}/checkout`,
          {},
          expect.anything(),
        );
      });
    });

    it('hides pickup code box in parent view when child is in ATTENDANCE mode', async () => {
      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('pais@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
          if (path === '/kids/me/access') {
            return {
              canManageKids: false,
              canOperateKids: false,
              canViewAlerts: false,
              canEditAlertSettings: false,
              hasKidsDependents: true,
              role: null,
            };
          }
          if (path === '/kids/me/checkins') {
            return {
              activeCheckins: [
                {
                  id: JUNIOR_CHECKIN_ID,
                  sessionId: SESSION_ID,
                  sessionTitle: 'Culto Domingo Manhã',
                  sessionDate: '2026-12-20',
                  sessionStartTime: '09:30',
                  sessionStatus: KidsSessionStatus.OPEN,
                  childPersonId: JUNIOR_CHILD_1_ID,
                  childFullName: 'Tiago Mendes',
                  childDisplayName: 'Tiago',
                  roomId: JUNIORES_ROOM_ID,
                  roomName: 'Juniores',
                  checkinMode: KidsRoomCheckinMode.ATTENDANCE,
                  pickupNumber: null,
                  pickupCode: null,
                  status: KidsCheckinStatus.CHECKED_IN,
                  droppedOffByName: null,
                  checkedInAt: '2026-12-20T12:30:00.000Z',
                  checkedOutByName: null,
                  checkedOutAt: null,
                  checkinNotes: null,
                  care: { allergies: null, medicalNotes: null, specialNeeds: null },
                  activeAlert: null,
                },
              ],
              recentCheckouts: [],
              children: [
                {
                  childPersonId: JUNIOR_CHILD_1_ID,
                  fullName: 'Tiago Mendes',
                  displayName: 'Tiago',
                  care: { allergies: null, medicalNotes: null, specialNeeds: null },
                },
              ],
            };
          }
          return {};
        }),
        post: vi.fn(),
        patch: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      expect(await screen.findByText('Tiago Mendes')).toBeInTheDocument();
      expect(screen.getByText('Juniores')).toBeInTheDocument();
      expect(screen.queryByText('Código de retirada')).not.toBeInTheDocument();
      expect(screen.queryByText(/Apresente o código/i)).not.toBeInTheDocument();
    });

    it('allows VOLUNTEER to open QR Codes e Links modal directly from /kids', async () => {
      const user = userEvent.setup();
      const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
      const apiClient = {
        get: vi.fn(async (path: string) => {
          if (path === '/auth/me') {
            return createMockAuthSessionDto({ role: ChurchRole.MEMBER });
          }
          if (path === '/kids/me/access') {
            return {
              canManageKids: false,
              canOperateKids: true,
              canViewAlerts: true,
              canEditAlertSettings: false,
              hasKidsDependents: false,
              role: KidsTeamRole.VOLUNTEER,
              personId: PARENT_ID,
            };
          }
          if (path === '/kids/rooms') {
            return { data: [ROOM] };
          }
          if (path === `/kids/sessions/${SESSION_ID}`) {
            return { session: SESSION, rooms: [ROOM], checkins: [], activeAlerts: [] };
          }
          if (path.startsWith('/kids/sessions')) {
            return {
              data: [SESSION],
              activeSessionDetail: {
                session: SESSION,
                rooms: [ROOM],
                checkins: [],
                activeAlerts: [],
              },
            };
          }
          if (path.startsWith('/kids-scheduling/by-date')) {
            return { occurrences: [] };
          }
          return {};
        }),
        post: vi.fn(),
        patch: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      } as unknown as ApiClient;

      renderAuthApp({
        initialEntries: ['/kids'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      await user.click(await screen.findByRole('button', { name: 'QR Codes e Links' }));
      expect(await screen.findByText('QR Codes e Links de Chegada')).toBeInTheDocument();
      expect(screen.getByText('Recepção — Check-in Infantil')).toBeInTheDocument();
    });
  });

  it('renders clear Ligar and WhatsApp links for guardian with phone and hides them when phone is missing', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const checkinWithTwoGuardians: KidsCheckinDto = {
      ...CHECKIN,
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
        {
          linkId: '550e8400-e29b-41d4-a716-446655440092',
          guardianPersonId: '550e8400-e29b-41d4-a716-446655440024',
          fullName: 'Ana Silva',
          displayName: 'Ana',
          phone: null,
          relationship: GuardianRelationship.PARENT,
          isPrimary: false,
          canPickup: true,
        },
      ],
    };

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
        if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true') {
          return { data: [SESSION] } as never;
        }
        if (path === '/kids/rooms') return { data: [ROOM] } as never;
        if (path === `/kids/sessions/${SESSION_ID}`) {
          return { ...DETAIL, checkins: [checkinWithTwoGuardians] } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Carlos')).toBeInTheDocument();
    expect(screen.getByText('11999990000')).toBeInTheDocument();

    const callLink = screen.getByRole('link', { name: 'Ligar para Carlos Silva' });
    expect(callLink).toHaveAttribute('href', 'tel:11999990000');
    expect(callLink).not.toHaveAttribute('target');
    expect(callLink).toHaveTextContent('Ligar');

    const whatsappLink = screen.getByRole('link', { name: 'WhatsApp de Carlos Silva' });
    expect(whatsappLink).toHaveAttribute('href', 'https://wa.me/5511999990000');
    expect(whatsappLink).toHaveAttribute('target', '_blank');
    expect(whatsappLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(whatsappLink).toHaveTextContent('WhatsApp');

    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ligar para Ana Silva' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'WhatsApp de Ana Silva' })).not.toBeInTheDocument();
  });

  it('surfaces active alert, notes, nickname, age pluralization, Sem retirada badge, empty guardians state, and clearer secondary labels', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const checkinWithAlertAndNotes: KidsCheckinDto = {
      ...CHECKIN,
      id: '550e8400-e29b-41d4-a716-446655440071',
      childFullName: 'Pedro Henrique Silva',
      childDisplayName: 'Pedrinho',
      childAgeYears: 1,
      checkinNotes: 'Mamadeira na mochila azul',
      internalNotes: 'Prefere sentar perto da porta',
      guardians: [
        {
          linkId: '550e8400-e29b-41d4-a716-446655440095',
          guardianPersonId: PARENT_ID,
          fullName: 'Carlos Silva',
          displayName: 'Carlos',
          phone: '11999990000',
          relationship: GuardianRelationship.PARENT,
          isPrimary: true,
          canPickup: false,
        },
      ],
      activeAlert: {
        id: '550e8400-e29b-41d4-a716-446655440061',
        churchId: CHURCH_ID,
        sessionId: SESSION_ID,
        checkinId: '550e8400-e29b-41d4-a716-446655440071',
        roomId: ROOM_ID,
        roomName: 'Jardim',
        pickupCode: '01',
        reason: KidsAlertReason.CRYING,
        internalNote: null,
        displayMessage: 'Ministério Infantil (Jardim) — Código #01, favor comparecer',
        displayModeSnapshot: KidsAlertDisplayMode.CODE_ONLY,
        durationSeconds: 20,
        status: KidsAlertStatus.DISPLAYED,
        triggeredAt: '2026-12-20T12:40:00.000Z',
        displayedAt: '2026-12-20T12:40:10.000Z',
        displayedBySource: 'manual',
        resolvedAt: null,
      },
    };

    const checkinWithoutGuardians: KidsCheckinDto = {
      ...CHECKIN,
      id: '550e8400-e29b-41d4-a716-446655440072',
      childPersonId: '550e8400-e29b-41d4-a716-446655440025',
      childFullName: 'Bebê Lucas',
      childDisplayName: null,
      childAgeYears: 0,
      pickupNumber: 2,
      pickupCode: '02',
      care: { allergies: null, medicalNotes: null, specialNeeds: null },
      guardians: [],
      activeAlert: null,
    };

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
        if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true') {
          return { data: [SESSION] } as never;
        }
        if (path === '/kids/rooms') return { data: [ROOM] } as never;
        if (path === `/kids/sessions/${SESSION_ID}`) {
          return {
            ...DETAIL,
            checkins: [checkinWithAlertAndNotes, checkinWithoutGuardians],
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

    expect(await screen.findByText('Chamado(a) de Pedrinho')).toBeInTheDocument();
    expect(screen.queryByText(/Entrada às/)).not.toBeInTheDocument();
    expect(screen.getByText('1 ano')).toBeInTheDocument();
    expect(screen.getByText('< 1 ano')).toBeInTheDocument();
    expect(screen.getByText(/Chamando pais no telão/)).toBeInTheDocument();
    expect(screen.getByText(/Choro \/ Saudade/)).toBeInTheDocument();
    expect(screen.getByText('Exibido')).toBeInTheDocument();
    expect(screen.getByText('Mamadeira na mochila azul')).toBeInTheDocument();
    expect(screen.getByText('Prefere sentar perto da porta')).toBeInTheDocument();
    expect(screen.getByText('Sem retirada')).toBeInTheDocument();
    expect(screen.getByText('Nenhum responsável vinculado a esta criança.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vincular agora' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Alergias e cuidados' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vincular responsável' })).not.toBeInTheDocument();
  });
});
