import { APP_BRAND } from '@comuniva/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from './auth-context';
import {
  consumePostAuthRedirect,
  mapSupabaseAuthError,
  sanitizeRedirectPath,
} from './auth-helpers';
import { AuthBlockedCard, AuthErrorCard, AuthLoadingScreen } from './auth-status-views';

function parseHashParams(hash: string): URLSearchParams {
  if (!hash || !hash.startsWith('#')) {
    return new URLSearchParams();
  }
  return new URLSearchParams(hash.slice(1));
}

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { status, exchangeAuthCode } = useAuth();

  const code = searchParams.get('code');
  const hashParams = useMemo(() => parseHashParams(location.hash), [location.hash]);
  const hasHashToken = Boolean(
    hashParams.get('access_token') ||
    (typeof window !== 'undefined' && parseHashParams(window.location.hash).get('access_token')),
  );

  const urlError = searchParams.get('error') ?? hashParams.get('error');
  const urlErrorDescription =
    searchParams.get('error_description') ?? hashParams.get('error_description');

  const exchangedCodeRef = useRef<string | null>(null);
  const resolvedRedirectRef = useRef<string | null>(null);
  const [isExchanging, setIsExchanging] = useState(Boolean(code && !urlError));
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  const [fallbackToLogin, setFallbackToLogin] = useState(false);

  useEffect(() => {
    if (status !== 'unauthenticated' || isExchanging || urlError) {
      setFallbackToLogin(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setFallbackToLogin(true);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [status, isExchanging, urlError]);

  useEffect(() => {
    if (!code || urlError || exchangedCodeRef.current === code) {
      return;
    }

    exchangedCodeRef.current = code;
    let active = true;
    setIsExchanging(true);
    setExchangeError(null);

    void exchangeAuthCode(code)
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setExchangeError(
          error instanceof Error
            ? error.message
            : 'Não foi possível validar seu link de acesso. Tente novamente.',
        );
      })
      .finally(() => {
        if (active) {
          setIsExchanging(false);
        }
      });

    return () => {
      active = false;
    };
  }, [code, urlError, exchangeAuthCode]);

  const effectiveError = useMemo(() => {
    if (exchangeError) {
      return exchangeError;
    }
    if (urlError) {
      return mapSupabaseAuthError({ message: urlErrorDescription ?? urlError });
    }
    return null;
  }, [exchangeError, urlError, urlErrorDescription]);

  if (effectiveError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-8">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>{APP_BRAND.name}</CardTitle>
            <CardDescription>Não foi possível concluir o seu acesso</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Alert variant="danger" title="Falha na autenticação">
              <p>{effectiveError}</p>
            </Alert>
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => navigate('/login', { replace: true })}
            >
              Voltar para o login
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (status === 'authenticated') {
    if (resolvedRedirectRef.current === null) {
      const nextParam = searchParams.get('next');
      const saved = consumePostAuthRedirect();
      resolvedRedirectRef.current = sanitizeRedirectPath(nextParam ?? saved);
    }
    return <Navigate to={resolvedRedirectRef.current} replace />;
  }

  if (status === 'blocked') {
    return <AuthBlockedCard onSignedOut={() => navigate('/login', { replace: true })} />;
  }

  if (status === 'error') {
    return <AuthErrorCard onSignedOut={() => navigate('/login', { replace: true })} />;
  }

  if (
    status === 'unauthenticated' &&
    ((!code && !hasHashToken && !isExchanging) || fallbackToLogin)
  ) {
    return <Navigate to="/login" replace />;
  }

  return <AuthLoadingScreen message="Concluindo seu acesso..." />;
}
