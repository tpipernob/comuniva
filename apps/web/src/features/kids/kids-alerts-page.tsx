import { KidsAlertStatus, type KidsAlertDto } from '@comuniva/shared';
import { ArrowLeft, Bell, Check, Copy, Eye, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { KidsSubNav } from './kids-subnav';
import { HolyricsStatusBanner } from './holyrics-status-banner';
import {
  KIDS_ALERT_REASON_LABELS,
  KIDS_ALERT_STATUS_LABELS,
  formatKidsTime,
  getKidsErrorMessage,
  playAlertChime,
} from './kids-helpers';
import {
  useCancelAlertMutation,
  useKidsAccessQuery,
  useKidsAlertsQuery,
  useMarkAlertDisplayedMutation,
  useResolveAlertMutation,
} from './kids-hooks';

const STATUS_BADGE_VARIANT: Record<
  KidsAlertStatus,
  'warning' | 'primary' | 'secondary' | 'outline'
> = {
  [KidsAlertStatus.PENDING]: 'warning',
  [KidsAlertStatus.DISPLAYED]: 'primary',
  [KidsAlertStatus.RESOLVED]: 'secondary',
  [KidsAlertStatus.CANCELLED]: 'outline',
};

export function KidsAlertsPage() {
  const accessQuery = useKidsAccessQuery(true);
  const access = accessQuery.data;
  const canView = Boolean(access?.canViewAlerts || access?.canOperateKids);

  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  const alertsQuery = useKidsAlertsQuery(
    { status: statusFilter },
    { enabled: canView, refetchInterval: 5000 },
  );

  const displayMutation = useMarkAlertDisplayedMutation();
  const resolveMutation = useResolveAlertMutation();
  const cancelMutation = useCancelAlertMutation();

  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const alerts = alertsQuery.data?.data ?? [];

  useEffect(() => {
    const pendingIds = alerts.filter((a) => a.status === KidsAlertStatus.PENDING).map((a) => a.id);

    const hasNewPending = pendingIds.some((id) => !seenPendingIdsRef.current.has(id));
    if (soundEnabled && hasNewPending && seenPendingIdsRef.current.size > 0) {
      playAlertChime();
    }
    seenPendingIdsRef.current = new Set(pendingIds);
  }, [alerts, soundEnabled]);

  async function handleCopy(alert: KidsAlertDto) {
    try {
      await navigator.clipboard.writeText(alert.displayMessage);
      setCopiedId(alert.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === alert.id ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failure.
    }
  }

  async function runAction(action: () => Promise<unknown>, successMessage: string) {
    setFeedback(null);
    try {
      await action();
      setFeedback({ variant: 'success', message: successMessage });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível atualizar o aviso.'),
      });
    }
  }

  return (
    <AppShell>
      <KidsSubNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" aria-hidden="true" />
            <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
              Central de Avisos
            </h1>
          </div>
          <p className="text-sm text-muted">
            Painel da mídia / projeção — atualização automática a cada 5s.
          </p>
        </div>

        {canView ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={soundEnabled ? 'primary' : 'outline'}
              size="sm"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playAlertChime();
              }}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span>{soundEnabled ? 'Som ativo' : 'Ativar alerta sonoro'}</span>
            </Button>
            {access?.canOperateKids ? (
              <Link
                to="/kids"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-muted"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Voltar ao Infantil</span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {accessQuery.isPending ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Verificando permissões...
          </CardContent>
        </Card>
      ) : null}

      {accessQuery.isSuccess && !canView ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Acesso restrito</CardTitle>
            <CardDescription>
              A Central de Avisos é exclusiva para a equipe do Ministério Infantil e operadores de
              mídia.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              to="/profile"
              className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Ir para Meu Perfil
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {canView ? (
        <>
          <HolyricsStatusBanner enabled={canView} />
          {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={statusFilter === 'ACTIVE' ? 'primary' : 'outline'}
              onClick={() => setStatusFilter('ACTIVE')}
            >
              Ativos
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'ALL' ? 'primary' : 'outline'}
              onClick={() => setStatusFilter('ALL')}
            >
              Todos
            </Button>
          </div>

          {alertsQuery.isPending ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted">
                Carregando avisos...
              </CardContent>
            </Card>
          ) : null}

          {alertsQuery.isError ? (
            <Alert variant="danger" title="Erro ao carregar avisos">
              {getKidsErrorMessage(alertsQuery.error, 'Não foi possível carregar os avisos.')}
            </Alert>
          ) : null}

          {alertsQuery.isSuccess && alerts.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted">
                Nenhum aviso {statusFilter === 'ACTIVE' ? 'ativo' : 'registrado'} no momento.
              </CardContent>
            </Card>
          ) : null}

          <div className="flex flex-col gap-3">
            {alerts.map((alert) => {
              const isPending = alert.status === KidsAlertStatus.PENDING;
              const isDisplayed = alert.status === KidsAlertStatus.DISPLAYED;
              const canOperate = Boolean(access?.canOperateKids);

              return (
                <Card
                  key={alert.id}
                  className={isPending ? 'border-2 border-warning-border bg-warning-bg/30' : ''}
                >
                  <CardContent className="flex flex-col gap-3 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={STATUS_BADGE_VARIANT[alert.status]}>
                          {KIDS_ALERT_STATUS_LABELS[alert.status]}
                        </Badge>
                        <Badge variant="secondary">#{alert.pickupCode}</Badge>
                        <Badge variant="outline">{alert.roomName}</Badge>
                        <span className="text-xs text-muted">
                          {formatKidsTime(alert.triggeredAt)}
                        </span>
                      </div>
                      <span className="text-xs text-muted">{alert.durationSeconds}s no telão</span>
                    </div>

                    <p className="text-base font-semibold text-ink">{alert.displayMessage}</p>

                    {canOperate && (alert.reason || alert.internalNote) ? (
                      <p className="rounded bg-surface-muted/60 px-2.5 py-1.5 text-xs text-muted">
                        <strong>Uso interno:</strong>{' '}
                        {alert.reason ? KIDS_ALERT_REASON_LABELS[alert.reason] : ''}
                        {alert.internalNote ? ` — ${alert.internalNote}` : ''}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void handleCopy(alert);
                        }}
                      >
                        {copiedId === alert.id ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        <span>{copiedId === alert.id ? 'Copiado!' : 'Copiar texto'}</span>
                      </Button>

                      {isPending ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={displayMutation.isPending}
                          onClick={() => {
                            void runAction(
                              () => displayMutation.mutateAsync(alert.id),
                              'Aviso marcado como exibido.',
                            );
                          }}
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          <span>Marcar exibido</span>
                        </Button>
                      ) : null}

                      {isPending || isDisplayed ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={resolveMutation.isPending}
                          onClick={() => {
                            void runAction(
                              () => resolveMutation.mutateAsync(alert.id),
                              'Aviso marcado como atendido.',
                            );
                          }}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>Atendido</span>
                        </Button>
                      ) : null}

                      {canOperate && (isPending || isDisplayed) ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={cancelMutation.isPending}
                          onClick={() => {
                            void runAction(
                              () => cancelMutation.mutateAsync(alert.id),
                              'Aviso cancelado.',
                            );
                          }}
                        >
                          Cancelar
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      ) : null}
    </AppShell>
  );
}
