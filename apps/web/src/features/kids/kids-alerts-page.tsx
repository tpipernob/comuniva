import {
  ChurchRole,
  KidsAlertDisplayMode,
  KidsAlertStatus,
  type KidsAlertDto,
} from '@comuniva/shared';
import { ArrowLeft, Bell, Check, Copy, Eye } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-context';
import { HolyricsBridgeSection } from './holyrics-bridge-section';
import { HolyricsStatusBanner } from './holyrics-status-banner';
import {
  KIDS_ALERT_DISPLAY_MODE_LABELS,
  KIDS_ALERT_REASON_LABELS,
  KIDS_ALERT_STATUS_LABELS,
  formatKidsTime,
  getKidsErrorMessage,
} from './kids-helpers';
import {
  useCancelAlertMutation,
  useKidsAccessQuery,
  useKidsAlertsQuery,
  useKidsSettingsQuery,
  useMarkAlertDisplayedMutation,
  useResolveAlertMutation,
  useUpdateKidsSettingsMutation,
} from './kids-hooks';
import { KidsSubNav } from './kids-subnav';

const STATUS_BADGE_VARIANT: Record<
  KidsAlertStatus,
  'warning' | 'primary' | 'secondary' | 'outline'
> = {
  [KidsAlertStatus.PENDING]: 'warning',
  [KidsAlertStatus.DISPLAYED]: 'primary',
  [KidsAlertStatus.RESOLVED]: 'secondary',
  [KidsAlertStatus.CANCELLED]: 'outline',
};

type AlertsTab = 'live' | 'settings';

export function KidsAlertsPage() {
  const { role } = useAuth();
  const [searchParams] = useSearchParams();
  const accessQuery = useKidsAccessQuery(true);
  const access = accessQuery.data;
  const canView = Boolean(access?.canViewAlerts || access?.canOperateKids);
  const canEditSettings = role === ChurchRole.ADMIN || Boolean(access?.canEditAlertSettings);

  const [tab, setTab] = useState<AlertsTab>(() =>
    searchParams.get('tab') === 'settings' ? 'settings' : 'live',
  );
  const effectiveTab: AlertsTab = tab === 'settings' && !canEditSettings ? 'live' : tab;

  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  // Screen privacy settings form
  const [draftMode, setDraftMode] = useState<KidsAlertDisplayMode | null>(null);
  const [draftPrefix, setDraftPrefix] = useState<string | null>(null);
  const [draftDuration, setDraftDuration] = useState<string | null>(null);

  const alertsQuery = useKidsAlertsQuery(
    { status: statusFilter },
    { enabled: canView && effectiveTab === 'live', refetchInterval: 5000 },
  );
  const settingsQuery = useKidsSettingsQuery(canEditSettings && effectiveTab === 'settings');
  const updateSettingsMutation = useUpdateKidsSettingsMutation();

  const displayMutation = useMarkAlertDisplayedMutation();
  const resolveMutation = useResolveAlertMutation();
  const cancelMutation = useCancelAlertMutation();

  const alerts = alertsQuery.data?.data ?? [];
  const currentSettings = settingsQuery.data;
  const effectiveMode =
    draftMode ?? currentSettings?.alertDisplayMode ?? KidsAlertDisplayMode.CODE_ONLY;
  const effectivePrefix = draftPrefix ?? currentSettings?.alertPrefix ?? 'Ministério Infantil';
  const effectiveDuration =
    draftDuration ?? String(currentSettings?.alertDefaultDurationSeconds ?? 20);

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

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    try {
      await updateSettingsMutation.mutateAsync({
        alertDisplayMode: effectiveMode,
        alertPrefix: effectivePrefix,
        alertDefaultDurationSeconds: Number(effectiveDuration),
      });
      setDraftMode(null);
      setDraftPrefix(null);
      setDraftDuration(null);
      setFeedback({ variant: 'success', message: 'Configuração de privacidade salva.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível salvar a configuração.'),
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

        {canView && access?.canOperateKids ? (
          <Link
            to="/kids"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar ao Infantil</span>
          </Link>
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
          {canEditSettings ? (
            <div className="max-w-sm">
              <SegmentedTabs
                ariaLabel="Seções da Central de Avisos"
                items={[
                  { id: 'live', label: 'Avisos ao vivo' },
                  { id: 'settings', label: 'Telão e Holyrics' },
                ]}
                activeId={effectiveTab}
                onChange={setTab}
              />
            </div>
          ) : null}

          {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

          {effectiveTab === 'settings' && canEditSettings ? (
            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Privacidade do Telão (ADMIN)</CardTitle>
                  <CardDescription>
                    Define como o aviso aparece no telão do Holyrics e na Central de Avisos.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form
                    onSubmit={(e) => {
                      void handleSaveSettings(e);
                    }}
                    className="flex flex-col gap-3"
                  >
                    <div className="flex flex-col gap-1">
                      <label htmlFor="kids-display-mode" className="text-sm font-medium text-ink">
                        Modo de exibição
                      </label>
                      <select
                        id="kids-display-mode"
                        value={effectiveMode}
                        onChange={(e) => setDraftMode(e.target.value as KidsAlertDisplayMode)}
                        className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                      >
                        {Object.entries(KIDS_ALERT_DISPLAY_MODE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-1">
                        <label htmlFor="kids-alert-prefix" className="text-sm font-medium text-ink">
                          Prefixo do aviso
                        </label>
                        <Input
                          id="kids-alert-prefix"
                          value={effectivePrefix}
                          onChange={(e) => setDraftPrefix(e.target.value)}
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="kids-alert-duration"
                          className="text-sm font-medium text-ink"
                        >
                          Duração padrão (seg)
                        </label>
                        <Input
                          id="kids-alert-duration"
                          type="number"
                          min={5}
                          max={120}
                          value={effectiveDuration}
                          onChange={(e) => setDraftDuration(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" size="sm" disabled={updateSettingsMutation.isPending}>
                        Salvar privacidade
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <HolyricsBridgeSection />
            </div>
          ) : (
            <>
              <HolyricsStatusBanner enabled={canView} />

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
                  const isActive = isPending || isDisplayed;
                  const isCopied = copiedId === alert.id;

                  return (
                    <Card
                      key={alert.id}
                      className={
                        isPending
                          ? 'border-warning-border bg-warning-bg'
                          : isDisplayed
                            ? 'border-primary/40 bg-primary-soft'
                            : ''
                      }
                    >
                      <CardContent className="flex flex-col gap-3 pt-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant={STATUS_BADGE_VARIANT[alert.status]}>
                                {KIDS_ALERT_STATUS_LABELS[alert.status]}
                              </Badge>
                              <Badge variant="outline">{alert.roomName}</Badge>
                              <span className="text-xs text-muted">
                                {formatKidsTime(alert.triggeredAt)}
                              </span>
                            </div>
                            <p className="text-lg font-semibold leading-snug text-ink">
                              {alert.displayMessage}
                            </p>
                          </div>

                          {alert.pickupCode ? (
                            <div className="rounded-md border border-border bg-surface px-3 py-1 text-center">
                              <span className="block text-xs text-muted">Código</span>
                              <span className="text-xl font-bold text-primary">
                                #{alert.pickupCode}
                              </span>
                            </div>
                          ) : null}
                        </div>

                        {alert.reason ? (
                          <p className="text-xs text-muted">
                            <strong>Uso interno:</strong> {KIDS_ALERT_REASON_LABELS[alert.reason]}
                            {alert.internalNote ? ` — ${alert.internalNote}` : ''}
                          </p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void handleCopy(alert);
                            }}
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copiar texto</span>
                              </>
                            )}
                          </Button>

                          {isPending ? (
                            <Button
                              size="sm"
                              disabled={displayMutation.isPending}
                              onClick={() => {
                                void runAction(
                                  () => displayMutation.mutateAsync(alert.id),
                                  'Aviso marcado como exibido.',
                                );
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Marcar exibido</span>
                            </Button>
                          ) : null}

                          {isActive ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={resolveMutation.isPending}
                              onClick={() => {
                                void runAction(
                                  () => resolveMutation.mutateAsync(alert.id),
                                  'Aviso marcado como atendido.',
                                );
                              }}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Atendido</span>
                            </Button>
                          ) : null}

                          {isActive && access?.canOperateKids ? (
                            <Button
                              size="sm"
                              variant="ghost"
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
          )}
        </>
      ) : null}
    </AppShell>
  );
}
