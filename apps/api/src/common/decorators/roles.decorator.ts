import { SetMetadata } from '@nestjs/common';
import type { ChurchRole } from '@comuniva/shared';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: ChurchRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
