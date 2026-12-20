import { ChurchRole } from '@comuniva/shared';
import {
  Baby,
  Calendar,
  Home,
  ListMusic,
  LogOut,
  Menu,
  Music,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { cn } from '@/lib/cn';

export interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { church, role, signOut } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const canManagePeople = role === ChurchRole.ADMIN || role === ChurchRole.LEADER;

  const navItems = [
    { to: '/', label: 'Início', icon: Home, end: true },
    ...(canManagePeople ? [{ to: '/people', label: 'Pessoas', icon: Users, end: false }] : []),
    { to: '/worship/team', label: 'Louvor', icon: Music, end: false },
    { to: '/worship/schedules', label: 'Escalas', icon: Calendar, end: false },
    { to: '/worship/repertoire', label: 'Repertório', icon: ListMusic, end: false },
    { to: '/kids', label: 'Infantil', icon: Baby, end: false },
    { to: '/profile', label: 'Meu Perfil', icon: UserCircle, end: false },
  ];

  useEffect(() => {
    if (!isMobileMenuOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-fg"
            >
              C
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight text-ink">Comuniva</p>
              {church ? <p className="truncate text-xs text-muted">{church.name}</p> : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-9 px-0 md:hidden"
              aria-label={isMobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="primary-navigation"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            >
              {isMobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={isSigningOut}
              onClick={() => {
                void handleSignOut();
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{isSigningOut ? 'Saindo...' : 'Sair'}</span>
            </Button>
          </div>
        </div>

        <nav
          id="primary-navigation"
          aria-label="Navegação principal"
          className={cn(
            'border-t border-border bg-surface px-4',
            isMobileMenuOpen ? 'block' : 'hidden md:block',
          )}
        >
          <div className="mx-auto grid max-w-3xl grid-cols-2 gap-1.5 py-2 md:flex md:items-center md:gap-1 md:py-0">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setIsMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm transition-colors md:rounded-none md:border-b-2 md:bg-transparent md:hover:bg-transparent',
                    isActive
                      ? 'bg-primary/10 font-medium text-primary md:border-primary'
                      : 'text-muted hover:bg-surface-muted hover:text-ink md:border-transparent',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">{children}</main>
    </div>
  );
}
