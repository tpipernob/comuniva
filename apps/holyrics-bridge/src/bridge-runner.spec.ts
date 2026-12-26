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
      hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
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
    runner.stop();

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
      hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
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
      hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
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
      hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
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
    runner.stop();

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
      hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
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

  it('automatically calls hideAlert after alert durationSeconds elapses', async () => {
    vi.useFakeTimers();
    try {
      const comunivaClient = {
        poll: vi.fn().mockResolvedValue({
          serverTime: '2026-12-20T12:00:01.000Z',
          pollIntervalMs: 4000,
          alerts: [{ ...ALERT, durationSeconds: 15 }],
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
        hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
      };

      const runner = new BridgeRunner({
        comunivaClient,
        holyricsClient,
        agentVersion: '0.1.1',
        pollIntervalMs: 4000,
        maxBackoffMs: 30000,
        dedupTtlMs: 60000,
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      });

      await runner.runOnce();
      expect(holyricsClient.hideAlert).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(14999);
      expect(holyricsClient.hideAlert).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(holyricsClient.hideAlert).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('resets auto-hide timer when a second alert arrives before the first expires', async () => {
    vi.useFakeTimers();
    try {
      const secondAlert = {
        ...ALERT,
        id: '22222222-2222-4222-8222-222222222222',
        durationSeconds: 15,
      };
      const comunivaClient = {
        poll: vi
          .fn()
          .mockResolvedValueOnce({
            serverTime: '2026-12-20T12:00:01.000Z',
            pollIntervalMs: 4000,
            alerts: [{ ...ALERT, durationSeconds: 10 }],
          })
          .mockResolvedValueOnce({
            serverTime: '2026-12-20T12:00:07.000Z',
            pollIntervalMs: 4000,
            alerts: [secondAlert],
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
        hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
      };

      const runner = new BridgeRunner({
        comunivaClient,
        holyricsClient,
        agentVersion: '0.1.1',
        pollIntervalMs: 4000,
        maxBackoffMs: 30000,
        dedupTtlMs: 60000,
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      });

      await runner.runOnce();
      await vi.advanceTimersByTimeAsync(6000);
      await runner.runOnce();

      // Original 10s mark passes — should NOT hide early because second alert reset the timer.
      await vi.advanceTimersByTimeAsync(4000);
      expect(holyricsClient.hideAlert).not.toHaveBeenCalled();

      // Complete second alert's full 15s (4s already passed + 11s more).
      await vi.advanceTimersByTimeAsync(11000);
      expect(holyricsClient.hideAlert).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels pending auto-hide timer when stop() is called', async () => {
    vi.useFakeTimers();
    try {
      const comunivaClient = {
        poll: vi.fn().mockResolvedValue({
          serverTime: '2026-12-20T12:00:01.000Z',
          pollIntervalMs: 4000,
          alerts: [{ ...ALERT, durationSeconds: 10 }],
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
        hideAlert: vi.fn().mockResolvedValue({ ok: true, errorMessage: null }),
      };

      const runner = new BridgeRunner({
        comunivaClient,
        holyricsClient,
        agentVersion: '0.1.1',
        pollIntervalMs: 4000,
        maxBackoffMs: 30000,
        dedupTtlMs: 60000,
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      });

      await runner.runOnce();
      runner.stop();

      await vi.advanceTimersByTimeAsync(20000);
      expect(holyricsClient.hideAlert).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
