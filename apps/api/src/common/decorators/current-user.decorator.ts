import { createParamDecorator, ExecutionContext, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@comuniva/shared';
import { AppException } from '../errors/app.exception';
import type { AuthenticatedContext, AuthenticatedRequest } from '../types/authenticated-context';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedContext => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Contexto de usuário autenticado não encontrado.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    return request.user;
  },
);
