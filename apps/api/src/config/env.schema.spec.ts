import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  const baseEnv = {
    DATABASE_URL: 'postgresql://postgres:pass@localhost:6543/postgres',
    DIRECT_URL: 'postgresql://postgres:pass@localhost:5432/postgres',
    SUPABASE_URL: 'https://demo.supabase.co',
  };

  it('parses valid environment variables with sensible defaults', () => {
    const parsed = validateEnv(baseEnv);

    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.PORT).toBe(3000);
    expect(parsed.CORS_ORIGINS).toEqual(['http://localhost:5173']);
    expect(parsed.ENABLE_SWAGGER).toBe(true);
    expect(parsed.SUPABASE_JWKS_URL).toBe('https://demo.supabase.co/auth/v1/.well-known/jwks.json');
    expect(parsed.DEFAULT_CHURCH_SLUG).toBe('igreja-local');
    expect(parsed.DEFAULT_CHURCH_TIMEZONE).toBe('America/Sao_Paulo');
  });

  it('splits comma-separated CORS_ORIGINS and parses ENABLE_SWAGGER=false', () => {
    const parsed = validateEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ORIGINS: 'https://app.comuniva.org, https://admin.comuniva.org',
      ENABLE_SWAGGER: 'false',
      SUPABASE_JWKS_URL: 'https://custom.auth.local/jwks.json',
    });

    expect(parsed.PORT).toBe(8080);
    expect(parsed.CORS_ORIGINS).toEqual(['https://app.comuniva.org', 'https://admin.comuniva.org']);
    expect(parsed.ENABLE_SWAGGER).toBe(false);
    expect(parsed.SUPABASE_JWKS_URL).toBe('https://custom.auth.local/jwks.json');
  });

  it('defaults ENABLE_SWAGGER to false in production unless explicitly enabled', () => {
    const defaultProd = validateEnv({
      ...baseEnv,
      NODE_ENV: 'production',
    });
    expect(defaultProd.ENABLE_SWAGGER).toBe(false);

    const explicitProd = validateEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      ENABLE_SWAGGER: 'true',
    });
    expect(explicitProd.ENABLE_SWAGGER).toBe(true);
  });

  it('normalizes diacritics and casing in DEFAULT_CHURCH_SLUG', () => {
    const parsed = validateEnv({
      ...baseEnv,
      DEFAULT_CHURCH_SLUG: '  Igreja-Missionária-de-Paranavaí  ',
    });

    expect(parsed.DEFAULT_CHURCH_SLUG).toBe('igreja-missionaria-de-paranavai');
  });

  it('throws a clear error when required DATABASE_URL or SUPABASE_URL is missing', () => {
    expect(() => validateEnv({ SUPABASE_URL: 'https://demo.supabase.co' })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ DATABASE_URL: baseEnv.DATABASE_URL })).toThrow(/SUPABASE_URL/);
  });

  it('throws when SUPABASE_URL is not a valid URL', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        SUPABASE_URL: 'not-a-url',
      }),
    ).toThrow(/SUPABASE_URL/);
  });
});
