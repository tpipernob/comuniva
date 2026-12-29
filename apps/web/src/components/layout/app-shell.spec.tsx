import { ChurchRole, type AuthSessionAccessDto } from '@comuniva/shared';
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

function renderShell(role: ChurchRole, accessOverride?: Partial<AuthSessionAccessDto>) {
  const fakeAuth = createFakeAuthClient(createMockSupabaseSession('user@igreja.com'));
  const baseSession = createMockAuthSessionDto({ role });
  const sessionDto = {
    ...baseSession,
    access: {
      ...baseSession.access,
      ...accessOverride,
    },
  };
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
  it('renders all modules for ADMIN (Louvor, Infantil, Pessoas, Acessos and Meu Perfil)', async () => {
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
    expect(within(dialog).getByRole('link', { name: 'Check-in' })).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole('link', { name: 'Escalas' })
        .some((link) => link.getAttribute('href') === '/kids/schedules'),
    ).toBe(true);
    expect(within(dialog).getByRole('link', { name: 'Equipe e Salas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Central de Avisos' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Pessoas' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Acessos' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Fechar menu' }));
    expect(screen.queryByRole('dialog', { name: 'Mais opções' })).not.toBeInTheDocument();
  });

  it('hides Louvor, Infantil, Pessoas and Acessos for MEMBER without ministries or dependents', async () => {
    const user = userEvent.setup();
    renderShell(ChurchRole.MEMBER);

    expect(await screen.findAllByText('Igreja Comuniva Central')).not.toHaveLength(0);

    const sidebar = screen.getByRole('navigation', { name: 'Navegação lateral' });
    expect(within(sidebar).queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Acessos' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Escalas' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Repertório' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Check-in' })).not.toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(mobileNav).queryByRole('link', { name: 'Louvor' })).not.toBeInTheDocument();
    expect(within(mobileNav).queryByRole('link', { name: 'Infantil' })).not.toBeInTheDocument();
    expect(within(mobileNav).getByRole('link', { name: 'Perfil' })).toBeInTheDocument();

    await user.click(within(mobileNav).getByRole('button', { name: 'Mais' }));
    const dialog = screen.getByRole('dialog', { name: 'Mais opções' });
    expect(within(dialog).queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('link', { name: 'Escalas' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();
  });

  it('shows Louvor only (without Infantil) for worship-only MEMBER', async () => {
    renderShell(ChurchRole.MEMBER, {
      worship: { canView: true, canManage: false, role: 'MEMBER' },
    });

    expect(await screen.findAllByText('Igreja Comuniva Central')).not.toHaveLength(0);
    const sidebar = screen.getByRole('navigation', { name: 'Navegação lateral' });
    expect(within(sidebar).getByRole('link', { name: 'Escalas' })).toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Repertório' })).toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Equipe' })).toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Check-in' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(mobileNav).getByRole('link', { name: 'Louvor' })).toBeInTheDocument();
    expect(within(mobileNav).queryByRole('link', { name: 'Infantil' })).not.toBeInTheDocument();
  });

  it('shows Meus filhos (without Central de Avisos or Louvor) for parent MEMBER with dependents', async () => {
    renderShell(ChurchRole.MEMBER, {
      kids: {
        canManage: false,
        canOperate: false,
        canViewAlerts: false,
        canEditAlertSettings: false,
        hasKidsDependents: true,
        role: null,
      },
    });

    expect(await screen.findAllByText('Igreja Comuniva Central')).not.toHaveLength(0);
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(mobileNav).getByRole('link', { name: 'Infantil' })).toHaveAttribute(
      'href',
      '/kids',
    );
    expect(within(mobileNav).queryByRole('link', { name: 'Louvor' })).not.toBeInTheDocument();

    const sidebar = screen.getByRole('navigation', { name: 'Navegação lateral' });
    expect(within(sidebar).getByRole('link', { name: 'Meus filhos' })).toBeInTheDocument();
    expect(
      within(sidebar).queryByRole('link', { name: 'Central de Avisos' }),
    ).not.toBeInTheDocument();
  });

  it('shows only Central de Avisos for MEDIA-only MEMBER without dependents or worship', async () => {
    renderShell(ChurchRole.MEMBER, {
      kids: {
        canManage: false,
        canOperate: false,
        canViewAlerts: true,
        canEditAlertSettings: false,
        hasKidsDependents: false,
        role: 'MEDIA',
      },
    });

    expect(await screen.findAllByText('Igreja Comuniva Central')).not.toHaveLength(0);
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(mobileNav).getByRole('link', { name: 'Infantil' })).toHaveAttribute(
      'href',
      '/kids/alerts',
    );
    expect(within(mobileNav).queryByRole('link', { name: 'Louvor' })).not.toBeInTheDocument();

    const sidebar = screen.getByRole('navigation', { name: 'Navegação lateral' });
    expect(within(sidebar).getByRole('link', { name: 'Central de Avisos' })).toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Check-in' })).not.toBeInTheDocument();
    expect(within(sidebar).queryByRole('link', { name: 'Meus filhos' })).not.toBeInTheDocument();
  });
});
