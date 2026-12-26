import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { SupabaseJwksVerifierAdapter } from './adapters/supabase-jwks-verifier.adapter';
import { AuthController } from './auth.controller';
import { ChurchesController } from './churches.controller';
import { HealthController } from './health.controller';
import { IdentityService } from './identity.service';
import { AUTH_TOKEN_VERIFIER, IDENTITY_CONTEXT_RESOLVER } from './ports/auth-token-verifier.port';
import { UsersAccessService } from './users-access.service';
import { UsersController } from './users.controller';

@Module({
  controllers: [HealthController, AuthController, ChurchesController, UsersController],
  providers: [
    SupabaseJwksVerifierAdapter,
    IdentityService,
    UsersAccessService,
    {
      provide: AUTH_TOKEN_VERIFIER,
      useExisting: SupabaseJwksVerifierAdapter,
    },
    {
      provide: IDENTITY_CONTEXT_RESOLVER,
      useExisting: IdentityService,
    },
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    AUTH_TOKEN_VERIFIER,
    IDENTITY_CONTEXT_RESOLVER,
    IdentityService,
    UsersAccessService,
    JwtAuthGuard,
    RolesGuard,
  ],
})
export class IdentityModule {}
