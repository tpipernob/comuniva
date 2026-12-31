import {
  HolyricsBridgeConnectionState,
  type HolyricsBridgeDto,
  type HolyricsBridgeWithTokenDto,
} from '@comuniva/shared';
import { Check, Copy, KeyRound, Monitor, Plus, Power, Send, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  useCreateHolyricsBridgeMutation,
  useHolyricsBridgesQuery,
  useRotateHolyricsBridgeTokenMutation,
  useSendHolyricsBridgeTestAlertMutation,
  useUpdateHolyricsBridgeMutation,
} from './holyrics-bridge-hooks';
import { getKidsErrorMessage } from './kids-helpers';

const CONNECTION_LABELS: Record<HolyricsBridgeConnectionState, string> = {
  [HolyricsBridgeConnectionState.ONLINE]: 'Online',
  [HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE]: 'Holyrics inacessível',
  [HolyricsBridgeConnectionState.CONNECTING]: 'Conectando',
  [HolyricsBridgeConnectionState.OFFLINE]: 'Offline',
  [HolyricsBridgeConnectionState.REVOKED]: 'Revogada',
};

const CONNECTION_BADGE_VARIANT: Record<
  HolyricsBridgeConnectionState,
  'primary' | 'secondary' | 'outline' | 'warning'
> = {
  [HolyricsBridgeConnectionState.ONLINE]: 'primary',
  [HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE]: 'warning',
  [HolyricsBridgeConnectionState.CONNECTING]: 'secondary',
  [HolyricsBridgeConnectionState.OFFLINE]: 'outline',
  [HolyricsBridgeConnectionState.REVOKED]: 'outline',
};

function formatLastSeen(iso: string | null): string {
  if (!iso) return 'Nunca conectou';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const DEFAULT_BRIDGE_API_ORIGIN = 'https://comuniva-api-857334194532.southamerica-east1.run.app';

function resolveBridgeApiOrigin(): string {
  const raw = import.meta.env.VITE_API_URL;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api\/v1$/i, '');
  }
  return DEFAULT_BRIDGE_API_ORIGIN;
}

function buildEnvSnippet(plainToken: string): string {
  return [
    `COMUNIVA_API_URL=${resolveBridgeApiOrigin()}`,
    `COMUNIVA_BRIDGE_TOKEN=${plainToken}`,
    'HOLYRICS_BASE_URL=http://127.0.0.1:8091',
    'HOLYRICS_API_TOKEN=coloque_o_token_da_api_local_do_holyrics',
    'HOLYRICS_ALERT_ENDPOINT=SetAlert',
    'HOLYRICS_PAYLOAD_MODE=alert',
  ].join('\n');
}

export function HolyricsBridgeSection() {
  const bridgesQuery = useHolyricsBridgesQuery(true);
  const createMutation = useCreateHolyricsBridgeMutation();
  const updateMutation = useUpdateHolyricsBridgeMutation();
  const rotateMutation = useRotateHolyricsBridgeTokenMutation();
  const testAlertMutation = useSendHolyricsBridgeTestAlertMutation();

  const [newBridgeName, setNewBridgeName] = useState('');
  const [tokenModal, setTokenModal] = useState<HolyricsBridgeWithTokenDto | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  const bridges = bridgesQuery.data?.data ?? [];

  async function handleCreateBridge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newBridgeName.trim();
    if (trimmed.length < 2) {
      setFeedback({
        variant: 'danger',
        message: 'Informe um nome com pelo menos 2 caracteres para a ponte.',
      });
      return;
    }

    setFeedback(null);
    try {
      const created = await createMutation.mutateAsync({ name: trimmed });
      setNewBridgeName('');
      setCopiedToken(false);
      setCopiedEnv(false);
      setTokenModal(created);
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível criar a ponte Holyrics.'),
      });
    }
  }

  async function handleRotate(bridge: HolyricsBridgeDto) {
    setFeedback(null);
    try {
      const rotated = await rotateMutation.mutateAsync(bridge.id);
      setCopiedToken(false);
      setCopiedEnv(false);
      setTokenModal(rotated);
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível rotacionar o token.'),
      });
    }
  }

  async function handleToggleActive(bridge: HolyricsBridgeDto) {
    setFeedback(null);
    const nextActive = !bridge.isActive;
    try {
      await updateMutation.mutateAsync({
        id: bridge.id,
        input: { isActive: nextActive },
      });
      setFeedback({
        variant: 'success',
        message: nextActive
          ? `Ponte "${bridge.name}" reativada.`
          : `Ponte "${bridge.name}" desativada.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível atualizar a ponte.'),
      });
    }
  }

  async function handleSendTestAlert(bridge: HolyricsBridgeDto) {
    setFeedback(null);
    try {
      await testAlertMutation.mutateAsync({ id: bridge.id });
      setFeedback({
        variant: 'success',
        message: `Aviso de teste enviado para "${bridge.name}" (expira em 2 minutos).`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsErrorMessage(error, 'Não foi possível enviar o aviso de teste.'),
      });
    }
  }

  async function copyText(text: string, type: 'token' | 'env') {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'token') {
        setCopiedToken(true);
        window.setTimeout(() => setCopiedToken(false), 2000);
      } else {
        setCopiedEnv(true);
        window.setTimeout(() => setCopiedEnv(false), 2000);
      }
    } catch {
      // Ignore clipboard failures in restricted environments.
    }
  }

  function closeTokenModal() {
    setTokenModal(null);
    setCopiedToken(false);
    setCopiedEnv(false);
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Monitor className="h-4 w-4 text-primary" aria-hidden="true" />
          <CardTitle className="text-base">Integração Holyrics (ADMIN)</CardTitle>
        </div>
        <CardDescription>
          Conecte o computador Windows da projeção sem abrir portas no roteador e sem Plano
          Avançado.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

        <form
          onSubmit={(e) => {
            void handleCreateBridge(e);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <Input
            aria-label="Nome da ponte Holyrics"
            placeholder="Ex.: PC Projeção — Auditório Principal"
            value={newBridgeName}
            onChange={(e) => setNewBridgeName(e.target.value)}
            maxLength={80}
          />
          <Button type="submit" size="sm" disabled={createMutation.isPending}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nova ponte</span>
          </Button>
        </form>

        {bridgesQuery.isPending ? (
          <p className="text-sm text-muted">Carregando pontes cadastradas...</p>
        ) : bridges.length === 0 ? (
          <p className="text-sm text-muted">
            Nenhuma ponte cadastrada ainda. Crie uma para gerar o token de pareamento.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {bridges.map((bridge) => (
              <div
                key={bridge.id}
                className="flex flex-col gap-2.5 rounded-md border border-border bg-surface p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{bridge.name}</p>
                      <Badge variant={CONNECTION_BADGE_VARIANT[bridge.connectionState]}>
                        {CONNECTION_LABELS[bridge.connectionState]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted">
                      Prefixo: <code className="font-mono">{bridge.tokenPrefix}…</code> · Último
                      contato: {formatLastSeen(bridge.lastSeenAt)}
                      {bridge.agentVersion ? ` · v${bridge.agentVersion}` : ''}
                    </p>
                    {bridge.lastErrorMessage ? (
                      <p className="text-xs text-warning">{bridge.lastErrorMessage}</p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!bridge.isActive || testAlertMutation.isPending}
                    onClick={() => {
                      void handleSendTestAlert(bridge);
                    }}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Enviar aviso de teste</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={rotateMutation.isPending}
                    onClick={() => {
                      void handleRotate(bridge);
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Rotacionar token</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={bridge.isActive ? 'ghost' : 'secondary'}
                    disabled={updateMutation.isPending}
                    onClick={() => {
                      void handleToggleActive(bridge);
                    }}
                  >
                    <Power className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{bridge.isActive ? 'Desativar' : 'Reativar'}</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {tokenModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="holyrics-token-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 id="holyrics-token-modal-title" className="text-base font-semibold text-ink">
                  Token da ponte: {tokenModal.bridge.name}
                </h2>
                <p className="text-xs text-muted">
                  Salve este token agora no arquivo <code>.env</code> do computador da projeção.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={closeTokenModal}
                className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3">
              <Alert variant="warning">
                Este token será exibido <strong>uma única vez</strong>. Ele não poderá ser
                visualizado novamente — guardamos apenas o hash SHA-256.
              </Alert>

              <div className="space-y-1">
                <span className="text-xs font-medium text-ink">Token gerado</span>
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-muted px-3 py-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink">
                    {tokenModal.plainToken}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void copyText(tokenModal.plainToken, 'token');
                    }}
                  >
                    {copiedToken ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedToken ? 'Copiado' : 'Copiar token'}</span>
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">Trecho pronto para .env</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      void copyText(buildEnvSnippet(tokenModal.plainToken), 'env');
                    }}
                  >
                    {copiedEnv ? 'Copiado .env' : 'Copiar .env'}
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-md border border-border bg-surface-muted p-3 font-mono text-xs text-ink">
                  {buildEnvSnippet(tokenModal.plainToken)}
                </pre>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="button" size="sm" onClick={closeTokenModal}>
                  Entendi, já copiei
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
