import {
  ChurchAccessAuditAction,
  ChurchRole,
  ChurchUserAccessStatus,
  type ChurchAccessAuditLogDto,
  type ChurchUserDto,
  type PaginatedChurchAccessAuditLogsResponse,
  type PaginatedChurchUsersResponse,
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
import { UsersPage } from './users-page';

void UsersPage;

const ADMIN_USER: ChurchUserDto = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  email: 'admin@igreja.com',
  name: 'Admin Principal',
  avatarUrl: null,
  role: ChurchRole.ADMIN,
  isActive: true,
  hasLoggedIn: true,
  status: ChurchUserAccessStatus.ACTIVE,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const LEADER_USER: ChurchUserDto = {
  id: '550e8400-e29b-41d4-a716-446655440002',
  email: 'lider@igreja.com',
  name: 'Líder Louvor',
  avatarUrl: null,
  role: ChurchRole.LEADER,
  isActive: true,
  hasLoggedIn: true,
  status: ChurchUserAccessStatus.ACTIVE,
  createdAt: '2026-12-02T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

const PENDING_USER: ChurchUserDto = {
  id: '550e8400-e29b-41d4-a716-446655440003',
  email: 'pendente@igreja.com',
  name: 'Pendente Teste',
  avatarUrl: null,
  role: ChurchRole.MEMBER,
  isActive: true,
  hasLoggedIn: false,
  status: ChurchUserAccessStatus.PENDING_FIRST_LOGIN,
  createdAt: '2026-12-03T10:00:00.000Z',
  updatedAt: '2026-12-03T10:00:00.000Z',
};

const AUDIT_LOG: ChurchAccessAuditLogDto = {
  id: '550e8400-e29b-41d4-a716-446655440099',
  action: ChurchAccessAuditAction.ROLE_CHANGED,
  actorUserId: ADMIN_USER.id,
  actorName: ADMIN_USER.name,
  actorEmail: ADMIN_USER.email,
  targetUserId: LEADER_USER.id,
  targetName: LEADER_USER.name,
  targetEmail: LEADER_USER.email,
  previousRole: ChurchRole.MEMBER,
  newRole: ChurchRole.LEADER,
  createdAt: '2026-12-26T10:00:00.000Z',
};

function makeUsersResponse(users: ChurchUserDto[], activeAdmins = 1): PaginatedChurchUsersResponse {
  return {
    data: users,
    pagination: {
      page: 1,
      pageSize: 20,
      totalItems: users.length,
      totalPages: 1,
    },
    summary: {
      totalUsers: users.length,
      activeAdmins,
      activeLeaders: users.filter((u) => u.isActive && u.role === ChurchRole.LEADER).length,
      activeMembers: users.filter((u) => u.isActive && u.role === ChurchRole.MEMBER).length,
      pendingFirstLogin: users.filter((u) => u.isActive && !u.hasLoggedIn).length,
      inactiveUsers: users.filter((u) => !u.isActive).length,
    },
  };
}

function makeAuditResponse(): PaginatedChurchAccessAuditLogsResponse {
  return {
    data: [AUDIT_LOG],
    pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
  };
}

function makeSession(role: ChurchRole) {
  return createMockAuthSessionDto({
    role,
    user: {
      id: ADMIN_USER.id,
      email: ADMIN_USER.email,
      name: ADMIN_USER.name,
      avatarUrl: null,
    },
  });
}

describe('UsersPage', () => {
  it('blocks LEADER without calling /users API', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession(ADMIN_USER.email));
    const sessionDto = makeSession(ChurchRole.LEADER);
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      return { data: [] } as never;
    });
    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/users'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Área restrita a administradores')).toBeInTheDocument();
    expect(getMock.mock.calls.some(([p]) => String(p).startsWith('/users'))).toBe(false);
  });

  it('renders summary, accounts, self lock badge, role change, cancel and audit history', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession(ADMIN_USER.email));
    const sessionDto = makeSession(ChurchRole.ADMIN);

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/users/audit-logs')) return makeAuditResponse() as never;
      if (path.startsWith('/users')) {
        return makeUsersResponse([ADMIN_USER, LEADER_USER, PENDING_USER], 1) as never;
      }
      return { data: [] } as never;
    });
    const patchMock = vi.fn(async (path: string, body: unknown) => {
      if (path.endsWith('/role')) {
        return { ...LEADER_USER, role: (body as { role: ChurchRole }).role } as never;
      }
      return { ...LEADER_USER, isActive: false, role: ChurchRole.MEMBER } as never;
    });
    const deleteMock = vi.fn(async () => undefined as never);

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      put: vi.fn(),
      patch: patchMock as ApiClient['patch'],
      delete: deleteMock as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/users'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Líder Louvor')).toBeInTheDocument();
    expect(screen.getByText('Você')).toBeInTheDocument();
    expect(screen.getAllByText('Aguardando 1º acesso').length).toBeGreaterThanOrEqual(2);

    // Self controls are disabled
    expect(screen.getByLabelText('Alterar papel de Admin Principal')).toBeDisabled();

    // Promote LEADER to ADMIN
    await user.selectOptions(
      screen.getByLabelText('Alterar papel de Líder Louvor'),
      ChurchRole.ADMIN,
    );
    expect(await screen.findByText('Confirmar alteração de papel')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar papel' }));

    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/users/${LEADER_USER.id}/role`,
        {
          role: ChurchRole.ADMIN,
        },
        expect.anything(),
      );
    });

    // Cancel pending pre-registration
    await user.click(screen.getByLabelText('Cancelar pré-cadastro de Pendente Teste'));
    expect(await screen.findByText('Exclusão de pré-cadastro pendente')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar pré-cadastro' }));

    await waitFor(() => {
      expect(deleteMock).toHaveBeenCalledWith(`/users/${PENDING_USER.id}`);
    });

    // Switch to Audit tab
    await user.click(screen.getByRole('tab', { name: 'Histórico' }));
    expect(await screen.findByText('Membro → Líder')).toBeInTheDocument();
    expect(screen.getAllByText('Papel alterado').length).toBeGreaterThanOrEqual(2);
  });

  it('opens pre-register dialog pre-filled from query params and submits', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession(ADMIN_USER.email));
    const sessionDto = makeSession(ChurchRole.ADMIN);

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/users')) return makeUsersResponse([ADMIN_USER], 1) as never;
      return { data: [] } as never;
    });
    const postMock = vi.fn(async () => PENDING_USER as never);

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/users?action=pre-register&name=Nova%20Pessoa&email=nova%40igreja.com'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Nova Pessoa');
    expect(within(dialog).getByLabelText('E-mail de acesso')).toHaveValue('nova@igreja.com');

    await user.click(within(dialog).getByRole('button', { name: 'Liberar acesso' }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        '/users',
        {
          name: 'Nova Pessoa',
          email: 'nova@igreja.com',
          role: ChurchRole.LEADER,
        },
        expect.anything(),
      );
    });
  });
});
