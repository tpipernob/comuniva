import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChurchRole, ErrorCode } from '@comuniva/shared';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AppException } from '../errors/app.exception';
import type { AuthenticatedRequest } from '../types/authenticated-context';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<ChurchRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Usuário não autenticado.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (!requiredRoles.includes(request.user.role)) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Você não possui permissão para realizar esta ação.',
        HttpStatus.FORBIDDEN,
      );
    }

    return true;
  }
}
