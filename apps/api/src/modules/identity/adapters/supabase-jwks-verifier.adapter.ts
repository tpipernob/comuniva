import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode, normalizeEmail } from '@comuniva/shared';
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { AppException } from '../../../common/errors/app.exception';
import type { EnvConfig } from '../../../config/env.schema';
import type { AuthTokenVerifier, VerifiedAuthToken } from '../ports/auth-token-verifier.port';

export const JWKS_VERIFIER_KEY_OVERRIDE = Symbol('JWKS_VERIFIER_KEY_OVERRIDE');

@Injectable()
export class SupabaseJwksVerifierAdapter implements AuthTokenVerifier {
  private readonly issuer: string;
  private readonly getKey: JWTVerifyGetKey;

  constructor(
    configService: ConfigService<EnvConfig, true>,
    @Optional() @Inject(JWKS_VERIFIER_KEY_OVERRIDE) jwksOverride?: JWTVerifyGetKey,
  ) {
    const supabaseUrl = configService.get('SUPABASE_URL', { infer: true });
    const jwksUrl = configService.get('SUPABASE_JWKS_URL', { infer: true });
    this.issuer = `${supabaseUrl}/auth/v1`;
    this.getKey = jwksOverride ?? createRemoteJWKSet(new URL(jwksUrl));
  }

  async verify(rawToken: string): Promise<VerifiedAuthToken> {
    let payload: JWTPayload;
    try {
      const result = await jwtVerify(rawToken, this.getKey, {
        issuer: this.issuer,
        audience: 'authenticated',
      });
      payload = result.payload;
    } catch {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Token de autenticação inválido ou expirado.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const rawEmail = typeof payload.email === 'string' ? payload.email : '';
    const email = normalizeEmail(rawEmail);

    if (!subject || !email) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Token de autenticação sem identificador ou e-mail.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const metadata = this.extractRecord(payload.user_metadata);
    const emailVerified = this.extractEmailVerified(payload, metadata);
    const name = this.extractOptionalName(metadata);
    const avatarUrl = this.extractOptionalHttpUrl(metadata?.avatar_url ?? metadata?.picture);

    return {
      subject,
      email,
      emailVerified,
      ...(name ? { name } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
    };
  }

  private extractRecord(value: unknown): Record<string, unknown> | undefined {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    return undefined;
  }

  private extractEmailVerified(
    payload: JWTPayload,
    metadata: Record<string, unknown> | undefined,
  ): boolean {
    // Top-level claim takes precedence; never trust user_metadata if top-level explicitly states false.
    if (typeof payload.email_verified === 'boolean') {
      return payload.email_verified;
    }
    return metadata?.email_verified === true;
  }

  private extractOptionalName(metadata: Record<string, unknown> | undefined): string | undefined {
    const candidate = metadata?.full_name ?? metadata?.name;
    if (typeof candidate !== 'string') {
      return undefined;
    }
    const trimmed = candidate.trim().slice(0, 120);
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private extractOptionalHttpUrl(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
    } catch {
      return undefined;
    }
  }
}
