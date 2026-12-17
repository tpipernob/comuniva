import { ChurchRole } from '@comuniva/shared';
import { Building2, Clock, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-context';
import { CHURCH_ROLE_LABELS, getUserInitials } from '@/features/auth/auth-helpers';

const ROLE_BADGE_VARIANT: Record<ChurchRole, 'primary' | 'warning' | 'secondary'> = {
  [ChurchRole.ADMIN]: 'primary',
  [ChurchRole.LEADER]: 'warning',
  [ChurchRole.MEMBER]: 'secondary',
};

export function HomePage() {
  const { user, church, role, signOut } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!user || !church || !role) {
    return null;
  }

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
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-fg"
            >
              C
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight text-ink">Comuniva</p>
              <p className="truncate text-xs text-muted">{church.name}</p>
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
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
        <Card>
          <CardHeader className="flex flex-row items-start gap-3.5">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={`Foto de ${user.name}`}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-sm font-semibold text-ink"
              >
                {getUserInitials(user.name)}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="truncate text-lg">Olá, {user.name}</CardTitle>
                <Badge variant={ROLE_BADGE_VARIANT[role]}>{CHURCH_ROLE_LABELS[role]}</Badge>
              </div>
              <CardDescription className="truncate">{user.email}</CardDescription>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-muted">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Igreja: <strong className="font-medium text-ink">{church.name}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Fuso horário: <strong className="font-medium text-ink">{church.timezone}</strong>
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2" className="text-base">
              Módulos da igreja
            </CardTitle>
            <CardDescription>
              Sua conta já está conectada à igreja {church.name}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted">
              Os próximos módulos do Comuniva — como gestão de pessoas, equipe de louvor, escalas
              e repertório — aparecerão aqui assim que estiverem habilitados pela liderança.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
