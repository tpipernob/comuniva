import { ChurchRole, ErrorCode } from '@comuniva/shared';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '@/lib/api-client';
import { clearPostAuthRedirect, peekPostAuthRedirect, savePostAuthRedirect } from './auth-helpers';
import {
  createFakeApiClient,
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from './auth-test-utils';

describe('Auth flow, ProtectedRoute, AuthCallbackPage and HomePage', () => {
  beforeEach(() => {
    clearPostAuthRedirect();
  });
  it('redirects unauthenticated users from / to /login, then renders HomePage after sign-in and signs out cleanly', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const sessionDto = createMockAuthSessionDto({
      user: {
        id: '550e8400-e29b-41d4-a716-446655440010',
        email: 'joao@igreja.com',
        name: 'João Louvor',
        avatarUrl: null,
      },
      church: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Igreja Batista Vida',
        slug: 'batista-vida',
        timezone: 'America/Sao_Paulo',
      },
      role: ChurchRole.ADMIN,
    });
    const fakeApi = createFakeApiClient(async (path) => {
      if (path === '/auth/me') {
        return sessionDto as never;
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderAuthApp({
      initialEntries: ['/'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();

    act(() => {
      fakeAuth.triggerAuthChange('SIGNED_IN', createMockSupabaseSession('joao@igreja.com'));
    });

    expect(await screen.findByRole('heading', { name: 'Olá, João Louvor' })).toBeInTheDocument();
    expect(screen.getAllByText('Igreja Batista Vida').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Administrador')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => {
      expect(fakeAuth.signOutMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();
  });

  it('displays pt-BR Conta desativada feedback for 403 USER_INACTIVE and allows switching account', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('inativo@igreja.com'));
    const fakeApi = createFakeApiClient(async () => {
      throw new ApiClientError(403, ErrorCode.USER_INACTIVE, 'Usuário desativado.');
    });

    renderAuthApp({
      initialEntries: ['/'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByText('Conta desativada')).toBeInTheDocument();
    expect(screen.getByText('inativo@igreja.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sair e trocar de conta' }));

    await waitFor(() => {
      expect(fakeAuth.signOutMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();
  });

  it('displays pt-BR E-mail ainda não verificado feedback for 403 EMAIL_NOT_VERIFIED and allows signing out', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('naoverificado@igreja.com'));
    const fakeApi = createFakeApiClient(async () => {
      throw new ApiClientError(403, ErrorCode.EMAIL_NOT_VERIFIED, 'E-mail ainda não verificado.');
    });

    renderAuthApp({
      initialEntries: ['/'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByText('E-mail ainda não verificado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sair e trocar de conta' }));

    await waitFor(() => {
      expect(fakeAuth.signOutMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();
  });

  it('signs out automatically and redirects to /login when /auth/me returns 401 UNAUTHORIZED', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('expirado@igreja.com'));
    const fakeApi = createFakeApiClient(async () => {
      throw new ApiClientError(401, ErrorCode.UNAUTHORIZED, 'Token expirado.');
    });

    renderAuthApp({
      initialEntries: ['/'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    await waitFor(() => {
      expect(fakeAuth.signOutMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();
  });

  it('exchanges ?code= on AuthCallbackPage, resolves /auth/me and navigates to /', async () => {
    const fakeAuth = createFakeAuthClient(null);
    const supabaseSession = createMockSupabaseSession('novo@igreja.com');
    fakeAuth.exchangeCodeForSessionMock.mockImplementationOnce(async () => {
      fakeAuth.triggerAuthChange('SIGNED_IN', supabaseSession);
      return { data: { session: supabaseSession }, error: null };
    });
    const fakeApi = createFakeApiClient(
      async () =>
        createMockAuthSessionDto({
          user: {
            id: '550e8400-e29b-41d4-a716-446655440020',
            email: 'novo@igreja.com',
            name: 'Novo Membro',
            avatarUrl: null,
          },
          role: ChurchRole.ADMIN,
        }) as never,
    );

    renderAuthApp({
      initialEntries: ['/auth/callback?code=pkce-code-123'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    await waitFor(() => {
      expect(fakeAuth.exchangeCodeForSessionMock).toHaveBeenCalledWith('pkce-code-123');
    });

    expect(await screen.findByRole('heading', { name: 'Olá, Novo Membro' })).toBeInTheDocument();
    expect(screen.getByText('Administrador')).toBeInTheDocument();
  });

  it('renders pt-BR error state with link back to /login when callback URL has error param', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/auth/callback?error=access_denied&error_description=User+denied+access'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByText('Falha na autenticação')).toBeInTheDocument();
    expect(fakeAuth.exchangeCodeForSessionMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Voltar para o login' }));

    expect(await screen.findByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();
  });

  it('redirects authenticated users from /me to /worship/team', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const fakeApi = createFakeApiClient(async (path) => {
      if (path === '/auth/me') {
        return sessionDto as never;
      }
      if (path === '/worship-team/me') {
        return { canManage: false, membership: null } as never;
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderAuthApp({
      initialEntries: ['/me'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByText('Ministério de Louvor')).toBeInTheDocument();
  });

  it('retries transient 503/network cold-start errors on /auth/me and authenticates once API recovers', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({
      user: {
        id: '550e8400-e29b-41d4-a716-446655440030',
        email: 'membro@igreja.com',
        name: 'Lucas Teclado',
        avatarUrl: null,
      },
    });
    let attempts = 0;
    const fakeApi = createFakeApiClient(async (path) => {
      if (path === '/auth/me') {
        attempts += 1;
        if (attempts === 1) {
          throw new ApiClientError(503, ErrorCode.INTERNAL_ERROR, 'Waking up');
        }
        if (attempts === 2) {
          throw new TypeError('Failed to fetch');
        }
        return sessionDto as never;
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderAuthApp({
      initialEntries: ['/'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
      meRetryDelayMs: 10,
    });

    expect(await screen.findByRole('heading', { name: 'Olá, Lucas Teclado' })).toBeInTheDocument();
    expect(attempts).toBe(3);
  });

  it('shows contextual check-in message on /login and preserves /checkin destination in sessionStorage', async () => {
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/checkin/bercario'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByText('Check-in do Ministério Infantil')).toBeInTheDocument();
    expect(
      screen.getByText('Entre com sua conta para continuar direto para o check-in.'),
    ).toBeInTheDocument();
    expect(peekPostAuthRedirect()).toBe('/checkin/bercario');
  });

  it('redirects AuthCallbackPage to preserved post-auth destination and clears stored redirect', async () => {
    savePostAuthRedirect('/me');
    const fakeAuth = createFakeAuthClient(null);
    const supabaseSession = createMockSupabaseSession('voluntaria@igreja.com');
    fakeAuth.exchangeCodeForSessionMock.mockImplementationOnce(async () => {
      fakeAuth.triggerAuthChange('SIGNED_IN', supabaseSession);
      return { data: { session: supabaseSession }, error: null };
    });
    const fakeApi = createFakeApiClient(async (path) => {
      if (path === '/auth/me') {
        return createMockAuthSessionDto({ role: ChurchRole.MEMBER }) as never;
      }
      if (path === '/worship-team/me') {
        return { canManage: false, membership: null } as never;
      }
      throw new Error(`Unexpected path: ${path}`);
    });

    renderAuthApp({
      initialEntries: ['/auth/callback?code=pkce-redirect-1'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByText('Ministério de Louvor')).toBeInTheDocument();
    expect(peekPostAuthRedirect()).toBeNull();
  });

  it('blocks open-redirect values in ?next= and sessionStorage, falling back to /', async () => {
    savePostAuthRedirect('//evil.example/phish');
    expect(peekPostAuthRedirect()).toBeNull();

    const fakeAuth = createFakeAuthClient(null);
    const supabaseSession = createMockSupabaseSession('seguro@igreja.com');
    fakeAuth.exchangeCodeForSessionMock.mockImplementationOnce(async () => {
      fakeAuth.triggerAuthChange('SIGNED_IN', supabaseSession);
      return { data: { session: supabaseSession }, error: null };
    });
    const fakeApi = createFakeApiClient(
      async () =>
        createMockAuthSessionDto({
          user: {
            id: '550e8400-e29b-41d4-a716-446655440099',
            email: 'seguro@igreja.com',
            name: 'Usuário Seguro',
            avatarUrl: null,
          },
          role: ChurchRole.ADMIN,
        }) as never,
    );

    renderAuthApp({
      initialEntries: ['/auth/callback?code=pkce-safe&next=//evil.example/steal'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByRole('heading', { name: 'Olá, Usuário Seguro' })).toBeInTheDocument();
  });
});
