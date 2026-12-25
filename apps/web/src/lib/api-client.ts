import { APIErrorSchema, ErrorCode } from '@comuniva/shared';
import type { ZodType, ZodTypeDef } from 'zod';
import { getWebEnv } from './env';
import { getSupabaseClient } from './supabase';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  getAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export interface ApiClient {
  get<T>(path: string, schema?: ZodType<T, ZodTypeDef, unknown>): Promise<T>;
  post<T>(path: string, body?: unknown, schema?: ZodType<T, ZodTypeDef, unknown>): Promise<T>;
  put<T>(path: string, body?: unknown, schema?: ZodType<T, ZodTypeDef, unknown>): Promise<T>;
  patch<T>(path: string, body?: unknown, schema?: ZodType<T, ZodTypeDef, unknown>): Promise<T>;
  delete<T = void>(path: string, schema?: ZodType<T, ZodTypeDef, unknown>): Promise<T>;
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  const normalizedBaseUrl = config.baseUrl.replace(/\/+$/, '');
  const fetchFn = config.fetchImpl ?? fetch;

  async function request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    schema?: ZodType<T, ZodTypeDef, unknown>,
  ): Promise<T> {
    const headers = new Headers();
    const token = await config.getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }

    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const response = await fetchFn(`${normalizedBaseUrl}${normalizedPath}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const data: unknown = await response.json();
    return schema ? schema.parse(data) : (data as T);
  }

  return {
    get: (path, schema) => request('GET', path, undefined, schema),
    post: (path, body, schema) => request('POST', path, body, schema),
    put: (path, body, schema) => request('PUT', path, body, schema),
    patch: (path, body, schema) => request('PATCH', path, body, schema),
    delete: (path, schema) => request('DELETE', path, undefined, schema),
  };
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const json: unknown = await response.json();
    const parsed = APIErrorSchema.safeParse(json);
    if (parsed.success) {
      return new ApiClientError(
        response.status,
        parsed.data.error.code,
        parsed.data.error.message,
        parsed.data.error.details,
      );
    }
  } catch {
    // Non-JSON responses fall through to generic error below.
  }

  return new ApiClientError(
    response.status,
    ErrorCode.INTERNAL_ERROR,
    `Erro na requisição (HTTP ${response.status}).`,
  );
}

let defaultClient: ApiClient | null = null;

export function getApiClient(): ApiClient {
  if (!defaultClient) {
    const env = getWebEnv();
    defaultClient = createApiClient({
      baseUrl: env.VITE_API_URL,
      getAccessToken: async () => {
        const { data } = await getSupabaseClient().auth.getSession();
        return data.session?.access_token ?? null;
      },
    });
  }
  return defaultClient;
}
