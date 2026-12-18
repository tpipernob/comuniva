import { z } from 'zod';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    ENABLE_SWAGGER: z.string().optional(),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória.'),
    DIRECT_URL: z.string().min(1, 'DIRECT_URL é obrigatória.').optional(),
    SUPABASE_URL: z.string().url('SUPABASE_URL deve ser uma URL válida.'),
    SUPABASE_JWKS_URL: z.string().url('SUPABASE_JWKS_URL deve ser uma URL válida.').optional(),
    DEFAULT_CHURCH_NAME: z.string().trim().min(2).max(120).default('Igreja Local'),
    DEFAULT_CHURCH_SLUG: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .default('igreja-local')
      .transform((value) =>
        value
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase(),
      ),
    DEFAULT_CHURCH_TIMEZONE: z.string().trim().min(1).max(64).default('America/Sao_Paulo'),
    SEED_ADMIN_EMAIL: z.string().email().optional(),
    SEED_ADMIN_NAME: z.string().trim().min(1).max(120).default('Administrador'),
  })
  .transform((env) => {
    const normalizedSupabaseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
    return {
      ...env,
      ENABLE_SWAGGER:
        env.ENABLE_SWAGGER === undefined
          ? env.NODE_ENV !== 'production'
          : env.ENABLE_SWAGGER.toLowerCase() === 'true',
      DIRECT_URL: env.DIRECT_URL ?? env.DATABASE_URL,
      SUPABASE_URL: normalizedSupabaseUrl,
      SUPABASE_JWKS_URL:
        env.SUPABASE_JWKS_URL ?? `${normalizedSupabaseUrl}/auth/v1/.well-known/jwks.json`,
    };
  });

export type EnvConfig = z.infer<typeof EnvSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): EnvConfig {
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}
