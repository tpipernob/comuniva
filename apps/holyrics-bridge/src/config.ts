import { BRIDGE_DEFAULT_POLL_INTERVAL_MS, BRIDGE_TOKEN_PREFIX } from '@comuniva/shared';
import { z } from 'zod';

export const HolyricsPayloadModeSchema = z.enum(['alert', 'communication']);
export type HolyricsPayloadMode = z.infer<typeof HolyricsPayloadModeSchema>;

const booleanFromEnv = z
  .string()
  .optional()
  .transform((val) => {
    if (!val) return false;
    return val.trim().toLowerCase() === 'true' || val.trim() === '1';
  });

const positiveIntFromEnv = (defaultValue: number, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((val) => {
      if (!val || val.trim() === '') return defaultValue;
      return Number(val);
    })
    .pipe(z.number().int().min(min).max(max));

export const BridgeConfigSchema = z
  .object({
    COMUNIVA_API_URL: z
      .string()
      .trim()
      .url('COMUNIVA_API_URL deve ser uma URL válida.')
      .transform((url) => url.replace(/\/+$/, '').replace(/\/api\/v1$/i, '')),
    COMUNIVA_BRIDGE_TOKEN: z
      .string()
      .trim()
      .refine((token) => token.startsWith(BRIDGE_TOKEN_PREFIX) && token.length >= 16, {
        message: `COMUNIVA_BRIDGE_TOKEN deve iniciar com ${BRIDGE_TOKEN_PREFIX}.`,
      }),
    HOLYRICS_BASE_URL: z
      .string()
      .trim()
      .default('http://127.0.0.1:8091')
      .refine((url) => {
        try {
          new URL(url);
          return true;
        } catch {
          return false;
        }
      }, 'HOLYRICS_BASE_URL deve ser uma URL válida.')
      .transform((url) => url.replace(/\/+$/, '')),
    HOLYRICS_API_TOKEN: z.string().trim().default(''),
    HOLYRICS_ALERT_ENDPOINT: z
      .string()
      .trim()
      .default('SetAlert')
      .transform((ep) => ep.replace(/^\/+/, '')),
    HOLYRICS_PAYLOAD_MODE: HolyricsPayloadModeSchema.default('alert'),
    HOLYRICS_TIMEOUT_MS: positiveIntFromEnv(3000, 500, 15000),
    POLL_INTERVAL_MS: positiveIntFromEnv(BRIDGE_DEFAULT_POLL_INTERVAL_MS, 1000, 60000),
    MAX_BACKOFF_MS: positiveIntFromEnv(30000, 2000, 120000),
    DEDUP_TTL_MS: positiveIntFromEnv(300000, 10000, 3600000),
    DRY_RUN: booleanFromEnv,
  })
  .superRefine((cfg, ctx) => {
    if (!cfg.DRY_RUN && !cfg.HOLYRICS_API_TOKEN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['HOLYRICS_API_TOKEN'],
        message: 'HOLYRICS_API_TOKEN é obrigatório quando DRY_RUN=false.',
      });
    }
  });

export interface BridgeConfig {
  comunivaApiUrl: string;
  comunivaBridgeToken: string;
  holyricsBaseUrl: string;
  holyricsApiToken: string;
  holyricsAlertEndpoint: string;
  holyricsPayloadMode: HolyricsPayloadMode;
  holyricsTimeoutMs: number;
  pollIntervalMs: number;
  maxBackoffMs: number;
  dedupTtlMs: number;
  dryRun: boolean;
  agentVersion: string;
}

export function loadBridgeConfig(
  env: Record<string, string | undefined> = process.env,
  agentVersion = '0.1.1',
): BridgeConfig {
  const normalizedEnv: Record<string, string | undefined> = {
    ...env,
    COMUNIVA_API_URL: env.COMUNAR_API_URL ?? env.COMUNIVA_API_URL,
    COMUNIVA_BRIDGE_TOKEN: env.COMUNAR_BRIDGE_TOKEN ?? env.COMUNIVA_BRIDGE_TOKEN,
  };
  const parsed = BridgeConfigSchema.parse(normalizedEnv);
  return {
    comunivaApiUrl: parsed.COMUNIVA_API_URL,
    comunivaBridgeToken: parsed.COMUNIVA_BRIDGE_TOKEN,
    holyricsBaseUrl: parsed.HOLYRICS_BASE_URL,
    holyricsApiToken: parsed.HOLYRICS_API_TOKEN,
    holyricsAlertEndpoint: parsed.HOLYRICS_ALERT_ENDPOINT,
    holyricsPayloadMode: parsed.HOLYRICS_PAYLOAD_MODE,
    holyricsTimeoutMs: parsed.HOLYRICS_TIMEOUT_MS,
    pollIntervalMs: parsed.POLL_INTERVAL_MS,
    maxBackoffMs: parsed.MAX_BACKOFF_MS,
    dedupTtlMs: parsed.DEDUP_TTL_MS,
    dryRun: parsed.DRY_RUN,
    agentVersion,
  };
}
