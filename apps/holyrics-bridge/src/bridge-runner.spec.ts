import { HolyricsBridgeAlertKind, HolyricsTargetStatus } from '@comuniva/shared';
import { describe, expect, it, vi } from 'vitest';
import { BridgeRunner } from './bridge-runner';

const ALERT = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: HolyricsBridgeAlertKind.KIDS_ALERT,
  displayMessage: 'Ministério Infantil — Código #01 • Maternal',
  durationSeconds: 20,
  pickupCode: '#01',
  roomName: 'Maternal',
  createdAt: '2026-12-20T12:00:00.000Z',
};

describe('BridgeRunner', () => {
  it('runs poll → Holyrics sendAlert → ack when healthy', async () => {
    const comunivaClient = {
      poll: vi.fn().mockResolvedValue({
        serverTime: '2026-12-20T12:00:01.000Z',
        pollIntervalMs: 4000,
        alerts: [ALERT],
      }),
      ackAlert: vi.fn().mockResolvedValue({
        acknowledged: true,
        alertId: ALERT.id,
        kind: ALERT.kind,
      }),
    };
    const holyricsClient = {
      checkReachable: vi.fn().mockResolvedValue({ reachable: true, errorMessage: null }),
      sendAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
    };

    const runner = new BridgeRunner({
      comunivaClient,
      holyricsClient,
      agentVersion: '0.1.0',
      pollIntervalMs: 4000,
      maxBackoffMs: 30000,
      dedupTtlMs: 60000,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    await runner.runOnce();

    expect(comunivaClient.poll).toHaveBeenCalledWith({
      holyricsStatus: HolyricsTargetStatus.CONNECTED,
      agentVersion: '0.1.0',
      lastErrorMessage: null,
    });
    expect(holyricsClient.sendAlert).toHaveBeenCalledWith(ALERT);
    expect(comunivaClient.ackAlert).toHaveBeenCalledWith(ALERT.id, ALERT.kind);
  });

  it('does NOT ack when Holyrics is unreachable and reports UNREACHABLE', async () => {
    const comunivaClient = {
      poll: vi.fn().mockResolvedValue({
        serverTime: '2026-12-20T12:00:01.000Z',
        pollIntervalMs: 4000,
        alerts: [ALERT],
      }),
      ackAlert: vi.fn(),
    };
    const holyricsClient = {
      checkReachable: vi.fn().mockResolvedValue({
        reachable: false,
        errorMessage: 'Holyrics inacessível: ECONNREFUSED',
      }),
      sendAlert: vi.fn(),
    };

    const runner = new BridgeRunner({
      comunivaClient,
      holyricsClient,
      agentVersion: '0.1.0',
      pollIntervalMs: 4000,
      maxBackoffMs: 30000,
      dedupTtlMs: 60000,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    await runner.runOnce();

    expect(comunivaClient.poll).toHaveBeenCalledWith({
      holyricsStatus: HolyricsTargetStatus.UNREACHABLE,
      agentVersion: '0.1.0',
      lastErrorMessage: 'Holyrics inacessível: ECONNREFUSED',
    });
    expect(holyricsClient.sendAlert).not.toHaveBeenCalled();
    expect(comunivaClient.ackAlert).not.toHaveBeenCalled();
  });

  it('does NOT ack when sendAlert fails', async () => {
    const comunivaClient = {
      poll: vi.fn().mockResolvedValue({
        serverTime: '2026-12-20T12:00:01.000Z',
        pollIntervalMs: 4000,
        alerts: [ALERT],
      }),
      ackAlert: vi.fn(),
    };
    const holyricsClient = {
      checkReachable: vi.fn().mockResolvedValue({ reachable: true, errorMessage: null }),
      sendAlert: vi.fn().mockResolvedValue({ ok: false, errorMessage: 'HTTP 500' }),
    };

    const runner = new BridgeRunner({
      comunivaClient,
      holyricsClient,
      agentVersion: '0.1.0',
      pollIntervalMs: 4000,
      maxBackoffMs: 30000,
      dedupTtlMs: 60000,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    await runner.runOnce();
    expect(comunivaClient.ackAlert).not.toHaveBeenCalled();
  });

  it('deduplicates alert display using TTL cache when ack fails temporarily', async () => {
    let clock = 1000;
    const comunivaClient = {
      poll: vi.fn().mockResolvedValue({
        serverTime: '2026-12-20T12:00:01.000Z',
        pollIntervalMs: 4000,
        alerts: [ALERT],
      }),
      ackAlert: vi.fn().mockRejectedValueOnce(new Error('network blip')).mockResolvedValueOnce({
        acknowledged: true,
        alertId: ALERT.id,
        kind: ALERT.kind,
      }),
    };
    const holyricsClient = {
      checkReachable: vi.fn().mockResolvedValue({ reachable: true, errorMessage: null }),
      sendAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
    };

    const runner = new BridgeRunner({
      comunivaClient,
      holyricsClient,
      agentVersion: '0.1.0',
      pollIntervalMs: 4000,
      maxBackoffMs: 30000,
      dedupTtlMs: 60000,
      nowFn: () => clock,
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    await runner.runOnce();
    clock += 4000;
    await runner.runOnce();

    expect(holyricsClient.sendAlert).toHaveBeenCalledTimes(1);
    expect(comunivaClient.ackAlert).toHaveBeenCalledTimes(2);
  });

  it('applies exponential backoff capped at maxBackoffMs and stops gracefully', async () => {
    const delays: number[] = [];
    let calls = 0;
    const comunivaClient = {
      poll: vi.fn().mockImplementation(async () => {
        calls += 1;
        if (calls <= 3) throw new Error('Render sleeping');
        return {
          serverTime: '2026-12-20T12:00:01.000Z',
          pollIntervalMs: 2000,
          alerts: [],
        };
      }),
      ackAlert: vi.fn(),
    };
    const holyricsClient = {
      checkReachable: vi.fn().mockResolvedValue({ reachable: true, errorMessage: null }),
      sendAlert: vi.fn(),
    };

    const runner = new BridgeRunner({
      comunivaClient,
      holyricsClient,
      agentVersion: '0.1.0',
      pollIntervalMs: 2000,
      maxBackoffMs: 10000,
      dedupTtlMs: 60000,
      sleepFn: async (ms) => {
        delays.push(ms);
        if (delays.length >= 4) runner.stop();
      },
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    });

    await runner.start();

    expect(delays).toEqual([4000, 8000, 10000, 2000]);
  });
});
