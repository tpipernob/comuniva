import { ChurchRole, type AuthSessionDto } from '@comuniva/shared';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AppRoutes } from '@/App';
import type { ApiClient } from '@/lib/api-client';
import { AuthProvider, type AuthClient } from './auth-context';

export function createMockSupabaseSession(email = 'membro@igreja.com'): Session {
  return {
    access_token: 'mock-access-token',
    token_type: 'bearer',
    expires_in: 3600,
    refresh_token: 'mock-refresh-token',
    user: {
      id: 'auth-user-1',
      email,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-12-17T00:00:00.000Z',
    },
  };
}

export function createMockAuthSessionDto(
  overrides: Partial<AuthSessionDto> = {},
): AuthSessionDto {
  const role = overrides.role ?? ChurchRole.MEMBER;
  const isAdmin = role === ChurchRole.ADMIN;
  return {
    user: overrides.user ?? {
      id: '550e8400-e29b-41d4-a716-446655440001',
      email: 'membro@igreja.com',
      name: 'Maria Silva',
      avatarUrl: null,
    },
    church: overrides.church ?? {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Igreja Comuniva Central',
      slug: 'comuniva-central',
      timezone: 'America/Sao_Paulo',
    },
    role,
    access: overrides.access ?? {
      canManagePeople: isAdmin,
      canManageUsers: isAdmin,
      worship: {
        canView: isAdmin,
        canManage: isAdmin,
        role: null,
      },
      kids: {
        canManage: isAdmin,
        canOperate: isAdmin,
        canViewAlerts: isAdmin,
        canEditAlertSettings: isAdmin,
        hasKidsDependents: false,
        role: null,
      },
    },
  };
}

export interface FakeAuthController {
  authClient: AuthClient;
  triggerAuthChange: (event: AuthChangeEvent, session: Session | null) => void;
  getSessionMock: ReturnType<typeof vi.fn<AuthClient['getSession']>>;
  signInWithOAuthMock: ReturnType<typeof vi.fn<AuthClient['signInWithOAuth']>>;
  signInWithOtpMock: ReturnType<typeof vi.fn<AuthClient['signInWithOtp']>>;
  verifyOtpMock: ReturnType<typeof vi.fn<AuthClient['verifyOtp']>>;
  exchangeCodeForSessionMock: ReturnType<typeof vi.fn<AuthClient['exchangeCodeForSession']>>;
  signOutMock: ReturnType<typeof vi.fn<AuthClient['signOut']>>;
}

export function createFakeAuthClient(initialSession: Session | null = null): FakeAuthController {
  let currentSession = initialSession;
  let listener: ((event: AuthChangeEvent, session: Session | null) => void | Promise<void>) | null =
    null;

  const getSessionMock = vi.fn<AuthClient['getSession']>(async () => ({
    data: { session: currentSession },
    error: null,
  }));

  const onAuthStateChange: AuthClient['onAuthStateChange'] = (callback) => {
    listener = callback;
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            if (listener === callback) {
              listener = null;
            }
          },
        },
      },
    };
  };

  const signInWithOAuthMock = vi.fn<AuthClient['signInWithOAuth']>(async () => ({
    error: null,
  }));

  const signInWithOtpMock = vi.fn<AuthClient['signInWithOtp']>(async () => ({
    error: null,
  }));

  const verifyOtpMock = vi.fn<AuthClient['verifyOtp']>(async () => ({
    data: { session: currentSession },
    error: null,
  }));

  const exchangeCodeForSessionMock = vi.fn<AuthClient['exchangeCodeForSession']>(async () => ({
    data: { session: currentSession },
    error: null,
  }));

  const signOutMock = vi.fn<AuthClient['signOut']>(async () => {
    currentSession = null;
    if (listener) {
      await listener('SIGNED_OUT', null);
    }
    return { error: null };
  });

  const authClient: AuthClient = {
    getSession: getSessionMock,
    onAuthStateChange,
    signInWithOAuth: signInWithOAuthMock,
    signInWithOtp: signInWithOtpMock,
    verifyOtp: verifyOtpMock,
    exchangeCodeForSession: exchangeCodeForSessionMock,
    signOut: signOutMock,
  };

  function triggerAuthChange(event: AuthChangeEvent, session: Session | null) {
    currentSession = session;
    if (listener) {
      void listener(event, session);
    }
  }

  return {
    authClient,
    triggerAuthChange,
    getSessionMock,
    signInWithOAuthMock,
    signInWithOtpMock,
    verifyOtpMock,
    exchangeCodeForSessionMock,
    signOutMock,
  };
}

export function createFakeApiClient(getHandler: ApiClient['get']): ApiClient {
  return {
    get: vi.fn(getHandler) as ApiClient['get'],
    post: vi.fn(async () => {
      throw new Error('Unexpected POST call in test');
    }) as ApiClient['post'],
    put: vi.fn(async () => {
      throw new Error('Unexpected PUT call in test');
    }) as ApiClient['put'],
    patch: vi.fn(async () => {
      throw new Error('Unexpected PATCH call in test');
    }) as ApiClient['patch'],
    delete: vi.fn(async () => {
      throw new Error('Unexpected DELETE call in test');
    }) as ApiClient['delete'],
  };
}

export interface RenderAuthAppOptions {
  initialEntries?: string[];
  authClient: AuthClient;
  apiClient: ApiClient;
  meRetryDelayMs?: number;
}

export function renderAuthApp({
  initialEntries = ['/'],
  authClient,
  apiClient,
  meRetryDelayMs,
}: RenderAuthAppOptions) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider
          authClient={authClient}
          apiClient={apiClient}
          {...(meRetryDelayMs !== undefined ? { meRetryDelayMs } : {})}
        >
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
