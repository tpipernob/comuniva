import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  createFakeApiClient,
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from './auth-test-utils';

describe('LoginPage', () => {
  it('renders pt-BR login screen with Google OAuth button and Magic Link/OTP form', async () => {
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    expect(await screen.findByRole('heading', { name: 'Comuniva' })).toBeInTheDocument();
    expect(screen.getByText('Entre para acessar a área da sua igreja')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar com Microsoft' })).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar link de acesso' })).toBeInTheDocument();
  });

  it('triggers Google OAuth with /auth/callback redirect when clicking Entrar com Google', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    const googleButton = await screen.findByRole('button', { name: 'Entrar com Google' });
    await user.click(googleButton);

    await waitFor(() => {
      expect(fakeAuth.signInWithOAuthMock).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: expect.stringMatching(/\/auth\/callback$/),
        },
      });
    });
  });

  it('shows a pt-BR error alert when Google OAuth fails', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    fakeAuth.signInWithOAuthMock.mockResolvedValueOnce({
      error: { message: 'OAuth provider disabled' },
    });
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    await user.click(await screen.findByRole('button', { name: 'Entrar com Google' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível iniciar o login agora.',
    );
  });

  it('triggers Microsoft (Azure) OAuth with email scope and /auth/callback redirect when clicking Entrar com Microsoft', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    const microsoftButton = await screen.findByRole('button', { name: 'Entrar com Microsoft' });
    await user.click(microsoftButton);

    await waitFor(() => {
      expect(fakeAuth.signInWithOAuthMock).toHaveBeenCalledWith({
        provider: 'azure',
        options: {
          redirectTo: expect.stringMatching(/\/auth\/callback$/),
          scopes: 'email',
        },
      });
    });
  });

  it('shows a pt-BR error alert and re-enables buttons when Microsoft OAuth fails', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    fakeAuth.signInWithOAuthMock.mockResolvedValueOnce({
      error: { message: 'OAuth provider disabled' },
    });
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    await user.click(await screen.findByRole('button', { name: 'Entrar com Microsoft' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível iniciar o login agora.',
    );
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Entrar com Microsoft' })).toBeEnabled();
  });

  it('rejects invalid email with inline pt-BR validation without calling signInWithOtp', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    const emailInput = await screen.findByLabelText('E-mail');
    await user.type(emailInput, 'email-invalido');
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }));

    expect(await screen.findByText('Informe um endereço de e-mail válido.')).toBeInTheDocument();
    expect(fakeAuth.signInWithOtpMock).not.toHaveBeenCalled();
  });

  it('normalizes email, sends Magic Link/OTP, validates 6-10 digit OTP and verifies 8-digit code', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const supabaseSession = createMockSupabaseSession('lider@igreja.com');
    fakeAuth.verifyOtpMock.mockResolvedValueOnce({
      data: { session: supabaseSession },
      error: null,
    });
    const fakeApi = createFakeApiClient(
      async () =>
        createMockAuthSessionDto({
          user: {
            id: '550e8400-e29b-41d4-a716-446655440001',
            email: 'lider@igreja.com',
            name: 'Ana Líder',
            avatarUrl: null,
          },
        }) as never,
    );

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    const emailInput = await screen.findByLabelText('E-mail');
    await user.type(emailInput, '  Lider@Igreja.COM ');
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }));

    await waitFor(() => {
      expect(fakeAuth.signInWithOtpMock).toHaveBeenCalledWith({
        email: 'lider@igreja.com',
        options: {
          emailRedirectTo: expect.stringMatching(/\/auth\/callback$/),
          shouldCreateUser: true,
        },
      });
    });

    expect(await screen.findByText('Verifique seu e-mail')).toBeInTheDocument();
    expect(screen.getByText('lider@igreja.com')).toBeInTheDocument();

    const otpInput = screen.getByLabelText('Código de verificação');
    await user.type(otpInput, '123');
    await user.click(screen.getByRole('button', { name: 'Confirmar código' }));
    expect(
      await screen.findByText('Digite o código numérico enviado por e-mail (6 a 10 dígitos).'),
    ).toBeInTheDocument();
    expect(fakeAuth.verifyOtpMock).not.toHaveBeenCalled();

    await user.clear(otpInput);
    await user.type(otpInput, '98312653');
    await user.click(screen.getByRole('button', { name: 'Confirmar código' }));

    await waitFor(() => {
      expect(fakeAuth.verifyOtpMock).toHaveBeenCalledWith({
        email: 'lider@igreja.com',
        token: '98312653',
        type: 'email',
      });
    });

    expect(await screen.findByRole('heading', { name: 'Olá, Ana Líder' })).toBeInTheDocument();
  });

  it('also accepts 6-digit OTP codes', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const supabaseSession = createMockSupabaseSession('membro@igreja.com');
    fakeAuth.verifyOtpMock.mockResolvedValueOnce({
      data: { session: supabaseSession },
      error: null,
    });
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    await user.type(await screen.findByLabelText('E-mail'), 'membro@igreja.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }));

    const otpInput = await screen.findByLabelText('Código de verificação');
    await user.type(otpInput, '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar código' }));

    await waitFor(() => {
      expect(fakeAuth.verifyOtpMock).toHaveBeenCalledWith({
        email: 'membro@igreja.com',
        token: '123456',
        type: 'email',
      });
    });
  });

  it('allows returning to email entry when clicking Alterar e-mail', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    await user.type(await screen.findByLabelText('E-mail'), 'membro@igreja.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link de acesso' }));

    expect(await screen.findByLabelText('Código de verificação')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Alterar e-mail' }));

    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument();
    expect(screen.queryByLabelText('Código de verificação')).not.toBeInTheDocument();
  });

  it('links to the public privacy policy page and renders it without authentication', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(null);
    const fakeApi = createFakeApiClient(async () => createMockAuthSessionDto() as never);

    renderAuthApp({
      initialEntries: ['/login'],
      authClient: fakeAuth.authClient,
      apiClient: fakeApi,
    });

    const privacyLink = await screen.findByRole('link', { name: 'Política de Privacidade' });
    expect(privacyLink).toHaveAttribute('href', '/privacy');

    await user.click(privacyLink);

    expect(
      await screen.findByRole('heading', { name: 'Política de Privacidade' }),
    ).toBeInTheDocument();
  });
});
