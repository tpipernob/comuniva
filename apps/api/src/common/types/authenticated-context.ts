import type { ChurchRole } from '@comuniva/shared';
import type { Request } from 'express';

export interface AuthenticatedContext {
  userId: string;
  authUserId: string;
  email: string;
  churchId: string;
  role: ChurchRole;
  userProfile?: {
    name: string;
    avatarUrl: string | null;
  };
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedContext;
}
