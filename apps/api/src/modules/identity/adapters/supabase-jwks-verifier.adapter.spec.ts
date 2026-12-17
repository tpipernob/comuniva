import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@comuniva/shared';
import {
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWTVerifyGetKey,
  type KeyLike,
} from 'jose';
import { AppException } from '../../../common/errors/app.exception';
import type { EnvConfig } from '../../../config/env.schema';
import { SupabaseJwksVerifierAdapter } from './supabase-jwks-verifier.adapter';

const SUPABASE_URL = 'https://demo.supabase.co';
const ISSUER = `${SUPABASE_URL}/auth/v1`;

function createMockConfigService(): ConfigService<EnvConfig, true> {
  return {
    get: jest.fn((key: keyof EnvConfig) => {
      if (key === 'SUPABASE_URL') return SUPABASE_URL;
      if (key === 'SUPABASE_JWKS_URL') return `${ISSUER}/.well-known/jwks.json`;
      return undefined;
    }),
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('SupabaseJwksVerifierAdapter', () => {
  let privateKey: KeyLike;
  let jwks: JWTVerifyGetKey;
  let adapter: SupabaseJwksVerifierAdapter;

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256');
    privateKey = pair.privateKey;
    const publicJwk = await exportJWK(pair.publicKey);
    publicJwk.kid = 'test-key-1';
    publicJwk.alg = 'ES256';
    publicJwk.use = 'sig';

    jwks = createLocalJWKSet({ keys: [publicJwk] });
    adapter = new SupabaseJwksVerifierAdapter(createMockConfigService(), jwks);
  });

  async function signToken(
    claims: Record<string, unknown>,
    options: {
      issuer?: string;
      audience?: string;
      expiresIn?: string;
      key?: KeyLike;
      kid?: string;
    } = {},
  ): Promise<string> {
    const builder = new SignJWT(claims)
      .setProtectedHeader({ alg: 'ES256', kid: options.kid ?? 'test-key-1' })
      .setIssuedAt()
      .setIssuer(options.issuer ?? ISSUER)
      .setAudience(options.audience ?? 'authenticated')
      .setExpirationTime(options.expiresIn ?? '1h');

    return builder.sign(options.key ?? privateKey);
  }

  it('verifies a valid token with top-level email_verified and normalizes email', async () => {
    const token = await signToken({
      sub: 'auth-user-123',
      email: '  Leader@Gmail.COM ',
      email_verified: true,
      user_metadata: {
        full_name: 'Maria Clara',
        avatar_url: 'https://lh3.googleusercontent.com/avatar.png',
        role: 'ADMIN',
      },
    });

    const verified = await adapter.verify(token);

    expect(verified).toEqual({
      subject: 'auth-user-123',
      email: 'leader@gmail.com',
      emailVerified: true,
      name: 'Maria Clara',
      avatarUrl: 'https://lh3.googleusercontent.com/avatar.png',
    });
  });

  it('reads email_verified fallback from user_metadata when top-level claim is absent', async () => {
    const token = await signToken({
      sub: 'auth-user-456',
      email: 'member@gmail.com',
      user_metadata: {
        email_verified: true,
        name: 'Pedro Alves',
      },
    });

    const verified = await adapter.verify(token);

    expect(verified.emailVerified).toBe(true);
    expect(verified.name).toBe('Pedro Alves');
  });

  it('returns emailVerified=false when email_verified is false or omitted', async () => {
    const falseToken = await signToken({
      sub: 'auth-user-789',
      email: 'unverified@gmail.com',
      email_verified: false,
      user_metadata: { email_verified: true },
    });
    const omittedToken = await signToken({
      sub: 'auth-user-790',
      email: 'omitted@gmail.com',
    });

    expect((await adapter.verify(falseToken)).emailVerified).toBe(false);
    expect((await adapter.verify(omittedToken)).emailVerified).toBe(false);
  });

  it('ignores invalid avatar_url without failing token verification', async () => {
    const token = await signToken({
      sub: 'auth-user-999',
      email: 'user@gmail.com',
      email_verified: true,
      user_metadata: {
        avatar_url: 'not-a-valid-url',
      },
    });

    const verified = await adapter.verify(token);

    expect(verified.avatarUrl).toBeUndefined();
  });

  it('rejects expired JWT with 401 UNAUTHORIZED', async () => {
    const token = await signToken(
      { sub: 'auth-user-1', email: 'a@b.com', email_verified: true },
      { expiresIn: '-10s' },
    );

    await expect(adapter.verify(token)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(adapter.verify(token)).rejects.toBeInstanceOf(AppException);
  });

  it('rejects JWT signed with an unknown key with 401 UNAUTHORIZED', async () => {
    const otherPair = await generateKeyPair('ES256');
    const token = await signToken(
      { sub: 'auth-user-1', email: 'a@b.com', email_verified: true },
      { key: otherPair.privateKey },
    );

    try {
      await adapter.verify(token);
      fail('Expected adapter.verify to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).getStatus()).toBe(HttpStatus.UNAUTHORIZED);
      expect((error as AppException).code).toBe(ErrorCode.UNAUTHORIZED);
    }
  });

  it('rejects malformed token, wrong issuer, or wrong audience with 401 UNAUTHORIZED', async () => {
    const wrongIssuer = await signToken(
      { sub: 'auth-user-1', email: 'a@b.com', email_verified: true },
      { issuer: 'https://evil.example.com/auth/v1' },
    );
    const wrongAudience = await signToken(
      { sub: 'auth-user-1', email: 'a@b.com', email_verified: true },
      { audience: 'anon' },
    );

    await expect(adapter.verify('not.a.jwt')).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(adapter.verify(wrongIssuer)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(adapter.verify(wrongAudience)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });

  it('rejects token missing sub or email claim with 401 UNAUTHORIZED', async () => {
    const missingSub = await signToken({ email: 'a@b.com', email_verified: true });
    const missingEmail = await signToken({ sub: 'auth-user-1', email_verified: true });

    await expect(adapter.verify(missingSub)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(adapter.verify(missingEmail)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });
});
