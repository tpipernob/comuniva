import { ChurchRole } from '@comuniva/shared';
import { Calendar, Home, ListMusic, LogOut, Music, UserCircle, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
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

  const canManagePeople = role === ChurchRole.ADMIN || role === ChurchRole.LEADER;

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

        <nav aria-label="Navegação principal" className="border-t border-border bg-surface px-4">
          <div className="mx-auto flex max-w-3xl items-center gap-1 overflow-x-auto">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors',
                  isActive
                    ? 'border-primary font-medium text-primary'
                    : 'border-transparent text-muted hover:text-ink',
                )
              }
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Início</span>
            </NavLink>

            {canManagePeople ? (
              <NavLink
                to="/people"
                className={({ isActive }) =>
                  cn(
                    'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors',
                    isActive
                      ? 'border-primary font-medium text-primary'
                      : 'border-transparent text-muted hover:text-ink',
                  )
                }
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Pessoas</span>
              </NavLink>
            ) : null}

            <NavLink
              to="/worship/team"
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors',
                  isActive
                    ? 'border-primary font-medium text-primary'
                    : 'border-transparent text-muted hover:text-ink',
                )
              }
            >
              <Music className="h-4 w-4" aria-hidden="true" />
              <span>Louvor</span>
            </NavLink>

            <NavLink
              to="/worship/schedules"
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors',
                  isActive
                    ? 'border-primary font-medium text-primary'
                    : 'border-transparent text-muted hover:text-ink',
                )
              }
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Escalas</span>
            </NavLink>

            <NavLink
              to="/worship/repertoire"
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors',
                  isActive
                    ? 'border-primary font-medium text-primary'
                    : 'border-transparent text-muted hover:text-ink',
                )
              }
            >
              <ListMusic className="h-4 w-4" aria-hidden="true" />
              <span>Repertório</span>
            </NavLink>

            <NavLink
              to="/profile"
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors',
                  isActive
                    ? 'border-primary font-medium text-primary'
                    : 'border-transparent text-muted hover:text-ink',
                )
              }
            >
              <UserCircle className="h-4 w-4" aria-hidden="true" />
              <span>Meu Perfil</span>
            </NavLink>
          </div>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">{children}</main>
    </div>
  );
}
