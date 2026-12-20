import { ChurchRole } from '@comuniva/shared';
import {
  ArrowRight,
  Baby,
  Building2,
  Calendar,
  Clock,
  ListMusic,
  Music,
  UserCircle,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-context';
import { CHURCH_ROLE_LABELS, getUserInitials } from '@/features/auth/auth-helpers';
import { canManagePeople } from '@/features/people/people-helpers';

const ROLE_BADGE_VARIANT: Record<ChurchRole, 'primary' | 'warning' | 'secondary'> = {
  [ChurchRole.ADMIN]: 'primary',
  [ChurchRole.LEADER]: 'warning',
  [ChurchRole.MEMBER]: 'secondary',
};

export function HomePage() {
  const { user, church, role } = useAuth();

  if (!user || !church || !role) {
    return null;
  }

  const showPeopleDirectory = canManagePeople(role);

  return (
    <AppShell>
      <Card>
        <CardHeader className="flex flex-row items-start gap-3.5">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={`Foto de ${user.name}`}
              width={48}
              height={48}
              decoding="async"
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
            Acesse rapidamente os recursos disponíveis para a sua conta em {church.name}.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {showPeopleDirectory ? (
              <Link
                to="/people"
                className="group flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-primary">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">Pessoas</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      Cadastre membros, gerencie contatos e vincule contas de acesso.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                  Abrir diretório
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ) : null}

            <Link
              to="/worship/team"
              className="group flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-primary">
                  <Music className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Equipe de Louvor</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Funções, instrumentos, habilidades e combinações simultâneas do ministério.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Abrir ministério
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              to="/worship/schedules"
              className="group flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-primary">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Escalas de Louvor</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Cultos do mês, restrições da equipe, geração automática e envio para WhatsApp.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Abrir escalas
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              to="/worship/repertoire"
              className="group flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-primary">
                  <ListMusic className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Repertório de Louvor</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Catálogo de canções, tons por ministro, alerta de repetição e repertório do
                    culto.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Abrir repertório
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              to="/kids"
              className="group flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-success-bg text-primary">
                  <Baby className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Ministério Infantil</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Salas por idade, check-in/out com código, alergias e Central de Avisos.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Abrir infantil
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              to="/profile"
              className="group flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary hover:bg-surface-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-muted text-ink">
                  <UserCircle className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Meu Perfil</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    Complete ou atualize seu nome, apelido, telefone e gênero.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                Acessar meu perfil
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </div>

          <p className="text-xs leading-relaxed text-muted">
            Todos os módulos da V1 do Ministério de Louvor do Comuniva já estão disponíveis.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  );
}
