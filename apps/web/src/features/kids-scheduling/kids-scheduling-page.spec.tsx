import {
  ChurchRole,
  KidsAnnualScheduleStatus,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  KidsTeamRole,
  type KidsAnnualScheduleDetailDto,
} from '@comuniva/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const YEAR_ID = '550e8400-e29b-41d4-a716-446655440100';
const TEAM_BLUE = '550e8400-e29b-41d4-a716-446655440201';
const ROOM_KIDS = '550e8400-e29b-41d4-a716-446655440301';

const sampleDetail: KidsAnnualScheduleDetailDto = {
  id: YEAR_ID,
  churchId: '550e8400-e29b-41d4-a716-446655440000',
  year: 2026,
  title: 'Escala Infantil 2026',
  status: KidsAnnualScheduleStatus.PUBLISHED,
  notes: null,
  publishedAt: '2026-01-01T00:00:00.000Z',
  teamsCount: 1,
  occurrencesCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  canManage: true,
  eligibleRooms: [
    {
      id: ROOM_KIDS,
      name: 'Kids',
      minAgeYears: 6,
      maxAgeYears: 10,
      displayOrder: 0,
      isActive: true,
    },
  ],
  eligibleMembers: [],
  teams: [
    {
      id: TEAM_BLUE,
      annualScheduleId: YEAR_ID,
      name: 'Equipe Azul',
      colorHex: '#0E86A8',
      rotationOrder: 0,
      isActive: true,
      members: [
        {
          id: '550e8400-e29b-41d4-a716-446655440401',
          teamId: TEAM_BLUE,
          roomId: ROOM_KIDS,
          roomName: 'Kids',
          kidsTeamMemberId: '550e8400-e29b-41d4-a716-446655440501',
          personId: '550e8400-e29b-41d4-a716-446655440601',
          fullName: 'Aline Silva',
          displayName: 'Aline',
          role: KidsTeamRole.VOLUNTEER,
          isTeamMemberActive: true,
          displayOrder: 0,
          notes: null,
        },
      ],
    },
  ],
  occurrences: [
    {
      id: '550e8400-e29b-41d4-a716-446655440701',
      annualScheduleId: YEAR_ID,
      serviceDate: '2026-10-04',
      startTime: null,
      title: 'Culto Domingo',
      teamId: TEAM_BLUE,
      teamName: 'Equipe Azul',
      teamColorHex: '#0E86A8',
      status: KidsRotationOccurrenceStatus.SCHEDULED,
      isExtraService: false,
      isTeamOverride: false,
      notes: null,
      lessons: [
        {
          id: '550e8400-e29b-41d4-a716-446655440801',
          occurrenceId: '550e8400-e29b-41d4-a716-446655440701',
          roomId: ROOM_KIDS,
          roomName: 'Kids',
          lessonTitle: 'As muralhas caíram',
          materialStatus: KidsLessonMaterialStatus.DELIVERED,
          materialDeliveredAt: '2026-10-01T00:00:00.000Z',
          materialNotes: null,
          materialUrl: null,
          updatedAt: '2026-10-01T00:00:00.000Z',
        },
      ],
    },
  ],
};

describe('KidsSchedulingPage (/kids/schedules)', () => {
  it('renders annual calendar, lessons tab, and teams tab for ADMIN', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/kids-scheduling/years')) {
          return {
            canManage: true,
            data: [
              {
                id: sampleDetail.id,
                churchId: sampleDetail.churchId,
                year: sampleDetail.year,
                title: sampleDetail.title,
                status: sampleDetail.status,
                notes: sampleDetail.notes,
                publishedAt: sampleDetail.publishedAt,
                teamsCount: 1,
                occurrencesCount: 1,
                createdAt: sampleDetail.createdAt,
                updatedAt: sampleDetail.updatedAt,
              },
            ],
            initialDetail: sampleDetail,
          } as never;
        }
        if (path === '/kids-scheduling/me/upcoming') {
          return {
            todayIso: '2026-10-01',
            assignments: [
              {
                annualScheduleId: YEAR_ID,
                year: 2026,
                occurrenceId: sampleDetail.occurrences[0]!.id,
                serviceDate: '2026-10-04',
                startTime: null,
                title: 'Culto Domingo',
                teamId: TEAM_BLUE,
                teamName: 'Equipe Azul',
                teamColorHex: '#0E86A8',
                rooms: [
                  {
                    roomId: ROOM_KIDS,
                    roomName: 'Kids',
                    lessonTitle: 'As muralhas caíram',
                    materialStatus: KidsLessonMaterialStatus.DELIVERED,
                    materialNotes: null,
                    materialUrl: null,
                    sameTeamMembers: ['Aline'],
                    otherTeamsPeers: [],
                  },
                ],
              },
            ],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      authClient: fakeAuth.authClient,
      apiClient,
      initialEntries: ['/kids/schedules'],
    });

    expect(await screen.findByText('Escalas e lições')).toBeInTheDocument();
    expect(await screen.findByText('Sua próxima escala')).toBeInTheDocument();
    expect(screen.getByText('JANEIRO'.toLowerCase(), { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Lições por Sala' }));
    expect(await screen.findByText('As muralhas caíram')).toBeInTheDocument();
    expect(screen.getByText('Entregue')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Equipes' }));
    expect(await screen.findByText('Aline')).toBeInTheDocument();
  });

  it('redirects MEDIA role away from /kids/schedules and shows read-only view for VOLUNTEER', async () => {
    const mediaAuth = createFakeAuthClient(createMockSupabaseSession('media@igreja.com'));
    const mediaSession = createMockAuthSessionDto({
      role: ChurchRole.MEMBER,
      access: {
        canManagePeople: false,
        canManageUsers: false,
        worship: { canView: false, canManage: false, role: null },
        kids: {
          canManage: false,
          canOperate: false,
          canViewAlerts: true,
          canEditAlertSettings: false,
          hasKidsDependents: false,
          role: KidsTeamRole.MEDIA,
        },
      },
    });
    const mediaApi: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return mediaSession as never;
        if (path === '/people/me/dependents') return { data: [] } as never;
        if (path.startsWith('/people/me/family')) {
          return {
            family: null,
            pendingInvitationsSent: [],
            pendingInvitationsReceived: [],
            pendingLinkRequestsSent: [],
            pendingLinkRequestsReceived: [],
          } as never;
        }
        if (path === '/kids/sessions') return { data: [] } as never;
        if (path === '/kids/alerts') return { data: [] } as never;
        return { data: [] } as never;
      }),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };
    const { unmount } = renderAuthApp({
      authClient: mediaAuth.authClient,
      apiClient: mediaApi,
      initialEntries: ['/kids/schedules'],
    });
    expect(await screen.findAllByText('Central de Avisos')).not.toHaveLength(0);
    expect(screen.queryByText('Escalas e lições')).not.toBeInTheDocument();
    unmount();

    const volAuth = createFakeAuthClient(createMockSupabaseSession('vol@igreja.com'));
    const volSession = createMockAuthSessionDto({
      role: ChurchRole.MEMBER,
      access: {
        canManagePeople: false,
        canManageUsers: false,
        worship: { canView: false, canManage: false, role: null },
        kids: {
          canManage: false,
          canOperate: true,
          canViewAlerts: true,
          canEditAlertSettings: false,
          hasKidsDependents: false,
          role: KidsTeamRole.VOLUNTEER,
        },
      },
    });
    const volDetail = { ...sampleDetail, canManage: false };
    const volApi: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return volSession as never;
        if (path.startsWith('/kids-scheduling/years')) {
          return { canManage: false, data: [volDetail], initialDetail: volDetail } as never;
        }
        if (path === '/kids-scheduling/me/upcoming') {
          return { todayIso: '2026-10-01', assignments: [] } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };
    renderAuthApp({
      authClient: volAuth.authClient,
      apiClient: volApi,
      initialEntries: ['/kids/schedules'],
    });
    expect(await screen.findByText('Escalas e lições')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo ano' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar escala' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voltar p/ rascunho' })).not.toBeInTheDocument();
  });
});
