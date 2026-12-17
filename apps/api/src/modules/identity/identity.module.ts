import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { SupabaseJwksVerifierAdapter } from './adapters/supabase-jwks-verifier.adapter';
import { HealthController } from './health.controller';
import { AUTH_TOKEN_VERIFIER } from './ports/auth-token-verifier.port';

@Module({
  controllers: [HealthController],
  providers: [
    SupabaseJwksVerifierAdapter,
    {
      provide: AUTH_TOKEN_VERIFIER,
      useExisting: SupabaseJwksVerifierAdapter,
    },
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [AUTH_TOKEN_VERIFIER, JwtAuthGuard, RolesGuard],
})
export class IdentityModule {}
