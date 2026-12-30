import { z } from 'zod';

const optionalPublicUrlSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .url('VITE_PUBLIC_URL deve ser uma URL válida.')
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    }, 'VITE_PUBLIC_URL deve usar http:// ou https://.')
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
);

const WebEnvSchema = z.object({
  VITE_API_URL: z
    .string()
    .url('VITE_API_URL deve ser uma URL válida.')
    .transform((url) => url.replace(/\/+$/, '')),
  VITE_SUPABASE_URL: z
    .string()
    .url('VITE_SUPABASE_URL deve ser uma URL válida.')
    .transform((url) => url.replace(/\/+$/, '')),
  VITE_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .trim()
    .min(1, 'VITE_SUPABASE_PUBLISHABLE_KEY é obrigatória.')
    .refine(
      (key) => !key.startsWith('sb_secret_'),
      'Use apenas a chave pública (publishable/anon) no navegador, nunca a chave secreta.',
    ),
  VITE_PUBLIC_URL: optionalPublicUrlSchema,
});

export type WebEnv = z.infer<typeof WebEnvSchema>;

export function parseWebEnv(rawEnv: Record<string, unknown>): WebEnv {
  const result = WebEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid web environment configuration: ${issues}`);
  }
  return result.data;
}

export function resolvePublicAppOrigin(
  rawPublicUrl?: string | null,
  fallbackOrigin?: string,
): string {
  const trimmed = typeof rawPublicUrl === 'string' ? rawPublicUrl.trim() : '';
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed optional override and fall back below.
    }
  }
  if (fallbackOrigin) {
    return fallbackOrigin.replace(/\/+$/, '');
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
}

export function getPublicAppOrigin(fallbackOrigin?: string): string {
  const rawPublicUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_PUBLIC_URL as string | undefined)
      : undefined;
  return resolvePublicAppOrigin(rawPublicUrl, fallbackOrigin);
}

let cachedEnv: WebEnv | null = null;

export function getWebEnv(): WebEnv {
  if (!cachedEnv) {
    cachedEnv = parseWebEnv(import.meta.env);
  }
  return cachedEnv;
}
