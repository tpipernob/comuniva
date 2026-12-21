import { normalizeEmail } from '@comuniva/shared';
import { Loader2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from './auth-context';
import { sanitizeRedirectPath } from './auth-helpers';
import { AuthBlockedCard, AuthErrorCard, AuthLoadingScreen } from './auth-status-views';

const EmailSchema = z.string().trim().email('Informe um endereço de e-mail válido.');
const OtpSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, ''))
  .pipe(
    z.string().regex(/^\d{6,10}$/, 'Digite o código numérico enviado por e-mail (6 a 10 dígitos).'),
  );

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.92h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.62-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.71 3.2 12.18 3.2 7.21 3.2 3.2 7.21 3.2 12.18s4.01 8.98 8.98 8.98c5.18 0 8.62-3.64 8.62-8.77 0-.59-.07-1.04-.15-1.29Z"
      />
    </svg>
  );
}

export function LoginPage() {
  const { status, signInWithGoogle, sendMagicLinkOrOtp, verifyEmailOtp } = useAuth();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isOtpSubmitting, setIsOtpSubmitting] = useState(false);

  if (status === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (status === 'authenticated') {
    const redirectState = location.state as { from?: unknown } | null;
    return <Navigate to={sanitizeRedirectPath(redirectState?.from)} replace />;
  }

  if (status === 'blocked') {
    return <AuthBlockedCard />;
  }

  if (status === 'error') {
    return <AuthErrorCard />;
  }

  const isBusy = isGoogleSubmitting || isEmailSubmitting || isOtpSubmitting;

  async function handleGoogleLogin() {
    setActionError(null);
    setIsGoogleSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar o login com o Google. Tente novamente.',
      );
      setIsGoogleSubmitting(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);

    const parsed = EmailSchema.safeParse(email);
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Informe um endereço de e-mail válido.');
      return;
    }

    const normalized = normalizeEmail(parsed.data);
    setEmailError(null);
    setIsEmailSubmitting(true);
    try {
      await sendMagicLinkOrOtp(normalized);
      setSentEmail(normalized);
      setOtpCode('');
      setOtpError(null);
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar o link de acesso. Tente novamente.',
      );
    } finally {
      setIsEmailSubmitting(false);
    }
  }

  async function handleResendEmail() {
    if (!sentEmail) {
      return;
    }
    setActionError(null);
    setIsEmailSubmitting(true);
    try {
      await sendMagicLinkOrOtp(sentEmail);
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Não foi possível reenviar o e-mail. Tente novamente.',
      );
    } finally {
      setIsEmailSubmitting(false);
    }
  }

  async function handleOtpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sentEmail) {
      return;
    }
    setActionError(null);

    const parsed = OtpSchema.safeParse(otpCode);
    if (!parsed.success) {
      setOtpError(
        parsed.error.issues[0]?.message ??
          'Digite o código numérico enviado por e-mail (6 a 10 dígitos).',
      );
      return;
    }

    setOtpError(null);
    setIsOtpSubmitting(true);
    try {
      await verifyEmailOtp(sentEmail, parsed.data);
    } catch (error: unknown) {
      setActionError(
        error instanceof Error ? error.message : 'Código inválido ou expirado. Tente novamente.',
      );
    } finally {
      setIsOtpSubmitting(false);
    }
  }

  function handleChangeEmail() {
    setSentEmail(null);
    setOtpCode('');
    setOtpError(null);
    setActionError(null);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-8">
      <Card className="w-full max-w-sm">
        <CardHeader className="gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-fg"
            >
              C
            </span>
            <div>
              <CardTitle>Comuniva</CardTitle>
              <CardDescription>Entre para acessar a área da sua igreja</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {actionError ? (
            <Alert variant="danger" title="Não foi possível entrar">
              <p>{actionError}</p>
            </Alert>
          ) : null}

          <Button
            variant="primary"
            size="lg"
            className="w-full"
            disabled={isBusy}
            onClick={() => {
              void handleGoogleLogin();
            }}
          >
            {isGoogleSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Conectando com o Google...
              </>
            ) : (
              <>
                <GoogleIcon />
                Entrar com Google
              </>
            )}
          </Button>

          <div className="relative flex items-center py-1">
            <div className="grow border-t border-border" />
            <span className="shrink px-3 text-xs font-medium text-muted">ou entre por e-mail</span>
            <div className="grow border-t border-border" />
          </div>

          {!sentEmail ? (
            <form
              noValidate
              onSubmit={(event) => void handleEmailSubmit(event)}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-email" className="text-sm font-medium text-ink">
                  E-mail
                </label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  value={email}
                  disabled={isBusy}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? 'login-email-error' : undefined}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (emailError) {
                      setEmailError(null);
                    }
                  }}
                />
                {emailError ? (
                  <p
                    id="login-email-error"
                    role="alert"
                    className="text-xs font-medium text-danger"
                  >
                    {emailError}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                variant="outline"
                size="lg"
                className="w-full"
                disabled={isBusy}
              >
                {isEmailSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Enviando...
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    Enviar link de acesso
                  </>
                )}
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-4">
              <Alert variant="success" title="Verifique seu e-mail">
                <p>
                  Enviamos um link de acesso e um código para{' '}
                  <span className="font-semibold">{sentEmail}</span>. Abra o link no seu e-mail ou
                  digite o código recebido abaixo.
                </p>
              </Alert>

              <form
                noValidate
                onSubmit={(event) => void handleOtpSubmit(event)}
                className="flex flex-col gap-3"
              >
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="login-otp" className="text-sm font-medium text-ink">
                    Código de verificação
                  </label>
                  <Input
                    id="login-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={10}
                    placeholder="Digite o código recebido"
                    value={otpCode}
                    disabled={isBusy}
                    aria-invalid={Boolean(otpError)}
                    aria-describedby={otpError ? 'login-otp-error' : undefined}
                    onChange={(event) => {
                      setOtpCode(event.target.value);
                      if (otpError) {
                        setOtpError(null);
                      }
                    }}
                  />
                  {otpError ? (
                    <p
                      id="login-otp-error"
                      role="alert"
                      className="text-xs font-medium text-danger"
                    >
                      {otpError}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={isBusy}
                >
                  {isOtpSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Confirmando...
                    </>
                  ) : (
                    'Confirmar código'
                  )}
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => {
                    void handleResendEmail();
                  }}
                >
                  Reenviar e-mail
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={handleChangeEmail}
                >
                  Alterar e-mail
                </Button>
              </div>
            </div>
          )}

          <p className="text-center text-xs leading-relaxed text-muted">
            Sem senhas para lembrar. No primeiro acesso, sua conta de membro é criada
            automaticamente.
          </p>

          <div className="text-center">
            <Link
              to="/privacy"
              className="text-xs text-muted underline underline-offset-4 hover:text-ink"
            >
              Política de Privacidade
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
