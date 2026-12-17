import { z } from 'zod';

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

let cachedEnv: WebEnv | null = null;

export function getWebEnv(): WebEnv {
  if (!cachedEnv) {
    cachedEnv = parseWebEnv(import.meta.env);
  }
  return cachedEnv;
}
