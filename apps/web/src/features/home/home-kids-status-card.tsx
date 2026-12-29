import type { MyChildCheckinDto } from '@comuniva/shared';
import { Baby, Bell, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { formatKidsTime } from '@/features/kids/kids-helpers';
import { cn } from '@/lib/cn';

interface HomeKidsStatusCardProps {
  activeCheckins: MyChildCheckinDto[];
  targetHref: string;
}

export function HomeKidsStatusCard({ activeCheckins, targetHref }: HomeKidsStatusCardProps) {
  if (activeCheckins.length === 0) {
    return null;
  }

  const hasActiveAlert = activeCheckins.some((item) => item.activeAlert !== null);
  const title = hasActiveAlert
    ? 'A equipe do Infantil está chamando você!'
    : activeCheckins.length === 1
      ? 'Na salinha agora'
      : `${activeCheckins.length} crianças na salinha agora`;

  return (
    <section
      role={hasActiveAlert ? 'alert' : undefined}
      aria-label={
        hasActiveAlert
          ? 'Chamados do Ministério Infantil'
          : 'Status dos seus filhos no Ministério Infantil'
      }
      className={cn(
        'flex flex-col gap-4 rounded-xl border-2 p-4 sm:p-5',
        hasActiveAlert
          ? 'border-warning-border bg-warning-bg'
          : 'border-success-border bg-success-bg',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white',
              hasActiveAlert ? 'bg-warning' : 'bg-success',
            )}
          >
            {hasActiveAlert ? (
              <Bell className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Baby className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                'text-xs font-semibold',
                hasActiveAlert ? 'text-warning' : 'text-success',
              )}
            >
              {hasActiveAlert ? 'Ministério Infantil · Chamado ativo' : 'Ministério Infantil'}
            </p>
            <h2
              className={cn(
                'text-base font-bold leading-snug sm:text-lg',
                hasActiveAlert ? 'text-warning' : 'text-ink',
              )}
            >
              {title}
            </h2>
          </div>
        </div>

        <Link
          to={targetHref}
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0 bg-surface')}
        >
          Ver no Infantil
        </Link>
      </div>

      <div
        className={
          activeCheckins.length > 1
            ? 'grid grid-cols-1 gap-3 md:grid-cols-2'
            : 'flex flex-col gap-3'
        }
      >
        {activeCheckins.map((item) => {
          const isAlerting = item.activeAlert !== null;
          return (
            <div
              key={item.id}
              className={cn(
                'rounded-lg bg-surface p-3.5 sm:p-4',
                isAlerting ? 'border-2 border-warning-border' : 'border border-success-border/70',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-base font-semibold text-ink">
                      {item.childFullName}
                    </p>
                    {isAlerting ? (
                      <Badge variant="warning" dot>
                        Chamando você
                      </Badge>
                    ) : (
                      <Badge variant="success" dot>
                        Em sala
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span>
                      Sala: <strong className="font-semibold text-ink">{item.roomName}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Entrada às {formatKidsTime(item.checkedInAt)}</span>
                    </span>
                  </div>
                </div>

                {item.pickupCode ? (
                  <div
                    className={cn(
                      'flex shrink-0 flex-col items-center justify-center rounded-lg px-3.5 py-2 text-center',
                      isAlerting ? 'bg-warning-bg text-warning' : 'bg-primary-soft text-primary',
                    )}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wide">
                      Código
                    </span>
                    <span className="text-2xl font-bold leading-tight tabular-nums">
                      #{item.pickupCode}
                    </span>
                  </div>
                ) : null}
              </div>

              {item.activeAlert ? (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-ink">
                      {item.activeAlert.displayMessage}
                    </p>
                    <p className="text-xs text-muted">
                      Enviado às {formatKidsTime(item.activeAlert.triggeredAt)}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
