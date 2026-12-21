import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '@comuniva/shared';
import {
  AUTH_TOKEN_VERIFIER,
  IDENTITY_CONTEXT_RESOLVER,
  type AuthTokenVerifier,
  type IdentityContextResolver,
} from '../../modules/identity/ports/auth-token-verifier.port';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AppException } from '../errors/app.exception';
import type { AuthenticatedRequest } from '../types/authenticated-context';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH_TOKEN_VERIFIER) private readonly tokenVerifier: AuthTokenVerifier,
    @Optional()
    @Inject(IDENTITY_CONTEXT_RESOLVER)
    private readonly contextResolver?: IdentityContextResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawToken = this.extractBearerToken(request.headers.authorization);
    const verified = await this.tokenVerifier.verify(rawToken);

    if (!verified.emailVerified) {
      throw new AppException(
        ErrorCode.EMAIL_NOT_VERIFIED,
        'Seu e-mail ainda não foi verificado.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (!this.contextResolver) {
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        'Resolvedor de identidade não configurado.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    request.user = await this.contextResolver.resolveFromVerifiedToken(verified);
    return true;
  }

  private extractBearerToken(authorizationHeader: string | undefined): string {
    if (!authorizationHeader) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Cabeçalho Authorization ausente.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const [scheme, token] = authorizationHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Token Bearer ausente ou malformado.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    return token.trim();
  }
}
