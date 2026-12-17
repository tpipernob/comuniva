import { describe, expect, it } from 'vitest';
import { parseWebEnv } from './env';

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
    });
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
