import {
  AuthSessionDtoSchema,
  ErrorCode,
  normalizeEmail,
  type AuthSessionAccessDto,
  type AuthSessionDto,
  type AuthUserDto,
  type ChurchDto,
  type ChurchRole,
} from '@comuniva/shared';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiClientError, getApiClient, type ApiClient } from '@/lib/api-client';
import { getSupabaseClient } from '@/lib/supabase';
import {
  clearPostAuthRedirect,
  mapApiAuthError,
  mapSupabaseAuthError,
  type AuthErrorInfo,
} from './auth-helpers';

export interface AuthClient {
  getSession(): Promise<{
    data: { session: Session | null };
    error: { message: string; status?: number } | null;
  }>;
  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: Session | null) => void | Promise<void>,
  ): { data: { subscription: { unsubscribe(): void } } };
  signInWithOAuth(credentials: {
    provider: 'google' | 'azure';
    options?: { redirectTo?: string; scopes?: string };
  }): Promise<{ error: { message: string; status?: number } | null }>;
  signInWithOtp(credentials: {
    email: string;
    options?: { emailRedirectTo?: string; shouldCreateUser?: boolean };
  }): Promise<{ error: { message: string; status?: number } | null }>;
  verifyOtp(params: { email: string; token: string; type: 'email' }): Promise<{
    data: { session: Session | null };
    error: { message: string; status?: number } | null;
  }>;
  exchangeCodeForSession(authCode: string): Promise<{
    data: { session: Session | null };
    error: { message: string; status?: number } | null;
  }>;
  signOut(): Promise<{ error: { message: string; status?: number } | null }>;
}

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated' | 'blocked' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  session: AuthSessionDto | null;
  user: AuthUserDto | null;
  church: ChurchDto | null;
  role: ChurchRole | null;
  access: AuthSessionAccessDto | null;
  apiClient: ApiClient;
  supabaseEmail: string | null;
  authError: AuthErrorInfo | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithMicrosoft: () => Promise<void>;
  sendMagicLinkOrOtp: (email: string) => Promise<void>;
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  exchangeAuthCode: (code: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
  authClient?: AuthClient;
  apiClient?: ApiClient;
  meRetryDelayMs?: number;
}

function shouldRetryAuthMe(failureCount: number, error: unknown): boolean {
  if (failureCount >= 10) {
    return false;
  }
  if (error instanceof ApiClientError && error.status < 500) {
    return false;
  }
  return true;
}

export function AuthProvider({
  children,
  authClient,
  apiClient,
  meRetryDelayMs = 5000,
}: AuthProviderProps) {
  const queryClient = useQueryClient();

  const resolvedAuthClient = useMemo(() => authClient ?? getSupabaseClient().auth, [authClient]);
  const resolvedApiClient = useMemo(() => apiClient ?? getApiClient(), [apiClient]);

  const [supabaseReady, setSupabaseReady] = useState(false);
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null);
  const signingOutUnauthorizedRef = useRef(false);

  useEffect(() => {
    let active = true;

    const {
      data: { subscription },
    } = resolvedAuthClient.onAuthStateChange((_event, nextSession) => {
      if (!active) {
        return;
      }
      setSupabaseSession(nextSession);
      setSupabaseReady(true);
      if (!nextSession) {
        signingOutUnauthorizedRef.current = false;
        queryClient.removeQueries({ queryKey: ['auth', 'me'] });
      }
    });

    void resolvedAuthClient
      .getSession()
      .then(({ data }) => {
        if (!active) {
          return;
        }
        setSupabaseSession(data.session ?? null);
        setSupabaseReady(true);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setSupabaseSession(null);
        setSupabaseReady(true);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [resolvedAuthClient, queryClient]);

  const accessToken = supabaseSession?.access_token ?? null;
  const authUserKey = supabaseSession?.user?.id ?? accessToken;

  const meQuery = useQuery({
    queryKey: ['auth', 'me', authUserKey],
    queryFn: () => resolvedApiClient.get('/auth/me', AuthSessionDtoSchema),
    enabled: supabaseReady && Boolean(accessToken),
    staleTime: 5 * 60_000,
    retry: shouldRetryAuthMe,
    retryDelay: meRetryDelayMs,
  });

  const signOut = useCallback(async () => {
    try {
      await resolvedAuthClient.signOut();
    } finally {
      clearPostAuthRedirect();
      setSupabaseSession(null);
      signingOutUnauthorizedRef.current = false;
      queryClient.clear();
    }
  }, [resolvedAuthClient, queryClient]);

  const isUnauthorizedError =
    meQuery.isError &&
    meQuery.error instanceof ApiClientError &&
    meQuery.error.code === ErrorCode.UNAUTHORIZED;

  useEffect(() => {
    if (isUnauthorizedError && supabaseSession && !signingOutUnauthorizedRef.current) {
      signingOutUnauthorizedRef.current = true;
      void signOut();
    }
  }, [isUnauthorizedError, supabaseSession, signOut]);

  const status: AuthStatus = useMemo(() => {
    if (!supabaseReady) {
      return 'loading';
    }
    if (!supabaseSession) {
      return 'unauthenticated';
    }
    if (meQuery.isPending) {
      return 'loading';
    }
    if (meQuery.isSuccess) {
      return 'authenticated';
    }
    if (meQuery.isError) {
      if (meQuery.error instanceof ApiClientError) {
        if (meQuery.error.code === ErrorCode.UNAUTHORIZED) {
          return 'loading';
        }
        if (
          meQuery.error.code === ErrorCode.USER_INACTIVE ||
          meQuery.error.code === ErrorCode.EMAIL_NOT_VERIFIED
        ) {
          return 'blocked';
        }
      }
      return 'error';
    }
    return 'loading';
  }, [
    supabaseReady,
    supabaseSession,
    meQuery.isPending,
    meQuery.isSuccess,
    meQuery.isError,
    meQuery.error,
  ]);

  const authError = useMemo(() => {
    if (status === 'blocked' || status === 'error') {
      return mapApiAuthError(meQuery.error);
    }
    return null;
  }, [status, meQuery.error]);

  const signInWithGoogle = useCallback(async () => {
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error } = await resolvedAuthClient.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) {
      throw new Error(mapSupabaseAuthError(error));
    }
  }, [resolvedAuthClient]);

  const signInWithMicrosoft = useCallback(async () => {
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error } = await resolvedAuthClient.signInWithOAuth({
      provider: 'azure',
      options: { redirectTo, scopes: 'email' },
    });
    if (error) {
      throw new Error(mapSupabaseAuthError(error));
    }
  }, [resolvedAuthClient]);

  const sendMagicLinkOrOtp = useCallback(
    async (email: string) => {
      const normalized = normalizeEmail(email);
      const emailRedirectTo = `${window.location.origin}/auth/callback`;
      const { error } = await resolvedAuthClient.signInWithOtp({
        email: normalized,
        options: {
          emailRedirectTo,
          shouldCreateUser: true,
        },
      });
      if (error) {
        throw new Error(mapSupabaseAuthError(error));
      }
    },
    [resolvedAuthClient],
  );

  const verifyEmailOtp = useCallback(
    async (email: string, token: string) => {
      const normalized = normalizeEmail(email);
      const trimmedToken = token.trim();
      const { data, error } = await resolvedAuthClient.verifyOtp({
        email: normalized,
        token: trimmedToken,
        type: 'email',
      });
      if (error) {
        throw new Error(mapSupabaseAuthError(error));
      }
      if (data.session) {
        setSupabaseSession(data.session);
      }
    },
    [resolvedAuthClient],
  );

  const exchangeAuthCode = useCallback(
    async (code: string) => {
      const { data, error } = await resolvedAuthClient.exchangeCodeForSession(code);
      if (error) {
        throw new Error(mapSupabaseAuthError(error));
      }
      if (data.session) {
        setSupabaseSession(data.session);
      }
    },
    [resolvedAuthClient],
  );

  const refreshSession = useCallback(async () => {
    await meQuery.refetch();
  }, [meQuery]);

  const session = status === 'authenticated' ? (meQuery.data ?? null) : null;

  const value: AuthContextValue = useMemo(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      church: session?.church ?? null,
      role: session?.role ?? null,
      access: session?.access ?? null,
      apiClient: resolvedApiClient,
      supabaseEmail: supabaseSession?.user?.email ?? null,
      authError,
      isLoading: status === 'loading',
      isAuthenticated: status === 'authenticated',
      signInWithGoogle,
      signInWithMicrosoft,
      sendMagicLinkOrOtp,
      verifyEmailOtp,
      exchangeAuthCode,
      refreshSession,
      signOut,
    }),
    [
      status,
      session,
      resolvedApiClient,
      supabaseSession?.user?.email,
      authError,
      signInWithGoogle,
      signInWithMicrosoft,
      sendMagicLinkOrOtp,
      verifyEmailOtp,
      exchangeAuthCode,
      refreshSession,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
