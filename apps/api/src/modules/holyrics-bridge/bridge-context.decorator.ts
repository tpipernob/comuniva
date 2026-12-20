import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface AuthenticatedBridgeContext {
  id: string;
  churchId: string;
  name: string;
}

export interface BridgeAuthenticatedRequest extends Request {
  bridge: AuthenticatedBridgeContext;
}

export const CurrentBridge = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedBridgeContext => {
    const request = ctx.switchToHttp().getRequest<BridgeAuthenticatedRequest>();
    return request.bridge;
  },
);
