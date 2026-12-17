import { ChurchDtoSchema, ErrorCode } from '@comuniva/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient } from './api-client';

describe('createApiClient', () => {
  it('attaches Authorization Bearer header when access token exists and validates response schema', async () => {
    const church = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Igreja Local',
      slug: 'igreja-local',
      timezone: 'America/Sao_Paulo',
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(church), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const api = createApiClient({
      baseUrl: 'http://localhost:3000/api/v1',
      getAccessToken: async () => 'jwt-token-123',
      fetchImpl: fetchMock,
    });

    const result = await api.get('/churches/current', ChurchDtoSchema);

    expect(result).toEqual(church);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:3000/api/v1/churches/current');
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer jwt-token-123');
  });

  it('omits Authorization header when getAccessToken returns null and sends JSON on PATCH', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const api = createApiClient({
      baseUrl: 'http://localhost:3000/api/v1',
      getAccessToken: async () => null,
      fetchImpl: fetchMock,
    });

    await api.patch('/churches/current', { name: 'Nova Igreja' });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.has('Authorization')).toBe(false);
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init.method).toBe('PATCH');
    expect(init.body).toBe(JSON.stringify({ name: 'Nova Igreja' }));
  });

  it('maps structured backend APIError responses into typed ApiClientError', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: ErrorCode.USER_INACTIVE,
            message: 'Sua conta está desativada.',
            details: { reason: 'disabled' },
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const api = createApiClient({
      baseUrl: 'http://localhost:3000/api/v1',
      getAccessToken: async () => 'jwt',
      fetchImpl: fetchMock,
    });

    try {
      await api.get('/auth/me');
      expect.fail('Expected api.get to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiClientError);
      const clientError = error as ApiClientError;
      expect(clientError.status).toBe(403);
      expect(clientError.code).toBe(ErrorCode.USER_INACTIVE);
      expect(clientError.message).toBe('Sua conta está desativada.');
      expect(clientError.details).toEqual({ reason: 'disabled' });
    }
  });

  it('falls back cleanly to INTERNAL_ERROR when server returns non-JSON error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('Bad Gateway', {
        status: 502,
        headers: { 'Content-Type': 'text/plain' },
      }),
    );

    const api = createApiClient({
      baseUrl: 'http://localhost:3000/api/v1',
      getAccessToken: async () => null,
      fetchImpl: fetchMock,
    });

    await expect(api.get('/health')).rejects.toMatchObject({
      status: 502,
      code: ErrorCode.INTERNAL_ERROR,
    });
  });

  it('sends JSON body with PUT method', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const api = createApiClient({
      baseUrl: 'http://localhost:3000/api/v1',
      getAccessToken: async () => 'jwt',
      fetchImpl: fetchMock,
    });

    await api.put('/worship-scheduling/default-slots', { slots: [] });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('PUT');
    expect(init.body).toBe(JSON.stringify({ slots: [] }));
  });
});
