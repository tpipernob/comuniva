import type { BridgePollAlertItemDto } from '@comuniva/shared';
import type { HolyricsPayloadMode } from './config.js';

export interface HolyricsClientOptions {
  baseUrl: string;
  apiToken: string;
  alertEndpoint: string;
  payloadMode: HolyricsPayloadMode;
  timeoutMs: number;
  dryRun: boolean;
  fetchFn?: typeof fetch;
  logger?: {
    info: (msg: string) => void;
    warn: (msg: string) => void;
  };
}

export interface HolyricsReachabilityResult {
  reachable: boolean;
  errorMessage: string | null;
}

export interface HolyricsDisplayResult {
  ok: boolean;
  errorMessage: string | null;
}

export function buildHolyricsPayload(
  alert: Pick<BridgePollAlertItemDto, 'displayMessage' | 'durationSeconds'>,
  mode: HolyricsPayloadMode,
): Record<string, unknown> {
  if (mode === 'communication') {
    return {
      text: alert.displayMessage,
      duration: alert.durationSeconds,
      show: true,
    };
  }

  return {
    text: alert.displayMessage,
    message: alert.displayMessage,
    duration: alert.durationSeconds,
    show: true,
  };
}

export function buildHolyricsHidePayload(_mode: HolyricsPayloadMode): Record<string, unknown> {
  return {
    show: false,
  };
}

export class HolyricsClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly logger: { info: (msg: string) => void; warn: (msg: string) => void };

  constructor(private readonly options: HolyricsClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchFn = options.fetchFn ?? fetch;
    this.logger = options.logger ?? {
      info: (msg) => console.log(`[holyrics-client] ${msg}`),
      warn: (msg) => console.warn(`[holyrics-client] ${msg}`),
    };
  }

  buildEndpointUrl(endpoint: string): string {
    const cleanEndpoint = endpoint.replace(/^\/+/, '');
    const url = new URL(`${this.baseUrl}/api/${cleanEndpoint}`);
    if (this.options.apiToken) {
      url.searchParams.set('token', this.options.apiToken);
    }
    return url.toString();
  }

  async checkReachable(): Promise<HolyricsReachabilityResult> {
    if (this.options.dryRun) {
      return { reachable: true, errorMessage: null };
    }

    try {
      const response = await this.fetchFn(this.baseUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      // Any HTTP response (even 401/404) confirms the local Holyrics HTTP server is listening.
      if (response.status >= 500) {
        return {
          reachable: false,
          errorMessage: `Holyrics respondeu com HTTP ${response.status}`.slice(0, 240),
        };
      }
      return { reachable: true, errorMessage: null };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha desconhecida ao conectar';
      return {
        reachable: false,
        errorMessage: `Holyrics inacessível: ${message}`.slice(0, 240),
      };
    }
  }

  async sendAlert(alert: BridgePollAlertItemDto): Promise<HolyricsDisplayResult> {
    if (this.options.dryRun) {
      this.logger.info(
        `[DRY_RUN] Exibiria (${alert.kind}, ${alert.durationSeconds}s): "${alert.displayMessage}"`,
      );
      return { ok: true, errorMessage: null };
    }

    const url = this.buildEndpointUrl(this.options.alertEndpoint);
    const payload = buildHolyricsPayload(alert, this.options.payloadMode);

    try {
      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });

      if (!response.ok) {
        const msg =
          `Holyrics retornou HTTP ${response.status} em ${this.options.alertEndpoint}`.slice(
            0,
            240,
          );
        this.logger.warn(msg);
        return { ok: false, errorMessage: msg };
      }

      return { ok: true, errorMessage: null };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Erro de rede';
      const msg = `Erro ao enviar alerta ao Holyrics: ${reason}`.slice(0, 240);
      this.logger.warn(msg);
      return { ok: false, errorMessage: msg };
    }
  }

  async hideAlert(): Promise<HolyricsDisplayResult> {
    if (this.options.dryRun) {
      this.logger.info('[DRY_RUN] Ocultaria alerta no telão.');
      return { ok: true, errorMessage: null };
    }

    const url = this.buildEndpointUrl(this.options.alertEndpoint);
    const payload = buildHolyricsHidePayload(this.options.payloadMode);

    try {
      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });

      if (!response.ok) {
        const msg =
          `Holyrics retornou HTTP ${response.status} ao ocultar alerta em ${this.options.alertEndpoint}`.slice(
            0,
            240,
          );
        this.logger.warn(msg);
        return { ok: false, errorMessage: msg };
      }

      return { ok: true, errorMessage: null };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Erro de rede';
      const msg = `Erro ao ocultar alerta no Holyrics: ${reason}`.slice(0, 240);
      this.logger.warn(msg);
      return { ok: false, errorMessage: msg };
    }
  }
}
