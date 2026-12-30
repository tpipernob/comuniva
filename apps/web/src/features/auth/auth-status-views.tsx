import { APP_BRAND } from '@comuniva/shared';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from './auth-context';

export interface AuthLoadingScreenProps {
  message?: string;
}

export function AuthLoadingScreen({
  message = 'Verificando sua sessão...',
}: AuthLoadingScreenProps) {
  const [showWakeHint, setShowWakeHint] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowWakeHint(true);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-8">
      <div
        role="status"
        aria-busy="true"
        className="flex w-full max-w-sm flex-col items-center gap-3 rounded-lg border border-border bg-surface p-6 text-center shadow-xs"
      >
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-medium text-ink">{message}</p>
        {showWakeHint ? (
          <p className="text-xs leading-relaxed text-muted">
            Se o servidor estava em espera, o primeiro acesso pode levar até 1 minuto...
          </p>
        ) : null}
      </div>
    </main>
  );
}

export interface AuthStatusActionProps {
  onSignedOut?: () => void;
}

export function AuthBlockedCard({ onSignedOut }: AuthStatusActionProps) {
  const { authError, supabaseEmail, signOut } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await signOut();
      onSignedOut?.();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-8">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{APP_BRAND.name}</CardTitle>
          <CardDescription>Não foi possível liberar o acesso desta conta</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert variant="danger" title={authError?.title ?? 'Acesso bloqueado'}>
            <p>{authError?.description ?? 'Esta conta não tem permissão para entrar agora.'}</p>
          </Alert>
          {supabaseEmail ? (
            <p className="text-xs text-muted">
              Conta autenticada: <span className="font-medium text-ink">{supabaseEmail}</span>
            </p>
          ) : null}
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            disabled={isSigningOut}
            onClick={() => {
              void handleSignOut();
            }}
          >
            {isSigningOut ? 'Saindo...' : 'Sair e trocar de conta'}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}

export function AuthErrorCard({ onSignedOut }: AuthStatusActionProps) {
  const { authError, refreshSession, signOut } = useAuth();
  const [isRetrying, setIsRetrying] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleRetry() {
    setIsRetrying(true);
    try {
      await refreshSession();
    } finally {
      setIsRetrying(false);
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await signOut();
      onSignedOut?.();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-8">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{APP_BRAND.name}</CardTitle>
          <CardDescription>Erro ao carregar dados da sua igreja</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Alert variant="danger" title={authError?.title ?? 'Erro inesperado'}>
            <p>{authError?.description ?? 'Tente novamente em alguns instantes.'}</p>
          </Alert>
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={isRetrying || isSigningOut}
              onClick={() => {
                void handleRetry();
              }}
            >
              {isRetrying ? 'Tentando novamente...' : 'Tentar novamente'}
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              disabled={isRetrying || isSigningOut}
              onClick={() => {
                void handleSignOut();
              }}
            >
              {isSigningOut ? 'Saindo...' : 'Sair'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
