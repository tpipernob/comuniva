import { BridgeRunner } from './bridge-runner.js';
import { ComunivaClient } from './comuniva-client.js';
import { loadBridgeConfig } from './config.js';
import { HolyricsClient } from './holyrics-client.js';

async function main(): Promise<void> {
  const config = loadBridgeConfig();

  const comunivaClient = new ComunivaClient({
    apiUrl: config.comunivaApiUrl,
    bridgeToken: config.comunivaBridgeToken,
  });

  const holyricsClient = new HolyricsClient({
    baseUrl: config.holyricsBaseUrl,
    apiToken: config.holyricsApiToken,
    alertEndpoint: config.holyricsAlertEndpoint,
    payloadMode: config.holyricsPayloadMode,
    timeoutMs: config.holyricsTimeoutMs,
    dryRun: config.dryRun,
  });

  const runner = new BridgeRunner({
    comunivaClient,
    holyricsClient,
    agentVersion: config.agentVersion,
    pollIntervalMs: config.pollIntervalMs,
    maxBackoffMs: config.maxBackoffMs,
    dedupTtlMs: config.dedupTtlMs,
  });

  const handleShutdown = (signal: string) => {
    console.log(`[bridge] Sinal ${signal} recebido. Encerrando...`);
    runner.stop();
  };

  process.once('SIGINT', () => handleShutdown('SIGINT'));
  process.once('SIGTERM', () => handleShutdown('SIGTERM'));

  await runner.start();
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[bridge] Erro fatal ao iniciar ponte: ${message}`);
  process.exitCode = 1;
});
