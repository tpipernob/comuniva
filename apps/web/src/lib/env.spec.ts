import { describe, expect, it } from 'vitest';
import { parseWebEnv, resolvePublicAppOrigin } from './env';

describe('parseWebEnv', () => {
  const validEnv = {
    VITE_API_URL: 'http://localhost:3000/api/v1/',
    VITE_SUPABASE_URL: 'https://demo.supabase.co/',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_key_123',
  };

  it('parses valid public web environment variables and strips trailing slashes', () => {
    const parsed = parseWebEnv(validEnv);

    expect(parsed).toEqual({
      VITE_API_URL: 'http://localhost:3000/api/v1',
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_key_123',
      VITE_PUBLIC_URL: undefined,
    });
  });

  it('accepts optional VITE_PUBLIC_URL and normalizes empty strings to undefined', () => {
    expect(parseWebEnv({ ...validEnv, VITE_PUBLIC_URL: '' }).VITE_PUBLIC_URL).toBeUndefined();
    expect(
      parseWebEnv({ ...validEnv, VITE_PUBLIC_URL: 'https://comunar.com.br/' }).VITE_PUBLIC_URL,
    ).toBe('https://comunar.com.br');
    expect(() => parseWebEnv({ ...validEnv, VITE_PUBLIC_URL: 'ftp://comunar.com.br' })).toThrow(
      /VITE_PUBLIC_URL/,
    );
  });

  it('throws a clear error when required env vars are missing or malformed', () => {
    expect(() =>
      parseWebEnv({
        VITE_API_URL: 'not-a-url',
        VITE_SUPABASE_URL: validEnv.VITE_SUPABASE_URL,
        VITE_SUPABASE_PUBLISHABLE_KEY: validEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
      }),
    ).toThrow(/VITE_API_URL/);

    expect(() =>
      parseWebEnv({
        VITE_API_URL: validEnv.VITE_API_URL,
        VITE_SUPABASE_URL: validEnv.VITE_SUPABASE_URL,
      }),
    ).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/);
  });

  it('rejects secret/service_role keys from being configured in browser env', () => {
    expect(() =>
      parseWebEnv({
        ...validEnv,
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_never_expose_this',
      }),
    ).toThrow(/pública/i);
  });
});

describe('resolvePublicAppOrigin', () => {
  it('prefers configured public URL origin over fallback and window origin', () => {
    expect(resolvePublicAppOrigin('https://comunar.com.br/app/', 'https://fallback.app')).toBe(
      'https://comunar.com.br',
    );
  });

  it('falls back gracefully when public URL is missing or invalid', () => {
    expect(resolvePublicAppOrigin('', 'https://comuniva.vercel.app/')).toBe(
      'https://comuniva.vercel.app',
    );
    expect(resolvePublicAppOrigin('not-a-url', 'https://comuniva.vercel.app')).toBe(
      'https://comuniva.vercel.app',
    );
  });
});
