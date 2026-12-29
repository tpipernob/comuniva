import {
  ChurchRole,
  GuardianRelationship,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsRoomCheckinMode,
  KidsSessionStatus,
  KidsTeamRole,
  PersonAffiliation,
  getZonedDateParts,
} from '@comuniva/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const CHILD_ID = '550e8400-e29b-41d4-a716-446655440021';
const CHILD_ID_2 = '550e8400-e29b-41d4-a716-446655440022';
const ROOM_ID = '550e8400-e29b-41d4-a716-446655440030';
const ROOM_ID_2 = '550e8400-e29b-41d4-a716-446655440031';
const SESSION_ID = '550e8400-e29b-41d4-a716-446655440040';
const CHECKIN_ID = '550e8400-e29b-41d4-a716-446655440050';
const CHECKIN_ID_2 = '550e8400-e29b-41d4-a716-446655440051';
const ALERT_ID = '550e8400-e29b-41d4-a716-446655440060';

describe('HomePage (/)', () => {
  it('shows active kids alert banner and room/code badge for ADMIN who also has a child in a room', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin-pai@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/worship-scheduling/schedules')) {
          return { data: [], initialDetail: null } as never;
        }
        if (path === '/kids/sessions') {
          return { data: [] } as never;
        }
        if (path === '/holyrics-bridge/status') {
          return {
            overallState: 'OFFLINE',
            activeCount: 0,
            onlineCount: 0,
            bridges: [],
            serverTime: '2026-12-20T12:40:00.000Z',
          } as never;
        }
        if (path === '/people/me/dependents') {
          return {
            data: [
              {
                linkId: '550e8400-e29b-41d4-a716-446655440090',
                dependentPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                birthDate: '2022-05-10',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
            ],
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
                  id: ALERT_ID,
                  status: KidsAlertStatus.PENDING,
                  displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
                  triggeredAt: '2026-12-20T12:40:00.000Z',
                  displayedAt: null,
                },
              },
            ],
            recentCheckouts: [],
            children: [],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('A equipe do Infantil está chamando você!')).toBeInTheDocument();
    const alerts = screen.getAllByRole('alert', { name: 'Chamados do Ministério Infantil' });
    expect(alerts).toHaveLength(1);
    const alertCard = alerts[0];
    if (!alertCard) throw new Error('Alert card not found');
    expect(within(alertCard).getByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(within(alertCard).getByText('Chamando você')).toBeInTheDocument();
    expect(within(alertCard).getByText('Jardim')).toBeInTheDocument();
    expect(within(alertCard).getByText('#04')).toBeInTheDocument();
    expect(within(alertCard).getByText(/Entrada às \d{2}:\d{2}/)).toBeInTheDocument();
    expect(
      within(alertCard).getByText('Ministério Infantil (Jardim) — Código #04, favor comparecer'),
    ).toBeInTheDocument();
    expect(within(alertCard).getByText(/Enviado às \d{2}:\d{2}/)).toBeInTheDocument();
    expect(screen.getByText('Jardim · #04')).toBeInTheDocument();
    expect(within(alertCard).getByRole('link', { name: 'Ver no Infantil' })).toHaveAttribute(
      'href',
      '/kids?tab=my-kids',
    );
    expect(screen.getByRole('link', { name: 'Ver sala e código' })).toHaveAttribute(
      'href',
      '/kids?tab=my-kids',
    );
  });

  it('shows highlighted status card in normal state for MEMBER with 1 child checked in', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('mae@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/worship-scheduling/schedules')) {
          return { data: [], initialDetail: null } as never;
        }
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
        if (path === '/people/me/dependents') {
          return {
            data: [
              {
                linkId: '550e8400-e29b-41d4-a716-446655440090',
                dependentPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                birthDate: '2022-05-10',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
            ],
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
                droppedOffByName: 'Maria Silva',
                checkedInAt: '2026-12-20T12:30:00.000Z',
                checkedOutByName: null,
                checkedOutAt: null,
                checkinNotes: null,
                care: { allergies: null, medicalNotes: null, specialNeeds: null },
                activeAlert: null,
              },
            ],
            recentCheckouts: [],
            children: [],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    const statusCard = await screen.findByRole('region', {
      name: 'Status dos seus filhos no Ministério Infantil',
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(within(statusCard).getByText('Na salinha agora')).toBeInTheDocument();
    expect(within(statusCard).getByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(within(statusCard).getByText('Em sala')).toBeInTheDocument();
    expect(within(statusCard).getByText('Jardim')).toBeInTheDocument();
    expect(within(statusCard).getByText('#04')).toBeInTheDocument();
    expect(within(statusCard).getByText(/Entrada às \d{2}:\d{2}/)).toBeInTheDocument();
    expect(within(statusCard).getByRole('link', { name: 'Ver no Infantil' })).toHaveAttribute(
      'href',
      '/kids',
    );
  });

  it('groups multiple children inside a single unified alert card when one child has an active alert', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('pais@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/worship-scheduling/schedules')) {
          return { data: [], initialDetail: null } as never;
        }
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
        if (path === '/people/me/dependents') {
          return {
            data: [
              {
                linkId: '550e8400-e29b-41d4-a716-446655440090',
                dependentPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                birthDate: '2022-05-10',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
              {
                linkId: '550e8400-e29b-41d4-a716-446655440091',
                dependentPersonId: CHILD_ID_2,
                fullName: 'Ana Luiza Silva',
                displayName: 'Ana',
                birthDate: '2020-02-15',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
            ],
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
                droppedOffByName: 'Maria Silva',
                checkedInAt: '2026-12-20T12:30:00.000Z',
                checkedOutByName: null,
                checkedOutAt: null,
                checkinNotes: null,
                care: { allergies: null, medicalNotes: null, specialNeeds: null },
                activeAlert: {
                  id: ALERT_ID,
                  status: KidsAlertStatus.PENDING,
                  displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
                  triggeredAt: '2026-12-20T12:40:00.000Z',
                  displayedAt: null,
                },
              },
              {
                id: CHECKIN_ID_2,
                sessionId: SESSION_ID,
                sessionTitle: 'Culto Domingo Manhã',
                sessionDate: '2026-12-20',
                sessionStartTime: '09:30',
                sessionStatus: KidsSessionStatus.OPEN,
                childPersonId: CHILD_ID_2,
                childFullName: 'Ana Luiza Silva',
                childDisplayName: 'Ana',
                roomId: ROOM_ID_2,
                roomName: 'Primários',
                pickupNumber: 5,
                pickupCode: '05',
                status: KidsCheckinStatus.CHECKED_IN,
                droppedOffByName: 'Maria Silva',
                checkedInAt: '2026-12-20T12:32:00.000Z',
                checkedOutByName: null,
                checkedOutAt: null,
                checkinNotes: null,
                care: { allergies: null, medicalNotes: null, specialNeeds: null },
                activeAlert: null,
              },
            ],
            recentCheckouts: [],
            children: [],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    const alertCards = await screen.findAllByRole('alert', {
      name: 'Chamados do Ministério Infantil',
    });
    expect(alertCards).toHaveLength(1);
    const alertCard = alertCards[0];
    if (!alertCard) throw new Error('Alert card not found');

    expect(
      within(alertCard).getByText('A equipe do Infantil está chamando você!'),
    ).toBeInTheDocument();
    expect(within(alertCard).getByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(within(alertCard).getByText('Chamando você')).toBeInTheDocument();
    expect(
      within(alertCard).getByText('Ministério Infantil (Jardim) — Código #04, favor comparecer'),
    ).toBeInTheDocument();
    expect(within(alertCard).getByText(/Enviado às \d{2}:\d{2}/)).toBeInTheDocument();
    expect(within(alertCard).getByText('#04')).toBeInTheDocument();

    expect(within(alertCard).getByText('Ana Luiza Silva')).toBeInTheDocument();
    expect(within(alertCard).getByText('Em sala')).toBeInTheDocument();
    expect(within(alertCard).getByText('Primários')).toBeInTheDocument();
    expect(within(alertCard).getByText('#05')).toBeInTheDocument();
    expect(within(alertCard).getAllByText(/Entrada às \d{2}:\d{2}/)).toHaveLength(2);
  });

  it('keeps the kids status card visible for ADMIN in both leadership and personal tabs', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin-pai@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/worship-scheduling/schedules')) {
          return { data: [], initialDetail: null } as never;
        }
        if (path === '/kids/sessions') {
          return { data: [] } as never;
        }
        if (path === '/holyrics-bridge/status') {
          return {
            overallState: 'OFFLINE',
            activeCount: 0,
            onlineCount: 0,
            bridges: [],
            serverTime: '2026-12-20T12:40:00.000Z',
          } as never;
        }
        if (path === '/people/me/dependents') {
          return {
            data: [
              {
                linkId: '550e8400-e29b-41d4-a716-446655440090',
                dependentPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                birthDate: '2022-05-10',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
            ],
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
                care: { allergies: null, medicalNotes: null, specialNeeds: null },
                activeAlert: null,
              },
            ],
            recentCheckouts: [],
            children: [],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(
      await screen.findByRole('region', {
        name: 'Status dos seus filhos no Ministério Infantil',
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Minha agenda' }));

    expect(
      screen.getByRole('region', {
        name: 'Status dos seus filhos no Ministério Infantil',
      }),
    ).toBeInTheDocument();
  });

  it('hides the top kids status card when parent has dependents but only recent checkouts', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('mae@igreja.com'));
    const sessionDto = createMockAuthSessionDto({
      role: ChurchRole.MEMBER,
      access: {
        canManagePeople: false,
        canManageUsers: false,
        worship: { canView: false, canManage: false, role: null },
        kids: {
          canManage: false,
          canOperate: false,
          canViewAlerts: false,
          canEditAlertSettings: false,
          hasKidsDependents: true,
          role: null,
        },
      },
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/worship-scheduling/schedules')) {
          return { data: [], initialDetail: null } as never;
        }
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
        if (path === '/people/me/dependents') {
          return {
            data: [
              {
                linkId: '550e8400-e29b-41d4-a716-446655440090',
                dependentPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                birthDate: '2022-05-10',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
            ],
          } as never;
        }
        if (path === '/kids/me/checkins') {
          return {
            activeCheckins: [],
            recentCheckouts: [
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
                status: KidsCheckinStatus.CHECKED_OUT,
                droppedOffByName: 'Maria Silva',
                checkedInAt: '2026-12-20T12:30:00.000Z',
                checkedOutByName: 'Maria Silva',
                checkedOutAt: '2026-12-20T13:30:00.000Z',
                checkinNotes: null,
                care: { allergies: null, medicalNotes: null, specialNeeds: null },
                activeAlert: null,
              },
            ],
            children: [],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Acompanhe seus filhos')).toBeInTheDocument();
    expect(await screen.findByText('Meus filhos e dependentes')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Status dos seus filhos no Ministério Infantil' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('alert', { name: 'Chamados do Ministério Infantil' }),
    ).not.toBeInTheDocument();
  });

  it('hides Worship/Kids entries and avoids schedule/kids queries for MEMBER without ministries or dependents', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/people/me/dependents') {
        return { data: [] } as never;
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

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Bem-vindo(a) ao Comuniva')).toBeInTheDocument();
    expect(screen.queryByText('Ministério Infantil')).not.toBeInTheDocument();
    expect(screen.queryByText('Escalas de Louvor')).not.toBeInTheDocument();
    expect(screen.queryByText('Check-in')).not.toBeInTheDocument();
    expect(screen.queryByText('Avisos')).not.toBeInTheDocument();

    const paths = getMock.mock.calls.map(([path]) => String(path));
    expect(paths.some((p) => p.startsWith('/worship-scheduling/schedules'))).toBe(false);
    expect(paths).not.toContain('/kids/sessions');
    expect(paths).not.toContain('/kids/me/checkins');
  });

  it('shows pending family invitation banner on home page when user has pending invites', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/people/me/dependents') return { data: [] } as never;
      if (path === '/people/me/family')
        return {
          family: null,
          pendingInvitationsReceived: [
            {
              id: '550e8400-e29b-41d4-a716-446655440099',
              churchId: '550e8400-e29b-41d4-a716-446655440000',
              kind: 'FAMILY_MEMBER',
              status: 'PENDING',
              familyId: '550e8400-e29b-41d4-a716-446655440050',
              familyName: 'Família Silva',
              familyRole: 'SPOUSE',
              dependentPersonId: null,
              dependentName: null,
              guardianRelationship: null,
              canPickup: true,
              code: null,
              inviter: {
                id: '550e8400-e29b-41d4-a716-446655440010',
                fullName: 'João Silva',
                displayName: null,
              },
              invitee: null,
              expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
              createdAt: new Date().toISOString(),
            },
          ],
          pendingInvitationsSent: [],
          pendingLinkRequestsReceived: [],
          pendingLinkRequestsSent: [],
        } as never;
      throw new Error(`Unexpected GET ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Você tem 1 pendência na sua família')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revisar em Minha Família' })).toHaveAttribute(
      'href',
      '/profile',
    );
  });

  it('shows 1-tap Kids arrival banner at top of Home (including for multi-ministry/leadership) when scheduled today in an ATTENDANCE room', async () => {
    const todayIso = getZonedDateParts(new Date(), 'America/Sao_Paulo').dateIso;
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('voluntaria@igreja.com'));
    const sessionDto = createMockAuthSessionDto({
      role: ChurchRole.MEMBER,
      access: {
        worship: { canView: true, canManage: false, role: null },
        kids: {
          canOperate: true,
          canManage: true,
          canViewAlerts: true,
          canEditAlertSettings: false,
          hasKidsDependents: false,
          role: KidsTeamRole.LEADER,
        },
        canManagePeople: false,
        canManageUsers: false,
      },
    });

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/worship-scheduling/schedules')) {
        return { data: [], initialDetail: null } as never;
      }
      if (path === '/people/me/dependents') return { data: [] } as never;
      if (path === '/people/me/family') {
        return {
          family: null,
          pendingInvitationsReceived: [],
          pendingInvitationsSent: [],
          pendingLinkRequestsReceived: [],
          pendingLinkRequestsSent: [],
        } as never;
      }
      if (path === '/kids/sessions') {
        return {
          data: [
            {
              id: SESSION_ID,
              churchId: '550e8400-e29b-41d4-a716-446655440000',
              title: 'Culto Domingo Manhã',
              sessionDate: todayIso,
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
              activeCheckinsCount: 3,
              pendingPickupCheckinsCount: 1,
              checkedOutCount: 0,
              totalCheckinsCount: 3,
              visitorsCount: 0,
              pendingAlertsCount: 0,
              roomBreakdown: [],
              closedAt: null,
              createdAt: '2026-12-29T12:00:00.000Z',
              updatedAt: '2026-12-29T12:00:00.000Z',
            },
          ],
        } as never;
      }
      if (path === '/kids-scheduling/me/upcoming') {
        return {
          assignments: [
            {
              occurrenceId: '550e8400-e29b-41d4-a716-446655440070',
              scheduleId: '550e8400-e29b-41d4-a716-446655440071',
              serviceDate: todayIso,
              startTime: '09:30',
              title: 'Culto Domingo Manhã',
              teamId: '550e8400-e29b-41d4-a716-446655440072',
              teamName: 'Equipe Azul',
              teamColorHex: '#2563EB',
              rooms: [
                {
                  roomId: ROOM_ID_2,
                  roomName: 'Juniores',
                  lessonTitle: 'Lição 1',
                  materialStatus: 'DELIVERED',
                  materialUrl: null,
                },
              ],
            },
          ],
        } as never;
      }
      if (path === '/kids/rooms') {
        return {
          data: [
            {
              id: ROOM_ID_2,
              churchId: '550e8400-e29b-41d4-a716-446655440000',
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
          ],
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

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    const banner = await screen.findByRole('region', {
      name: 'Atalho rápido do check-in infantil',
    });
    expect(
      await within(banner).findByRole('link', { name: 'Fazer chamada — Juniores' }),
    ).toHaveAttribute('href', '/checkin/juniores');
    expect(within(banner).getByText('Sua sala hoje: Juniores')).toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: 'Ver salas' })).toHaveAttribute(
      'href',
      '/kids',
    );
  });
});
