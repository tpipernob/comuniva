import { ChurchRole } from '@comuniva/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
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
  it('renders 4-tab bottom navigation, opens Mais sheet, and shows Pessoas for ADMIN/LEADER', async () => {
    const user = userEvent.setup();
    renderShell(ChurchRole.ADMIN);

    expect(await screen.findAllByText('Igreja Comuniva Central')).not.toHaveLength(0);

    const mobileNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(mobileNav).getByRole('link', { name: 'Início' })).toBeInTheDocument();
    expect(within(mobileNav).getByRole('link', { name: 'Louvor' })).toBeInTheDocument();
    expect(within(mobileNav).getByRole('link', { name: 'Infantil' })).toBeInTheDocument();

    const moreButton = within(mobileNav).getByRole('button', { name: 'Mais' });
    expect(moreButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(moreButton);
    expect(moreButton).toHaveAttribute('aria-expanded', 'true');

    const dialog = screen.getByRole('dialog', { name: 'Mais opções' });
    expect(within(dialog).getByRole('link', { name: 'Check-in e salas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Central de Avisos' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Pessoas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Fechar menu' }));
    expect(screen.queryByRole('dialog', { name: 'Mais opções' })).not.toBeInTheDocument();
  });

  it('hides Pessoas link for MEMBER role', async () => {
    const user = userEvent.setup();
    renderShell(ChurchRole.MEMBER);

    expect(await screen.findAllByText('Igreja Comuniva Central')).not.toHaveLength(0);

    const sidebar = screen.getByRole('navigation', { name: 'Navegação lateral' });
    expect(within(sidebar).queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Escalas' })).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(mobileNav).getByRole('button', { name: 'Mais' }));
    const dialog = screen.getByRole('dialog', { name: 'Mais opções' });
    expect(within(dialog).queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();
  });
});
