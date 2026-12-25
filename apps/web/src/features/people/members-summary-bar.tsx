import type { MembersOverviewSummaryDto } from '@comuniva/shared';
import { Cake, HandHeart, Home, UserCheck, Users, UserPlus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { MONTH_LABELS } from './people-helpers';

export interface MembersSummaryBarProps {
  summary: MembersOverviewSummaryDto | undefined;
  isPending: boolean;
  isError: boolean;
  activeBirthMonth: string;
  onToggleBirthdaysFilter: (month: number) => void;
}

export function MembersSummaryBar({
  summary,
  isPending,
  isError,
  activeBirthMonth,
  onToggleBirthdaysFilter,
}: MembersSummaryBarProps) {
  if (isError) {
    return null;
  }

  const monthLabel =
    summary !== undefined
      ? (MONTH_LABELS.find((m) => m.value === summary.referenceMonth)?.label ?? 'Mês atual')
      : 'Mês atual';
  const isBirthdaysActive =
    summary !== undefined && activeBirthMonth === String(summary.referenceMonth);

  return (
    <section
      aria-label="Resumo da membresia"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      <Card>
        <CardContent className="flex items-start justify-between gap-2 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Membros</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              {isPending ? '—' : (summary?.members ?? 0)}
            </p>
          </div>
          <UserCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-start justify-between gap-2 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Congregados</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              {isPending ? '—' : (summary?.attendees ?? 0)}
            </p>
          </div>
          <Users className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-start justify-between gap-2 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Visitantes</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              {isPending ? '—' : (summary?.visitors ?? 0)}
            </p>
          </div>
          <UserPlus className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-start justify-between gap-2 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Famílias</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              {isPending ? '—' : (summary?.familiesWithActiveMembers ?? 0)}
            </p>
          </div>
          <Home className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </CardContent>
      </Card>

      <button
        type="button"
        disabled={isPending || !summary}
        aria-pressed={isBirthdaysActive}
        onClick={() => {
          if (summary) {
            onToggleBirthdaysFilter(summary.referenceMonth);
          }
        }}
        className={`rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60 ${
          isBirthdaysActive
            ? 'border-primary bg-primary-soft/50 shadow-sm'
            : 'border-border bg-surface hover:border-primary/50 hover:bg-surface-muted/40'
        }`}
      >
        <div className="flex items-start justify-between gap-2 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Aniversariantes</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              {isPending ? '—' : (summary?.birthdaysThisMonth ?? 0)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-primary">
              {isBirthdaysActive ? `${monthLabel} (ativo)` : `Filtrar ${monthLabel}`}
            </p>
          </div>
          <Cake className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        </div>
      </button>

      <Card>
        <CardContent className="flex items-start justify-between gap-2 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Servindo</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink">
              {isPending ? '—' : (summary?.servingTotal ?? 0)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              {isPending
                ? 'Carregando...'
                : `Louvor: ${summary?.servingWorship ?? 0} · Infantil: ${summary?.servingKids ?? 0}`}
            </p>
          </div>
          <HandHeart className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        </CardContent>
      </Card>
    </section>
  );
}
