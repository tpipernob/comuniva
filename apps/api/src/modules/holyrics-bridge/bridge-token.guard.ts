import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { BRIDGE_TOKEN_PREFIX, ErrorCode } from '@comuniva/shared';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { BridgeAuthenticatedRequest } from './bridge-context.decorator';

@Injectable()
export class BridgeTokenGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<BridgeAuthenticatedRequest>();
    const rawHeader = request.headers['x-bridge-token'];
    const rawToken = typeof rawHeader === 'string' ? rawHeader.trim() : '';

    if (!rawToken || !rawToken.startsWith(BRIDGE_TOKEN_PREFIX) || rawToken.length < 16) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Token de ponte ausente ou inválido.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const bridge = await this.prisma.holyricsBridge.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        churchId: true,
        name: true,
        tokenHash: true,
        isActive: true,
      },
    });

    if (!bridge) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Token de ponte inválido ou revogado.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const expectedBuf = Buffer.from(bridge.tokenHash, 'hex');
    const actualBuf = Buffer.from(tokenHash, 'hex');
    if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Token de ponte inválido ou revogado.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (!bridge.isActive) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Ponte revogada ou desativada.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    request.bridge = {
      id: bridge.id,
      churchId: bridge.churchId,
      name: bridge.name,
    };

    return true;
  }
}
