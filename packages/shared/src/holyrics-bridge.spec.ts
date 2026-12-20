import { describe, expect, it } from 'vitest';
import {
  BRIDGE_ONLINE_WINDOW_SECONDS,
  BridgeAckInputSchema,
  BridgePollInputSchema,
  CreateBridgeTestAlertSchema,
  CreateHolyricsBridgeSchema,
  HolyricsBridgeAlertKind,
  HolyricsBridgeConnectionState,
  HolyricsBridgeDtoSchema,
  HolyricsTargetStatus,
  UpdateHolyricsBridgeSchema,
  computeBridgeConnectionState,
} from './holyrics-bridge';

describe('computeBridgeConnectionState', () => {
  const now = new Date('2026-12-20T12:00:30.000Z');

  it('returns REVOKED when bridge is inactive', () => {
    expect(
      computeBridgeConnectionState(
        {
          isActive: false,
          lastSeenAt: now.toISOString(),
          lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.REVOKED);
  });

  it('returns CONNECTING when active bridge has never been seen', () => {
    expect(
      computeBridgeConnectionState(
        {
          isActive: true,
          lastSeenAt: null,
          lastHolyricsStatus: HolyricsTargetStatus.UNKNOWN,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.CONNECTING);
  });

  it('returns OFFLINE when lastSeenAt exceeds online window', () => {
    const stale = new Date(now.getTime() - (BRIDGE_ONLINE_WINDOW_SECONDS + 1) * 1000);
    expect(
      computeBridgeConnectionState(
        {
          isActive: true,
          lastSeenAt: stale.toISOString(),
          lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.OFFLINE);
  });

  it('returns OFFLINE when lastSeenAt is an invalid date string', () => {
    expect(
      computeBridgeConnectionState(
        {
          isActive: true,
          lastSeenAt: 'invalid-date',
          lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.OFFLINE);
  });

  it('returns HOLYRICS_UNREACHABLE when recently seen and target is unreachable', () => {
    const recent = new Date(now.getTime() - 5000);
    expect(
      computeBridgeConnectionState(
        {
          isActive: true,
          lastSeenAt: recent,
          lastHolyricsStatus: HolyricsTargetStatus.UNREACHABLE,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE);
  });

  it('returns ONLINE when recently seen within window and target is connected', () => {
    const boundary = new Date(now.getTime() - BRIDGE_ONLINE_WINDOW_SECONDS * 1000);
    expect(
      computeBridgeConnectionState(
        {
          isActive: true,
          lastSeenAt: boundary.toISOString(),
          lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.ONLINE);
  });

  it('returns CONNECTING when recently seen and target status is UNKNOWN', () => {
    const recent = new Date(now.getTime() - 2000);
    expect(
      computeBridgeConnectionState(
        {
          isActive: true,
          lastSeenAt: recent.toISOString(),
          lastHolyricsStatus: HolyricsTargetStatus.UNKNOWN,
        },
        now,
      ),
    ).toBe(HolyricsBridgeConnectionState.CONNECTING);
  });
});

describe('holyrics-bridge Zod schemas', () => {
  it('validates CreateHolyricsBridgeSchema and trims name', () => {
    expect(CreateHolyricsBridgeSchema.parse({ name: '  PC Projeção  ' })).toEqual({
      name: 'PC Projeção',
    });
    expect(CreateHolyricsBridgeSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(CreateHolyricsBridgeSchema.safeParse({ name: 'x'.repeat(81) }).success).toBe(false);
  });

  it('requires at least one field in UpdateHolyricsBridgeSchema', () => {
    expect(UpdateHolyricsBridgeSchema.safeParse({}).success).toBe(false);
    expect(UpdateHolyricsBridgeSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(UpdateHolyricsBridgeSchema.safeParse({ name: 'Auditório' }).success).toBe(true);
  });

  it('validates CreateBridgeTestAlertSchema duration bounds', () => {
    expect(CreateBridgeTestAlertSchema.parse({})).toEqual({});
    expect(CreateBridgeTestAlertSchema.safeParse({ durationSeconds: 4 }).success).toBe(false);
    expect(CreateBridgeTestAlertSchema.safeParse({ durationSeconds: 121 }).success).toBe(false);
    expect(
      CreateBridgeTestAlertSchema.safeParse({ message: 'Teste de projeção', durationSeconds: 15 })
        .success,
    ).toBe(true);
  });

  it('applies defaults on BridgePollInputSchema and BridgeAckInputSchema', () => {
    expect(BridgePollInputSchema.parse({})).toEqual({
      holyricsStatus: HolyricsTargetStatus.UNKNOWN,
    });
    expect(BridgeAckInputSchema.parse({})).toEqual({
      kind: HolyricsBridgeAlertKind.KIDS_ALERT,
    });
  });

  it('does not include tokenHash or plainToken in HolyricsBridgeDtoSchema', () => {
    const parsed = HolyricsBridgeDtoSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      churchId: '22222222-2222-4222-8222-222222222222',
      name: 'PC Projeção',
      tokenPrefix: 'cmv_brg_abcd12',
      isActive: true,
      connectionState: HolyricsBridgeConnectionState.ONLINE,
      lastSeenAt: '2026-12-20T12:00:00.000Z',
      lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
      lastErrorMessage: null,
      agentVersion: '0.1.0',
      createdAt: '2026-12-20T11:00:00.000Z',
      updatedAt: '2026-12-20T12:00:00.000Z',
      tokenHash: 'should-be-stripped',
      plainToken: 'cmv_brg_secret',
    });

    expect('tokenHash' in parsed).toBe(false);
    expect('plainToken' in parsed).toBe(false);
  });
});
