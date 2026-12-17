import { createParamDecorator, ExecutionContext, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@comuniva/shared';
import { AppException } from '../errors/app.exception';
import type { AuthenticatedRequest } from '../types/authenticated-context';

export const ChurchId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.user) {
    throw new AppException(
      ErrorCode.UNAUTHORIZED,
      'Contexto de igreja não encontrado.',
      HttpStatus.UNAUTHORIZED,
    );
  }
  return request.user.churchId;
});
