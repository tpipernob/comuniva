import { ChurchRole } from '@comuniva/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '@/features/auth/auth-context';
import {
  createFakeApiClient,
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
} from '@/features/auth/auth-test-utils';
import { AppShell } from './app-shell';

function renderShell(role: ChurchRole) {
  const fakeAuth = createFakeAuthClient(createMockSupabaseSession('user@igreja.com'));
  const sessionDto = createMockAuthSessionDto({ role });
  const fakeApi = createFakeApiClient(async (path) => {
    if (path === '/auth/me') {
      return sessionDto as never;
    }
    throw new Error(`Unexpected path: ${path}`);
  });

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider authClient={fakeAuth.authClient} apiClient={fakeApi}>
          <AppShell>
            <div>Conteúdo</div>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AppShell', () => {
  it('renders all 6 links for ADMIN/LEADER and toggles mobile menu on click and link selection', async () => {
    const user = userEvent.setup();
    renderShell(ChurchRole.ADMIN);

    expect(await screen.findByText('Igreja Comuniva Central')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Início' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pessoas' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Louvor' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escalas' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Repertório' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Infantil' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();

    const toggleButton = screen.getByRole('button', { name: 'Abrir menu de navegação' });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggleButton);
    expect(screen.getByRole('button', { name: 'Fechar menu de navegação' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('link', { name: 'Escalas' }));
    expect(screen.getByRole('button', { name: 'Abrir menu de navegação' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('hides Pessoas link for MEMBER role', async () => {
    renderShell(ChurchRole.MEMBER);

    expect(await screen.findByText('Igreja Comuniva Central')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Início' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Louvor' })).toBeInTheDocument();
  });
});
