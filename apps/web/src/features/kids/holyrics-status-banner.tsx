import { HolyricsBridgeConnectionState } from '@comuniva/shared';
import { Monitor, Wifi, WifiOff } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useHolyricsBridgeStatusQuery } from './holyrics-bridge-hooks';

export function HolyricsStatusBanner({ enabled }: { enabled: boolean }) {
  const statusQuery = useHolyricsBridgeStatusQuery({
    enabled,
    refetchInterval: enabled ? 5000 : false,
  });

  if (!enabled || statusQuery.isPending) {
    return null;
  }

  if (statusQuery.isError || !statusQuery.data) {
    return (
      <Alert variant="neutral" title="Telão Holyrics: status indisponível">
        Não foi possível consultar a ponte local agora. Use esta tela manualmente se necessário.
      </Alert>
    );
  }

  const status = statusQuery.data;
  const firstError = status.bridges.find((b) => b.lastErrorMessage)?.lastErrorMessage ?? null;

  if (status.overallState === HolyricsBridgeConnectionState.ONLINE) {
    return (
      <Alert variant="success">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Telão Holyrics: Conectado</span>
          </div>
          <span className="text-xs opacity-90">
            {status.onlineCount}/{status.activeCount} ponte(s) online
          </span>
        </div>
      </Alert>
    );
  }

  if (status.overallState === HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE) {
    return (
      <Alert variant="warning">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 font-medium">
            <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Telão Holyrics: Inacessível — verifique a API Local do Holyrics ou use esta tela
              manualmente
            </span>
          </div>
          {firstError ? <p className="text-xs opacity-90">{firstError}</p> : null}
        </div>
      </Alert>
    );
  }

  if (status.overallState === HolyricsBridgeConnectionState.CONNECTING) {
    return (
      <Alert variant="neutral">
        <div className="flex items-center gap-2 font-medium">
          <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Telão Holyrics: Aguardando conexão da ponte</span>
        </div>
      </Alert>
    );
  }

  return (
    <Alert variant="warning">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Telão Holyrics: Offline — use esta tela manualmente</span>
        </div>
        {status.activeCount === 0 ? (
          <span className="text-xs opacity-90">Nenhuma ponte ativa configurada</span>
        ) : null}
      </div>
    </Alert>
  );
}
