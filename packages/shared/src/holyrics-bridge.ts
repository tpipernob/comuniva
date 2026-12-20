import { z } from 'zod';

export const BRIDGE_ONLINE_WINDOW_SECONDS = 30;
export const BRIDGE_DEFAULT_POLL_INTERVAL_MS = 4000;
export const BRIDGE_TEST_ALERT_TTL_SECONDS = 120;
export const BRIDGE_TOKEN_PREFIX = 'cmv_brg_';
export const BRIDGE_TOKEN_DISPLAY_PREFIX_LENGTH = 14;

export const HolyricsTargetStatus = {
  UNKNOWN: 'UNKNOWN',
  CONNECTED: 'CONNECTED',
  UNREACHABLE: 'UNREACHABLE',
} as const;

export type HolyricsTargetStatus = (typeof HolyricsTargetStatus)[keyof typeof HolyricsTargetStatus];

export const HolyricsTargetStatusSchema = z.enum([
  HolyricsTargetStatus.UNKNOWN,
  HolyricsTargetStatus.CONNECTED,
  HolyricsTargetStatus.UNREACHABLE,
]);

export const HolyricsTestAlertStatus = {
  PENDING: 'PENDING',
  DISPLAYED: 'DISPLAYED',
  EXPIRED: 'EXPIRED',
} as const;

export type HolyricsTestAlertStatus =
  (typeof HolyricsTestAlertStatus)[keyof typeof HolyricsTestAlertStatus];

export const HolyricsTestAlertStatusSchema = z.enum([
  HolyricsTestAlertStatus.PENDING,
  HolyricsTestAlertStatus.DISPLAYED,
  HolyricsTestAlertStatus.EXPIRED,
]);

export const HolyricsBridgeConnectionState = {
  ONLINE: 'ONLINE',
  HOLYRICS_UNREACHABLE: 'HOLYRICS_UNREACHABLE',
  OFFLINE: 'OFFLINE',
  CONNECTING: 'CONNECTING',
  REVOKED: 'REVOKED',
} as const;

export type HolyricsBridgeConnectionState =
  (typeof HolyricsBridgeConnectionState)[keyof typeof HolyricsBridgeConnectionState];

export const HolyricsBridgeConnectionStateSchema = z.enum([
  HolyricsBridgeConnectionState.ONLINE,
  HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE,
  HolyricsBridgeConnectionState.OFFLINE,
  HolyricsBridgeConnectionState.CONNECTING,
  HolyricsBridgeConnectionState.REVOKED,
]);

export const HolyricsBridgeAlertKind = {
  KIDS_ALERT: 'KIDS_ALERT',
  TEST_ALERT: 'TEST_ALERT',
} as const;

export type HolyricsBridgeAlertKind =
  (typeof HolyricsBridgeAlertKind)[keyof typeof HolyricsBridgeAlertKind];

export const HolyricsBridgeAlertKindSchema = z.enum([
  HolyricsBridgeAlertKind.KIDS_ALERT,
  HolyricsBridgeAlertKind.TEST_ALERT,
]);

export interface BridgeConnectionInput {
  isActive: boolean;
  lastSeenAt: string | Date | null;
  lastHolyricsStatus: HolyricsTargetStatus;
}

export function computeBridgeConnectionState(
  bridge: BridgeConnectionInput,
  now: Date = new Date(),
  onlineWindowSeconds: number = BRIDGE_ONLINE_WINDOW_SECONDS,
): HolyricsBridgeConnectionState {
  if (!bridge.isActive) {
    return HolyricsBridgeConnectionState.REVOKED;
  }

  if (!bridge.lastSeenAt) {
    return HolyricsBridgeConnectionState.CONNECTING;
  }

  const lastSeenDate =
    bridge.lastSeenAt instanceof Date ? bridge.lastSeenAt : new Date(bridge.lastSeenAt);
  if (Number.isNaN(lastSeenDate.getTime())) {
    return HolyricsBridgeConnectionState.OFFLINE;
  }

  const ageMs = now.getTime() - lastSeenDate.getTime();
  if (ageMs > onlineWindowSeconds * 1000) {
    return HolyricsBridgeConnectionState.OFFLINE;
  }

  if (bridge.lastHolyricsStatus === HolyricsTargetStatus.UNREACHABLE) {
    return HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE;
  }

  if (bridge.lastHolyricsStatus === HolyricsTargetStatus.CONNECTED) {
    return HolyricsBridgeConnectionState.ONLINE;
  }

  return HolyricsBridgeConnectionState.CONNECTING;
}

// --- Input schemas ---

export const CreateHolyricsBridgeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Informe um nome com pelo menos 2 caracteres.')
    .max(80, 'O nome deve ter no máximo 80 caracteres.'),
});

export type CreateHolyricsBridgeInput = z.infer<typeof CreateHolyricsBridgeSchema>;

export const UpdateHolyricsBridgeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Informe um nome com pelo menos 2 caracteres.')
      .max(80, 'O nome deve ter no máximo 80 caracteres.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => value.name !== undefined || value.isActive !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateHolyricsBridgeInput = z.infer<typeof UpdateHolyricsBridgeSchema>;

export const CreateBridgeTestAlertSchema = z.object({
  message: z
    .string()
    .trim()
    .min(3, 'A mensagem de teste deve ter pelo menos 3 caracteres.')
    .max(240, 'A mensagem de teste deve ter no máximo 240 caracteres.')
    .optional(),
  durationSeconds: z.number().int().min(5).max(120).optional(),
});

export type CreateBridgeTestAlertInput = z.infer<typeof CreateBridgeTestAlertSchema>;

export const BridgePollInputSchema = z.object({
  holyricsStatus: HolyricsTargetStatusSchema.default(HolyricsTargetStatus.UNKNOWN),
  agentVersion: z.string().trim().max(32).nullable().optional(),
  lastErrorMessage: z.string().trim().max(240).nullable().optional(),
});

export type BridgePollInput = z.infer<typeof BridgePollInputSchema>;

export const BridgeAckInputSchema = z.object({
  kind: HolyricsBridgeAlertKindSchema.default(HolyricsBridgeAlertKind.KIDS_ALERT),
});

export type BridgeAckInput = z.infer<typeof BridgeAckInputSchema>;

// --- DTO schemas ---

export const HolyricsBridgeDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  name: z.string(),
  tokenPrefix: z.string(),
  isActive: z.boolean(),
  connectionState: HolyricsBridgeConnectionStateSchema,
  lastSeenAt: z.string().nullable(),
  lastHolyricsStatus: HolyricsTargetStatusSchema,
  lastErrorMessage: z.string().nullable(),
  agentVersion: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type HolyricsBridgeDto = z.infer<typeof HolyricsBridgeDtoSchema>;

export const HolyricsBridgeWithTokenDtoSchema = z.object({
  bridge: HolyricsBridgeDtoSchema,
  plainToken: z.string(),
});

export type HolyricsBridgeWithTokenDto = z.infer<typeof HolyricsBridgeWithTokenDtoSchema>;

export const HolyricsBridgesListResponseSchema = z.object({
  data: z.array(HolyricsBridgeDtoSchema),
});

export type HolyricsBridgesListResponseDto = z.infer<typeof HolyricsBridgesListResponseSchema>;

export const HolyricsBridgeStatusItemDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  connectionState: HolyricsBridgeConnectionStateSchema,
  lastSeenAt: z.string().nullable(),
  lastHolyricsStatus: HolyricsTargetStatusSchema,
  lastErrorMessage: z.string().nullable(),
  agentVersion: z.string().nullable(),
});

export type HolyricsBridgeStatusItemDto = z.infer<typeof HolyricsBridgeStatusItemDtoSchema>;

export const HolyricsBridgeStatusResponseSchema = z.object({
  overallState: HolyricsBridgeConnectionStateSchema,
  activeCount: z.number().int().min(0),
  onlineCount: z.number().int().min(0),
  bridges: z.array(HolyricsBridgeStatusItemDtoSchema),
  serverTime: z.string(),
});

export type HolyricsBridgeStatusResponseDto = z.infer<typeof HolyricsBridgeStatusResponseSchema>;

export const HolyricsBridgeTestAlertDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  bridgeId: z.string().uuid(),
  displayMessage: z.string(),
  durationSeconds: z.number().int().min(5).max(120),
  status: HolyricsTestAlertStatusSchema,
  displayedAt: z.string().nullable(),
  expiresAt: z.string(),
  createdAt: z.string(),
});

export type HolyricsBridgeTestAlertDto = z.infer<typeof HolyricsBridgeTestAlertDtoSchema>;

export const BridgePollAlertItemDtoSchema = z.object({
  id: z.string().uuid(),
  kind: HolyricsBridgeAlertKindSchema,
  displayMessage: z.string(),
  durationSeconds: z.number().int().min(5).max(120),
  pickupCode: z.string().nullable(),
  roomName: z.string().nullable(),
  createdAt: z.string(),
});

export type BridgePollAlertItemDto = z.infer<typeof BridgePollAlertItemDtoSchema>;

export const BridgePollResponseDtoSchema = z.object({
  serverTime: z.string(),
  pollIntervalMs: z.number().int().positive(),
  alerts: z.array(BridgePollAlertItemDtoSchema),
});

export type BridgePollResponseDto = z.infer<typeof BridgePollResponseDtoSchema>;

export const BridgeAckResponseDtoSchema = z.object({
  acknowledged: z.boolean(),
  alertId: z.string().uuid(),
  kind: HolyricsBridgeAlertKindSchema,
});

export type BridgeAckResponseDto = z.infer<typeof BridgeAckResponseDtoSchema>;
