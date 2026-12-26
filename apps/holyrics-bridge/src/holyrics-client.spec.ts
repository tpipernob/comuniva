import { HolyricsBridgeAlertKind } from '@comuniva/shared';
import { describe, expect, it, vi } from 'vitest';
import { HolyricsClient, buildHolyricsHidePayload, buildHolyricsPayload } from './holyrics-client';

const SAMPLE_ALERT = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: HolyricsBridgeAlertKind.KIDS_ALERT,
  displayMessage: 'Ministério Infantil — Código #04 • Maternal',
  durationSeconds: 20,
  pickupCode: '#04',
  roomName: 'Maternal',
  createdAt: '2026-12-20T12:00:00.000Z',
};

describe('HolyricsClient', () => {
  it('builds alert and communication payloads cleanly', () => {
    expect(buildHolyricsPayload(SAMPLE_ALERT, 'alert')).toEqual({
      text: SAMPLE_ALERT.displayMessage,
      message: SAMPLE_ALERT.displayMessage,
      duration: 20,
      show: true,
    });
    expect(buildHolyricsPayload(SAMPLE_ALERT, 'communication')).toEqual({
      text: SAMPLE_ALERT.displayMessage,
      duration: 20,
      show: true,
    });
  });

  it('sends POST to configured endpoint with token query param', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091/',
      apiToken: 'local-secret',
      alertEndpoint: '/SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: false,
      fetchFn,
    });

    const result = await client.sendAlert(SAMPLE_ALERT);
    expect(result).toEqual({ ok: true, errorMessage: null });
    expect(fetchFn).toHaveBeenCalledWith(
      'http://127.0.0.1:8091/api/SetAlert?token=local-secret',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('returns failure on non-2xx or network error without throwing', async () => {
    const fetchErr = vi
      .fn()
      .mockResolvedValueOnce(new Response('error', { status: 500 }))
      .mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091',
      apiToken: 'local-secret',
      alertEndpoint: 'SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: false,
      fetchFn: fetchErr,
      logger: { info: vi.fn(), warn: vi.fn() },
    });

    const r1 = await client.sendAlert(SAMPLE_ALERT);
    expect(r1.ok).toBe(false);
    expect(r1.errorMessage).toContain('HTTP 500');

    const r2 = await client.sendAlert(SAMPLE_ALERT);
    expect(r2.ok).toBe(false);
    expect(r2.errorMessage).toContain('ECONNREFUSED');
  });

  it('checks reachability and treats HTTP 404 from local server as reachable', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockRejectedValueOnce(new Error('connect failed'));

    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091',
      apiToken: 'local-secret',
      alertEndpoint: 'SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: false,
      fetchFn,
    });

    expect((await client.checkReachable()).reachable).toBe(true);
    expect((await client.checkReachable()).reachable).toBe(false);
    expect((await client.checkReachable()).reachable).toBe(false);
  });

  it('supports DRY_RUN without making HTTP calls', async () => {
    const fetchFn = vi.fn();
    const logger = { info: vi.fn(), warn: vi.fn() };
    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091',
      apiToken: '',
      alertEndpoint: 'SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: true,
      fetchFn,
      logger,
    });

    expect(await client.checkReachable()).toEqual({ reachable: true, errorMessage: null });
    expect(await client.sendAlert(SAMPLE_ALERT)).toEqual({ ok: true, errorMessage: null });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('builds hide payload cleanly for alert and communication modes', () => {
    expect(buildHolyricsHidePayload('alert')).toEqual({ show: false });
    expect(buildHolyricsHidePayload('communication')).toEqual({ show: false });
  });

  it('sends POST with show:false when hiding an alert', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091/',
      apiToken: 'local-secret',
      alertEndpoint: '/SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: false,
      fetchFn,
    });

    const result = await client.hideAlert();
    expect(result).toEqual({ ok: true, errorMessage: null });
    expect(fetchFn).toHaveBeenCalledWith(
      'http://127.0.0.1:8091/api/SetAlert?token=local-secret',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ show: false }),
      }),
    );
  });

  it('returns failure on non-2xx or network error when hiding alert without throwing', async () => {
    const fetchErr = vi
      .fn()
      .mockResolvedValueOnce(new Response('error', { status: 500 }))
      .mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091',
      apiToken: 'local-secret',
      alertEndpoint: 'SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: false,
      fetchFn: fetchErr,
      logger: { info: vi.fn(), warn: vi.fn() },
    });

    const r1 = await client.hideAlert();
    expect(r1.ok).toBe(false);
    expect(r1.errorMessage).toContain('HTTP 500');

    const r2 = await client.hideAlert();
    expect(r2.ok).toBe(false);
    expect(r2.errorMessage).toContain('ECONNREFUSED');
  });

  it('supports DRY_RUN when hiding an alert without making HTTP calls', async () => {
    const fetchFn = vi.fn();
    const logger = { info: vi.fn(), warn: vi.fn() };
    const client = new HolyricsClient({
      baseUrl: 'http://127.0.0.1:8091',
      apiToken: '',
      alertEndpoint: 'SetAlert',
      payloadMode: 'alert',
      timeoutMs: 2000,
      dryRun: true,
      fetchFn,
      logger,
    });

    expect(await client.hideAlert()).toEqual({ ok: true, errorMessage: null });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledTimes(1);
  });
});
