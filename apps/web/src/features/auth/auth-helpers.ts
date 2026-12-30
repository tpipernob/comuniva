import { APP_BRAND, ChurchRole, ErrorCode } from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const CHURCH_ROLE_LABELS: Record<ChurchRole, string> = {
  [ChurchRole.ADMIN]: 'Administrador',
  [ChurchRole.MEMBER]: 'Membro',
};

export interface AuthErrorInfo {
  code: ErrorCode;
  title: string;
  description: string;
  message: string;
}

export function mapApiAuthError(error: unknown): AuthErrorInfo {
  if (error instanceof ApiClientError) {
    if (error.code === ErrorCode.USER_INACTIVE) {
      return {
        code: ErrorCode.USER_INACTIVE,
        title: 'Conta desativada',
        description:
          `Sua conta no ${APP_BRAND.name} está desativada no momento. Fale com um líder ou administrador da sua igreja para reativar o acesso ou entre com outra conta.`,
        message: error.message,
      };
    }

    if (error.code === ErrorCode.EMAIL_NOT_VERIFIED) {
      return {
        code: ErrorCode.EMAIL_NOT_VERIFIED,
        title: 'E-mail ainda não verificado',
        description:
          `Confirme o seu endereço de e-mail antes de acessar o ${APP_BRAND.name}. Verifique sua caixa de entrada (ou spam) ou entre com outra conta.`,
        message: error.message,
      };
    }

    return {
      code: error.code,
      title: 'Não foi possível carregar sua sessão',
      description: error.message,
      message: error.message,
    };
  }

  return {
    code: ErrorCode.INTERNAL_ERROR,
    title: 'Não foi possível carregar sua sessão',
    description: 'Verifique sua conexão e tente novamente.',
    message: 'Verifique sua conexão e tente novamente.',
  };
}

export function mapSupabaseAuthError(error: { message?: string; status?: number }): string {
  const message = (error.message ?? '').toLowerCase();

  if (message.includes('rate limit') || error.status === 429) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
  }
  if (
    message.includes('otp') ||
    message.includes('token has expired') ||
    message.includes('invalid')
  ) {
    return 'Código inválido ou expirado. Confira o código ou solicite um novo e-mail.';
  }
  if (message.includes('access_denied') || message.includes('cancel')) {
    return 'O acesso foi cancelado antes da conclusão. Tente novamente quando quiser.';
  }
  if (message.includes('provider') || message.includes('oauth')) {
    return 'Não foi possível iniciar o login agora. Tente novamente ou use seu e-mail.';
  }
  if (message.includes('network') || message.includes('fetch')) {
    return 'Falha de conexão ao autenticar. Verifique sua internet e tente novamente.';
  }

  return 'Não foi possível concluir a autenticação. Tente novamente em instantes.';
}

const POST_AUTH_REDIRECT_KEY = 'comuniva:post-auth-redirect';

export function sanitizeRedirectPath(path: unknown): string {
  if (typeof path !== 'string') {
    return '/';
  }
  if (!path.startsWith('/') || path.startsWith('//')) {
    return '/';
  }
  if (path === '/login' || path.startsWith('/login?') || path.startsWith('/auth/callback')) {
    return '/';
  }
  return path;
}

export function savePostAuthRedirect(path: unknown): void {
  if (typeof window === 'undefined') {
    return;
  }
  const sanitized = sanitizeRedirectPath(path);
  try {
    if (sanitized === '/') {
      window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
    } else {
      window.sessionStorage.setItem(POST_AUTH_REDIRECT_KEY, sanitized);
    }
  } catch {
    // Ignore storage unavailability (e.g., restricted private mode)
  }
}

export function peekPostAuthRedirect(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(POST_AUTH_REDIRECT_KEY);
    if (!raw) {
      return null;
    }
    const sanitized = sanitizeRedirectPath(raw);
    return sanitized === '/' ? null : sanitized;
  } catch {
    return null;
  }
}

export function consumePostAuthRedirect(): string | null {
  const value = peekPostAuthRedirect();
  clearPostAuthRedirect();
  return value;
}

export function clearPostAuthRedirect(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
  } catch {
    // Ignore storage unavailability
  }
}

export function isKidsCheckinRedirectPath(path: string | null | undefined): boolean {
  if (!path) {
    return false;
  }
  const sanitized = sanitizeRedirectPath(path);
  return (
    sanitized === '/checkin' ||
    sanitized.startsWith('/checkin/') ||
    sanitized.startsWith('/checkin?')
  );
}

export function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  const first = parts[0];
  if (!first) {
    return 'U';
  }
  const last = parts.length > 1 ? parts[parts.length - 1] : undefined;
  const firstChar = first.charAt(0).toUpperCase();
  const lastChar = last ? last.charAt(0).toUpperCase() : '';
  return `${firstChar}${lastChar}`;
}
