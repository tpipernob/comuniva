import { ChurchRole } from '@comuniva/shared';
import {
  Baby,
  Bell,
  Calendar,
  Home,
  ListMusic,
  LogOut,
  MoreHorizontal,
  Music,
  Shield,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { CHURCH_ROLE_LABELS, getUserInitials } from '@/features/auth/auth-helpers';
import { cn } from '@/lib/cn';

export interface AppShellProps {
  children: ReactNode;
}

const ROLE_BADGE_VARIANT: Record<ChurchRole, 'primary' | 'secondary'> = {
  [ChurchRole.ADMIN]: 'primary',
  [ChurchRole.MEMBER]: 'secondary',
};

export function AppShell({ children }: AppShellProps) {
  const { user, church, role, access, signOut } = useAuth();
  const location = useLocation();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const closeMoreButtonRef = useRef<HTMLButtonElement>(null);

  const isAdmin = role === ChurchRole.ADMIN;
  const canManagePeople = access?.canManagePeople ?? isAdmin;
  const canManageUsers = access?.canManageUsers ?? isAdmin;
  const canViewWorship = access?.worship.canView ?? isAdmin;
  const canOperateKids = access?.kids.canOperate ?? isAdmin;
  const canViewKidsAlerts = access?.kids.canViewAlerts ?? isAdmin;
  const hasKidsDependents = access?.kids.hasKidsDependents ?? false;
  const hasKidsRelation = canOperateKids || canViewKidsAlerts || hasKidsDependents;
  const kidsTabTarget =
    !canOperateKids && !hasKidsDependents && canViewKidsAlerts ? '/kids/alerts' : '/kids';
  const isWorshipActive = location.pathname.startsWith('/worship');
  const isKidsActive = location.pathname.startsWith('/kids');
  const isProfileActive = location.pathname.startsWith('/profile');
  const isMoreRouteActive =
    location.pathname.startsWith('/people') ||
    location.pathname.startsWith('/users') ||
    location.pathname.startsWith('/profile');

  useEffect(() => {
    if (!isMoreOpen) {
      return;
    }

    closeMoreButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMoreOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMoreOpen]);

  useEffect(() => {
    setIsMoreOpen(false);
  }, [location.pathname]);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  }

  const kidsNavItems = canOperateKids
    ? [
        { to: '/kids', label: 'Check-in e salas', icon: Baby, end: true },
        { to: '/kids/alerts', label: 'Central de Avisos', icon: Bell },
      ]
    : hasKidsDependents && canViewKidsAlerts
      ? [
          { to: '/kids', label: 'Meus filhos', icon: Baby, end: true },
          { to: '/kids/alerts', label: 'Central de Avisos', icon: Bell },
        ]
      : hasKidsDependents
        ? [{ to: '/kids', label: 'Meus filhos', icon: Baby, end: true }]
        : canViewKidsAlerts
          ? [{ to: '/kids/alerts', label: 'Central de Avisos', icon: Bell }]
          : [];

  const sidebarGroups = [
    ...(canViewWorship
      ? [
          {
            label: 'Louvor',
            items: [
              { to: '/worship/schedules', label: 'Escalas', icon: Calendar },
              { to: '/worship/repertoire', label: 'Repertório', icon: ListMusic },
              { to: '/worship/team', label: 'Equipe', icon: Music },
            ],
          },
        ]
      : []),
    ...(kidsNavItems.length > 0
      ? [
          {
            label: 'Infantil',
            items: kidsNavItems,
          },
        ]
      : []),
    {
      label: 'Igreja',
      items: [
        ...(canManagePeople ? [{ to: '/people', label: 'Pessoas', icon: Users }] : []),
        ...(canManageUsers ? [{ to: '/users', label: 'Acessos', icon: Shield }] : []),
        { to: '/profile', label: 'Meu Perfil', icon: UserCircle },
      ],
    },
  ];

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-fg focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
      >
        Pular para o conteúdo principal
      </a>
      {/* Desktop fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-fg"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 4v16" />
              <path d="M7 9h10" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold leading-tight text-ink">
              Comuniva
            </p>
            {church ? <p className="truncate text-xs text-muted">{church.name}</p> : null}
          </div>
        </div>

        <nav
          aria-label="Navegação lateral"
          className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4"
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'flex min-h-10 items-center gap-2.5 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isActive
                  ? 'bg-primary-soft font-semibold text-primary'
                  : 'font-medium text-muted hover:bg-surface-muted hover:text-ink',
              )
            }
          >
            <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Início</span>
          </NavLink>

          {sidebarGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <p className="px-3 pb-1 text-xs font-semibold text-muted">{group.label}</p>
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-10 items-center gap-2.5 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isActive
                        ? 'bg-primary-soft font-semibold text-primary'
                        : 'font-medium text-muted hover:bg-surface-muted hover:text-ink',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-3 border-t border-border p-4">
          {user ? (
            <div className="flex items-center gap-2.5">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={`Foto de ${user.name}`}
                  width={36}
                  height={36}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full border border-border object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-fg"
                >
                  {getUserInitials(user.name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight text-ink">{user.name}</p>
                {role ? (
                  <Badge variant={ROLE_BADGE_VARIANT[role]} className="mt-1">
                    {CHURCH_ROLE_LABELS[role]}
                  </Badge>
                ) : null}
              </div>
            </div>
          ) : null}

          <Button
            variant="outline"
            size="sm"
            className="w-full justify-center"
            disabled={isSigningOut}
            onClick={() => {
              void handleSignOut();
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{isSigningOut ? 'Saindo...' : 'Sair'}</span>
          </Button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-xs lg:hidden">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-fg"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 4v16" />
                <path d="M7 9h10" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold leading-tight text-ink">
                Comuniva
              </p>
              {church ? <p className="truncate text-xs text-muted">{church.name}</p> : null}
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <Link
                to="/profile"
                aria-label="Meu Perfil"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    width={36}
                    height={36}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  getUserInitials(user.name)
                )}
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main content area */}
      <div className="lg:pl-64">
        <main
          id="main-content"
          className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>

      {/* Mobile "Mais" bottom sheet */}
      {isMoreOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-end bg-ink/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mais opções"
          id="more-navigation-sheet"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsMoreOpen(false);
            }
          }}
        >
          <div className="flex max-h-[85dvh] w-full flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-2xl bg-surface px-5 pt-3 pb-6">
            <div className="mx-auto h-1 w-10 rounded-full bg-border" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <p className="font-display text-xl font-semibold text-ink">Mais opções</p>
              <button
                ref={closeMoreButtonRef}
                type="button"
                aria-label="Fechar menu"
                onClick={() => setIsMoreOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {sidebarGroups.map((group) => (
                <div key={group.label} className="flex flex-col">
                  <p className="px-1 pb-1.5 text-xs font-semibold text-muted">{group.label}</p>
                  <div className="flex flex-col divide-y divide-border">
                    {group.items.map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        onClick={() => setIsMoreOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex min-h-12 items-center gap-3 px-1 text-sm transition-colors',
                            isActive ? 'font-semibold text-primary' : 'font-medium text-ink',
                          )
                        }
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-muted text-primary">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <Button
              variant="dangerSoft"
              size="md"
              className="mt-1 w-full"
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
      ) : null}

      {/* Mobile fixed 4-tab bottom navigation bar */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/98 backdrop-blur-xs lg:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-around px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isActive ? 'font-bold text-primary' : 'font-medium text-muted hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute -top-1 h-[3px] w-7 rounded-full',
                    isActive ? 'bg-primary' : 'bg-transparent',
                  )}
                />
                <Home className="h-5 w-5" aria-hidden="true" />
                <span>Início</span>
              </>
            )}
          </NavLink>

          {canViewWorship ? (
            <NavLink
              to="/worship/schedules"
              aria-current={isWorshipActive ? 'page' : undefined}
              className={cn(
                'relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isWorshipActive
                  ? 'font-bold text-primary'
                  : 'font-medium text-muted hover:text-ink',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -top-1 h-[3px] w-7 rounded-full',
                  isWorshipActive ? 'bg-primary' : 'bg-transparent',
                )}
              />
              <Music className="h-5 w-5" aria-hidden="true" />
              <span>Louvor</span>
            </NavLink>
          ) : null}

          {hasKidsRelation ? (
            <NavLink
              to={kidsTabTarget}
              aria-current={isKidsActive ? 'page' : undefined}
              className={cn(
                'relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isKidsActive ? 'font-bold text-primary' : 'font-medium text-muted hover:text-ink',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -top-1 h-[3px] w-7 rounded-full',
                  isKidsActive ? 'bg-primary' : 'bg-transparent',
                )}
              />
              <Baby className="h-5 w-5" aria-hidden="true" />
              <span>Infantil</span>
            </NavLink>
          ) : null}

          {!canViewWorship && !hasKidsRelation ? (
            <NavLink
              to="/profile"
              aria-current={isProfileActive ? 'page' : undefined}
              className={cn(
                'relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isProfileActive
                  ? 'font-bold text-primary'
                  : 'font-medium text-muted hover:text-ink',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -top-1 h-[3px] w-7 rounded-full',
                  isProfileActive ? 'bg-primary' : 'bg-transparent',
                )}
              />
              <UserCircle className="h-5 w-5" aria-hidden="true" />
              <span>Perfil</span>
            </NavLink>
          ) : null}

          <button
            type="button"
            aria-expanded={isMoreOpen}
            aria-controls="more-navigation-sheet"
            onClick={() => setIsMoreOpen((prev) => !prev)}
            className={cn(
              'relative flex min-h-12 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-md px-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              isMoreOpen || isMoreRouteActive
                ? 'font-bold text-primary'
                : 'font-medium text-muted hover:text-ink',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'absolute -top-1 h-[3px] w-7 rounded-full',
                isMoreOpen || isMoreRouteActive ? 'bg-primary' : 'bg-transparent',
              )}
            />
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            <span>Mais</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
