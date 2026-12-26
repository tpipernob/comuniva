import { HolyricsTargetStatus } from '@comuniva/shared';
import type { ComunivaClient } from './comuniva-client.js';
import type { HolyricsClient } from './holyrics-client.js';

export interface BridgeRunnerOptions {
  comunivaClient: Pick<ComunivaClient, 'poll' | 'ackAlert'>;
  holyricsClient: Pick<HolyricsClient, 'checkReachable' | 'sendAlert' | 'hideAlert'>;
  agentVersion: string;
  pollIntervalMs: number;
  maxBackoffMs: number;
  dedupTtlMs: number;
  nowFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  logger?: {
    info: (msg: string) => void;
    warn: (msg: string) => void;
    error: (msg: string) => void;
  };
}

export class BridgeRunner {
  private readonly displayedCache = new Map<string, number>();
  private readonly nowFn: () => number;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly logger: {
    info: (msg: string) => void;
    warn: (msg: string) => void;
    error: (msg: string) => void;
  };
  private stopped = false;
  private consecutiveFailures = 0;
  private lastHolyricsStatus: HolyricsTargetStatus = HolyricsTargetStatus.UNKNOWN;
  private lastErrorMessage: string | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private hideGeneration = 0;

  constructor(private readonly options: BridgeRunnerOptions) {
    this.nowFn = options.nowFn ?? Date.now;
    this.sleepFn = options.sleepFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.logger = options.logger ?? {
      info: (msg) => console.log(`[bridge] ${msg}`),
      warn: (msg) => console.warn(`[bridge] ${msg}`),
      error: (msg) => console.error(`[bridge] ${msg}`),
    };
  }

  get currentBackoffMs(): number {
    if (this.consecutiveFailures === 0) {
      return this.options.pollIntervalMs;
    }
    const factor = 2 ** Math.min(this.consecutiveFailures, 6);
    return Math.min(this.options.pollIntervalMs * factor, this.options.maxBackoffMs);
  }

  stop(): void {
    this.stopped = true;
    this.clearHideTimer();
  }

  async runOnce(): Promise<number> {
    this.pruneCache();

    const health = await this.options.holyricsClient.checkReachable();
    this.lastHolyricsStatus = health.reachable
      ? HolyricsTargetStatus.CONNECTED
      : HolyricsTargetStatus.UNREACHABLE;
    this.lastErrorMessage = health.errorMessage;

    const pollResponse = await this.options.comunivaClient.poll({
      holyricsStatus: this.lastHolyricsStatus,
      agentVersion: this.options.agentVersion,
      lastErrorMessage: this.lastErrorMessage,
    });

    this.consecutiveFailures = 0;

    for (const alert of pollResponse.alerts) {
      if (this.stopped) break;

      const cacheKey = `${alert.kind}:${alert.id}`;
      const alreadyDisplayed = this.displayedCache.has(cacheKey);

      if (!alreadyDisplayed) {
        if (!health.reachable) {
          this.logger.warn(
            `Holyrics inacessível — mantendo aviso ${alert.id} (${alert.kind}) pendente sem ack.`,
          );
          continue;
        }

        const displayResult = await this.options.holyricsClient.sendAlert(alert);
        if (!displayResult.ok) {
          this.lastHolyricsStatus = HolyricsTargetStatus.UNREACHABLE;
          this.lastErrorMessage = displayResult.errorMessage;
          continue;
        }

        this.displayedCache.set(cacheKey, this.nowFn() + this.options.dedupTtlMs);
        this.scheduleAutoHide(alert.durationSeconds);
      }

      try {
        await this.options.comunivaClient.ackAlert(alert.id, alert.kind);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Erro desconhecido';
        this.logger.warn(
          `Falha temporária ao confirmar ack de ${alert.id}; cache evita duplicar no telão: ${msg}`,
        );
      }
    }

    return pollResponse.pollIntervalMs || this.options.pollIntervalMs;
  }

  async start(): Promise<void> {
    this.stopped = false;
    this.logger.info(
      `Ponte iniciada (versão ${this.options.agentVersion}, intervalo ${this.options.pollIntervalMs}ms).`,
    );

    while (!this.stopped) {
      let nextDelayMs = this.options.pollIntervalMs;
      try {
        nextDelayMs = await this.runOnce();
      } catch (error) {
        this.consecutiveFailures += 1;
        nextDelayMs = this.currentBackoffMs;
        const msg = error instanceof Error ? error.message : 'Erro desconhecido';
        this.logger.error(
          `Falha no ciclo de polling (tentativa ${this.consecutiveFailures}, backoff ${nextDelayMs}ms): ${msg}`,
        );
      }

      if (!this.stopped) {
        await this.sleepFn(nextDelayMs);
      }
    }

    this.logger.info('Ponte encerrada graciosamente.');
  }

  private clearHideTimer(): void {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    this.hideGeneration += 1;
  }

  private scheduleAutoHide(durationSeconds: number): void {
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      return;
    }

    this.clearHideTimer();
    const generation = this.hideGeneration;
    const delayMs = Math.round(durationSeconds * 1000);
    this.logger.info(`Alerta exibido no telão; ocultação automática em ${durationSeconds}s.`);

    this.hideTimer = setTimeout(() => {
      if (this.stopped || generation !== this.hideGeneration) {
        return;
      }
      this.hideTimer = null;
      void Promise.resolve(this.options.holyricsClient.hideAlert())
        .then((result) => {
          if (result.ok) {
            this.logger.info('Alerta ocultado automaticamente no telão.');
          } else {
            this.logger.warn(
              `Não foi possível ocultar alerta automaticamente: ${result.errorMessage ?? 'erro desconhecido'}`,
            );
          }
        })
        .catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : 'Erro desconhecido';
          this.logger.warn(`Erro ao ocultar alerta automaticamente: ${reason}`);
        });
    }, delayMs);
    this.hideTimer.unref?.();
  }

  private pruneCache(): void {
    const now = this.nowFn();
    for (const [key, expiresAt] of this.displayedCache.entries()) {
      if (expiresAt <= now) {
        this.displayedCache.delete(key);
      }
    }
  }
}
