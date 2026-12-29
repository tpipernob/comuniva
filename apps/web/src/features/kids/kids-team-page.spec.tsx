import { ChurchRole, KidsRoomCheckinMode, KidsTeamRole } from '@comuniva/shared';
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

const ROOM_KIDS = '550e8400-e29b-41d4-a716-446655440301';
const PERSON_ELIGIBLE = '550e8400-e29b-41d4-a716-446655440699';
const TM_VOL = '550e8400-e29b-41d4-a716-446655440501';

describe('KidsTeamPage (/kids/team)', () => {
  it('allows ADMIN to search and add volunteers, filter members, and manage rooms', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const postMock = vi.fn(async (path: string) => {
      if (path === '/kids/team') {
        return {
          id: '550e8400-e29b-41d4-a716-446655440599',
          personId: PERSON_ELIGIBLE,
          fullName: 'Carla Mendes',
          displayName: 'Carla',
          phone: null,
          role: KidsTeamRole.VOLUNTEER,
          isActive: true,
          notes: null,
        } as never;
      }
      if (path === '/kids/rooms/seed-defaults') {
        return { createdCount: 2 } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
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
            hasKidsDependents: false,
            role: KidsTeamRole.LEADER,
          } as never;
        }
        if (path === '/kids/team') {
          return {
            members: [
              {
                id: TM_VOL,
                personId: '550e8400-e29b-41d4-a716-446655440601',
                fullName: 'Aline Silva',
                displayName: 'Aline',
                phone: null,
                role: KidsTeamRole.VOLUNTEER,
                isActive: true,
                notes: null,
              },
            ],
            eligiblePeople: [
              {
                id: PERSON_ELIGIBLE,
                fullName: 'Carla Mendes',
                displayName: 'Carla',
                phone: null,
                affiliation: 'CHURCH',
              },
            ],
          } as never;
        }
        if (path === '/kids/rooms') {
          return {
            data: [
              {
                id: ROOM_KIDS,
                name: 'Kids',
                slug: 'kids',
                minAgeYears: 6,
                maxAgeYears: 10,
                displayOrder: 0,
                capacity: 20,
                notes: null,
                isActive: true,
              },
            ],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock,
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/kids/team'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByRole('heading', { name: 'Equipe e Salas' })).toBeInTheDocument();
    expect(await screen.findByText('Aline Silva')).toBeInTheDocument();

    // Search and add volunteer
    await user.type(screen.getByLabelText('Buscar pessoa para adicionar ao Infantil'), 'carla');
    expect(await screen.findByText('Carla Mendes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(postMock).toHaveBeenCalledWith(
      '/kids/team',
      { personId: PERSON_ELIGIBLE, role: KidsTeamRole.VOLUNTEER },
      expect.anything(),
    );

    // Filter inactive members -> empty
    await user.click(screen.getByRole('button', { name: 'Inativos' }));
    expect(screen.getByText('Nenhum integrante encontrado neste filtro.')).toBeInTheDocument();

    // Rooms tab
    await user.click(screen.getByRole('tab', { name: 'Salas' }));
    expect(await screen.findByText('Salas por faixa etária')).toBeInTheDocument();
    expect(screen.getByText('Kids')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Carregar presets' }));
    expect(postMock).toHaveBeenCalledWith(
      '/kids/rooms/seed-defaults',
      undefined,
      expect.anything(),
    );
  });

  it('redirects VOLUNTEER away from /kids/team', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('vol@igreja.com'));
    const sessionDto = createMockAuthSessionDto({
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

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: false,
            canOperateKids: true,
            canViewAlerts: true,
            canEditAlertSettings: false,
            hasKidsDependents: false,
            role: KidsTeamRole.VOLUNTEER,
          } as never;
        }
        if (path.startsWith('/kids/sessions'))
          return { data: [], nextScheduledSession: null } as never;
        if (path === '/kids/rooms') return { data: [] } as never;
        return { data: [] } as never;
      }),
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/kids/team'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Ministério Infantil')).toBeInTheDocument();
    expect(screen.queryByText('Integrantes do Infantil')).not.toBeInTheDocument();
  });

  it('opens QR Codes e Links modal from the Salas tab in /kids/team', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/team') {
          return { members: [], eligiblePeople: [] } as never;
        }
        if (path === '/kids/rooms') {
          return {
            data: [
              {
                id: '550e8400-e29b-41d4-a716-446655440030',
                churchId: '550e8400-e29b-41d4-a716-446655440000',
                name: 'Berçário',
                slug: 'bercario',
                minAgeYears: 0,
                maxAgeYears: 2,
                displayOrder: 10,
                capacity: 10,
                notes: null,
                checkinMode: KidsRoomCheckinMode.PICKUP_CODE,
                isActive: true,
                createdAt: '2026-12-20T12:00:00.000Z',
                updatedAt: '2026-12-20T12:00:00.000Z',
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
      initialEntries: ['/kids/team?tab=rooms'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    await user.click(await screen.findByRole('button', { name: 'QR Codes e Links' }));
    expect(await screen.findByText('QR Codes e Links de Chegada')).toBeInTheDocument();
    expect(screen.getByText('Recepção — Check-in Infantil')).toBeInTheDocument();
  });
});
