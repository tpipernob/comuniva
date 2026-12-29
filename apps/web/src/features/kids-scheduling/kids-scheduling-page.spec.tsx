import {
  ChurchRole,
  KidsAnnualScheduleStatus,
  KidsAnnualScheduleTeamSetup,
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

    expect(await screen.findByRole('heading', { name: 'Escalas' })).toBeInTheDocument();
    expect(await screen.findByText('Sua próxima escala')).toBeInTheDocument();
    // Tab order: Equipes | Calendário | Lições
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Equipes', 'Calendário', 'Lições']);
    // Published schedule opens directly on Calendário
    expect(screen.getByText('JANEIRO'.toLowerCase(), { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Lições' }));
    expect(await screen.findByText('As muralhas caíram')).toBeInTheDocument();
    expect(screen.getByText('Entregue')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Equipes' }));
    expect(await screen.findByText('Aline')).toBeInTheDocument();
  });

  it('opens empty DRAFT on Equipes tab without stepper, shows clean empty Calendário, unassigned notice, quick-add volunteer sheet, and team editor search', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const draftDetail: KidsAnnualScheduleDetailDto = {
      ...sampleDetail,
      status: KidsAnnualScheduleStatus.DRAFT,
      publishedAt: null,
      occurrencesCount: 0,
      occurrences: [],
      teams: [
        { ...sampleDetail.teams[0]!, members: [] },
        {
          id: '550e8400-e29b-41d4-a716-446655440202',
          annualScheduleId: YEAR_ID,
          name: 'Equipe Vermelha',
          colorHex: '#E11D48',
          rotationOrder: 1,
          isActive: true,
          members: [],
        },
      ],
      eligibleMembers: [
        {
          kidsTeamMemberId: '550e8400-e29b-41d4-a716-446655440501',
          personId: '550e8400-e29b-41d4-a716-446655440601',
          fullName: 'Aline Silva',
          displayName: 'Aline',
          role: KidsTeamRole.VOLUNTEER,
          isActive: true,
        },
        {
          kidsTeamMemberId: '550e8400-e29b-41d4-a716-446655440502',
          personId: '550e8400-e29b-41d4-a716-446655440602',
          fullName: 'Bruno Costa',
          displayName: 'Bruno',
          role: KidsTeamRole.VOLUNTEER,
          isActive: true,
        },
      ],
    };

    const postMock = vi.fn(async (path: string) => {
      if (path === '/kids/team') {
        return {
          id: '550e8400-e29b-41d4-a716-446655440599',
          personId: '550e8400-e29b-41d4-a716-446655440699',
          fullName: 'Carla Mendes',
          displayName: 'Carla',
          phone: null,
          role: KidsTeamRole.VOLUNTEER,
          isActive: true,
          notes: null,
        } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/kids-scheduling/years')) {
          return {
            canManage: true,
            data: [draftDetail],
            initialDetail: draftDetail,
          } as never;
        }
        if (path === '/kids-scheduling/me/upcoming') {
          return { todayIso: '2026-10-01', assignments: [] } as never;
        }
        if (path === '/kids/team') {
          return {
            members: [],
            eligiblePeople: [
              {
                id: '550e8400-e29b-41d4-a716-446655440699',
                fullName: 'Carla Mendes',
                displayName: 'Carla',
                phone: null,
                affiliation: 'CHURCH',
              },
            ],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock,
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      authClient: fakeAuth.authClient,
      apiClient,
      initialEntries: ['/kids/schedules'],
    });

    // Opens directly on Equipes without redundant draft stepper, showing unassigned notice
    expect(
      await screen.findByText(/Voluntários ainda sem equipe neste ano \(2\)/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Passos para publicar a escala')).not.toBeInTheDocument();

    // Quick-add volunteer sheet (inline button inside notice)
    await user.click(screen.getByRole('button', { name: 'Adicionar voluntário' }));
    expect(await screen.findByText('Carla Mendes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(postMock).toHaveBeenCalledWith(
      '/kids/team',
      { personId: '550e8400-e29b-41d4-a716-446655440699', role: KidsTeamRole.VOLUNTEER },
      expect.anything(),
    );
    await user.click(screen.getByRole('button', { name: 'Concluir' }));

    // Empty Calendário shows single clean card instead of 12 empty months
    await user.click(screen.getByRole('tab', { name: 'Calendário' }));
    expect(await screen.findByText('Nenhuma data gerada para 2026')).toBeInTheDocument();
    expect(screen.queryByText('Janeiro')).not.toBeInTheDocument();

    // Back to Equipes and search inside team editor
    await user.click(screen.getByRole('tab', { name: 'Equipes' }));
    const editButtons = screen.getAllByRole('button', { name: 'Editar equipe' });
    await user.click(editButtons[0]!);
    const searchInput = await screen.findByLabelText('Buscar voluntário por nome');
    await user.type(searchInput, 'bruno');
    expect(screen.getByRole('button', { name: 'Bruno' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aline' })).not.toBeInTheDocument();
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
    expect(screen.queryByRole('heading', { name: 'Escalas' })).not.toBeInTheDocument();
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
    expect(await screen.findByRole('heading', { name: 'Escalas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo ano' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar escala' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voltar p/ rascunho' })).not.toBeInTheDocument();
  });

  it('defaults to PRESET_DEFAULT after deleting the only draft year and creating a new one', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    let exists = true;
    const draftDetail: KidsAnnualScheduleDetailDto = {
      ...sampleDetail,
      status: KidsAnnualScheduleStatus.DRAFT,
      publishedAt: null,
      occurrencesCount: 0,
      occurrences: [],
    };
    const deleteMock = vi.fn(async () => {
      exists = false;
      return undefined as never;
    });
    const postMock = vi.fn(async (path: string) => {
      if (path === '/kids-scheduling/years') {
        return { ...draftDetail, id: '550e8400-e29b-41d4-a716-446655440999' } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/kids-scheduling/years')) {
          return exists
            ? ({ canManage: true, data: [draftDetail], initialDetail: draftDetail } as never)
            : ({ canManage: true, data: [], initialDetail: null } as never);
        }
        if (path === '/kids-scheduling/me/upcoming') {
          return { todayIso: '2026-10-01', assignments: [] } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock,
      put: vi.fn(),
      patch: vi.fn(),
      delete: deleteMock,
    };

    renderAuthApp({
      authClient: fakeAuth.authClient,
      apiClient,
      initialEntries: ['/kids/schedules'],
    });

    await user.click(await screen.findByRole('button', { name: 'Excluir rascunho' }));
    expect(await screen.findByText('Nenhuma escala anual cadastrada')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Criar primeira escala' }));
    await user.click(await screen.findByRole('button', { name: 'Criar rascunho' }));

    expect(postMock).toHaveBeenCalledWith(
      '/kids-scheduling/years',
      expect.objectContaining({
        teamSetup: KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
        cloneFromYearId: null,
      }),
      expect.anything(),
    );
  });
});
