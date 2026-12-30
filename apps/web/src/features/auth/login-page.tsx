import { APP_BRAND, normalizeEmail } from '@comuniva/shared';
import { Loader2, Mail } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { BrandMark } from '@/components/ui/brand-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from './auth-context';
import {
  consumePostAuthRedirect,
  isKidsCheckinRedirectPath,
  peekPostAuthRedirect,
  sanitizeRedirectPath,
  savePostAuthRedirect,
} from './auth-helpers';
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

function MicrosoftIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" fill="currentColor" />
      <rect x="13" y="3" width="8" height="8" fill="currentColor" />
      <rect x="3" y="13" width="8" height="8" fill="currentColor" />
      <rect x="13" y="13" width="8" height="8" fill="currentColor" />
    </svg>
  );
}

export function LoginPage() {
  const { status, signInWithGoogle, signInWithMicrosoft, sendMagicLinkOrOtp, verifyEmailOtp } =
    useAuth();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isMicrosoftSubmitting, setIsMicrosoftSubmitting] = useState(false);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isOtpSubmitting, setIsOtpSubmitting] = useState(false);
  const resolvedAuthRedirectRef = useRef<string | null>(null);

  const redirectState = location.state as { from?: unknown } | null;
  const stateFrom = redirectState?.from;

  useEffect(() => {
    if (stateFrom) {
      savePostAuthRedirect(stateFrom);
    }
  }, [stateFrom]);

  const pendingRedirectTarget = sanitizeRedirectPath(stateFrom ?? peekPostAuthRedirect());
  const isCheckinArrival = isKidsCheckinRedirectPath(pendingRedirectTarget);

  if (status === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (status === 'authenticated') {
    if (resolvedAuthRedirectRef.current === null) {
      const saved = consumePostAuthRedirect();
      resolvedAuthRedirectRef.current = sanitizeRedirectPath(stateFrom ?? saved);
    }
    return <Navigate to={resolvedAuthRedirectRef.current} replace />;
  }

  if (status === 'blocked') {
    return <AuthBlockedCard />;
  }

  if (status === 'error') {
    return <AuthErrorCard />;
  }

  const isBusy =
    isGoogleSubmitting || isMicrosoftSubmitting || isEmailSubmitting || isOtpSubmitting;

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

  async function handleMicrosoftLogin() {
    setActionError(null);
    setIsMicrosoftSubmitting(true);
    try {
      await signInWithMicrosoft();
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar o login com a Microsoft. Tente novamente.',
      );
      setIsMicrosoftSubmitting(false);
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
    <main className="flex min-h-dvh flex-col bg-bg px-6 py-8">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-7">
        <div className="flex flex-col gap-3.5">
          <BrandMark size="lg" />
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.02em] text-ink">
              {APP_BRAND.name}
            </h1>
            <p className="text-[15px] leading-relaxed text-muted">
              Entre para acessar a área da sua igreja
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-5">
          {isCheckinArrival ? (
            <Alert variant="neutral" title="Check-in do Ministério Infantil">
              <p>Entre com sua conta para continuar direto para o check-in.</p>
            </Alert>
          ) : null}

          {actionError ? (
            <Alert variant="danger" title="Não foi possível entrar">
              <p>{actionError}</p>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2.5">
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              disabled={isBusy}
              onClick={() => {
                void handleGoogleLogin();
              }}
            >
              {isGoogleSubmitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Conectando com o Google...
                </>
              ) : (
                <>
                  <GoogleIcon />
                  Entrar com Google
                </>
              )}
            </Button>

            <Button
              variant="outline"
              size="lg"
              className="w-full"
              disabled={isBusy}
              onClick={() => {
                void handleMicrosoftLogin();
              }}
            >
              {isMicrosoftSubmitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Conectando com a Microsoft...
                </>
              ) : (
                <>
                  <MicrosoftIcon />
                  Entrar com Microsoft
                </>
              )}
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="shrink-0 text-xs font-medium text-muted">ou entre por e-mail</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          {!sentEmail ? (
            <form
              noValidate
              onSubmit={(event) => void handleEmailSubmit(event)}
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-email" className="text-[13px] font-semibold text-ink">
                  E-mail
                </label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  spellCheck={false}
                  placeholder="voce@igreja.com.br"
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
                variant="primary"
                size="lg"
                className="w-full"
                disabled={isBusy}
              >
                {isEmailSubmitting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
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
                  <label htmlFor="login-otp" className="text-[13px] font-semibold text-ink">
                    Código de verificação
                  </label>
                  <Input
                    id="login-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    spellCheck={false}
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
                      <Loader2
                        className="h-4 w-4 animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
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
            Sem senhas para lembrar. No primeiro acesso, você recebe um link mágico ou código de 6 a
            10 dígitos.
          </p>
        </div>
      </div>

      <footer className="mt-6 text-center">
        <Link
          to="/privacy"
          className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
        >
          Política de Privacidade
        </Link>
      </footer>
    </main>
  );
}
