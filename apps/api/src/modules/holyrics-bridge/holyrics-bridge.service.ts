import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  BRIDGE_DEFAULT_POLL_INTERVAL_MS,
  BRIDGE_TEST_ALERT_TTL_SECONDS,
  BRIDGE_TOKEN_DISPLAY_PREFIX_LENGTH,
  BRIDGE_TOKEN_PREFIX,
  ChurchRole,
  ErrorCode,
  HolyricsBridgeAlertKind,
  HolyricsBridgeConnectionState,
  HolyricsTargetStatus,
  HolyricsTestAlertStatus,
  computeBridgeConnectionState,
  type BridgeAckInput,
  type BridgeAckResponseDto,
  type BridgePollAlertItemDto,
  type BridgePollInput,
  type BridgePollResponseDto,
  type CreateBridgeTestAlertInput,
  type CreateHolyricsBridgeInput,
  type HolyricsBridgeDto,
  type HolyricsBridgeStatusItemDto,
  type HolyricsBridgeStatusResponseDto,
  type HolyricsBridgeTestAlertDto,
  type HolyricsBridgeWithTokenDto,
  type HolyricsBridgesListResponseDto,
  type UpdateHolyricsBridgeInput,
} from '@comuniva/shared';
import {
  type HolyricsBridge,
  type HolyricsBridgeTestAlert,
  HolyricsTargetStatus as PrismaHolyricsTargetStatus,
  HolyricsTestAlertStatus as PrismaHolyricsTestAlertStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { KidsCheckinService } from '../kids-checkin/kids-checkin.service';
import type { AuthenticatedBridgeContext } from './bridge-context.decorator';

export interface GeneratedBridgeToken {
  plainToken: string;
  tokenPrefix: string;
  tokenHash: string;
}

export function generateBridgeToken(): GeneratedBridgeToken {
  const plainToken = `${BRIDGE_TOKEN_PREFIX}${randomBytes(24).toString('base64url')}`;
  const tokenPrefix = plainToken.slice(0, BRIDGE_TOKEN_DISPLAY_PREFIX_LENGTH);
  const tokenHash = createHash('sha256').update(plainToken).digest('hex');
  return { plainToken, tokenPrefix, tokenHash };
}

@Injectable()
export class HolyricsBridgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kidsCheckinService: KidsCheckinService,
  ) {}

  async getStatus(actor: AuthenticatedContext): Promise<HolyricsBridgeStatusResponseDto> {
    if (actor.role !== ChurchRole.ADMIN) {
      const access = await this.kidsCheckinService.resolveActorAccess(actor, {
        includeTeamRole: false,
      });
      if (!access.canOperateKids && !access.canViewAlerts) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          'Acesso restrito à equipe do Ministério Infantil ou mídia.',
          HttpStatus.FORBIDDEN,
        );
      }
    }

    const now = new Date();
    const activeBridges = await this.prisma.holyricsBridge.findMany({
      where: {
        churchId: actor.churchId,
        isActive: true,
      },
      orderBy: [{ name: 'asc' }],
    });

    const items: HolyricsBridgeStatusItemDto[] = activeBridges.map((bridge) => ({
      id: bridge.id,
      name: bridge.name,
      connectionState: computeBridgeConnectionState(
        {
          isActive: bridge.isActive,
          lastSeenAt: bridge.lastSeenAt,
          lastHolyricsStatus: HolyricsTargetStatus[bridge.lastHolyricsStatus],
        },
        now,
      ),
      lastSeenAt: bridge.lastSeenAt ? bridge.lastSeenAt.toISOString() : null,
      lastHolyricsStatus: HolyricsTargetStatus[bridge.lastHolyricsStatus],
      lastErrorMessage: bridge.lastErrorMessage,
      agentVersion: bridge.agentVersion,
    }));

    const onlineCount = items.filter(
      (item) => item.connectionState === HolyricsBridgeConnectionState.ONLINE,
    ).length;

    let overallState: HolyricsBridgeConnectionState = HolyricsBridgeConnectionState.OFFLINE;
    if (onlineCount > 0) {
      overallState = HolyricsBridgeConnectionState.ONLINE;
    } else if (
      items.some(
        (item) => item.connectionState === HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE,
      )
    ) {
      overallState = HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE;
    } else if (
      items.some((item) => item.connectionState === HolyricsBridgeConnectionState.CONNECTING)
    ) {
      overallState = HolyricsBridgeConnectionState.CONNECTING;
    }

    return {
      overallState,
      activeCount: items.length,
      onlineCount,
      bridges: items,
      serverTime: now.toISOString(),
    };
  }

  async listBridges(actor: AuthenticatedContext): Promise<HolyricsBridgesListResponseDto> {
    const now = new Date();
    const bridges = await this.prisma.holyricsBridge.findMany({
      where: { churchId: actor.churchId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return {
      data: bridges.map((bridge) => this.toBridgeDto(bridge, now)),
    };
  }

  async createBridge(
    actor: AuthenticatedContext,
    input: CreateHolyricsBridgeInput,
  ): Promise<HolyricsBridgeWithTokenDto> {
    const { plainToken, tokenPrefix, tokenHash } = generateBridgeToken();
    const created = await this.prisma.holyricsBridge.create({
      data: {
        churchId: actor.churchId,
        name: input.name,
        tokenPrefix,
        tokenHash,
        isActive: true,
        lastHolyricsStatus: PrismaHolyricsTargetStatus.UNKNOWN,
        createdByUserId: actor.userId,
      },
    });

    return {
      bridge: this.toBridgeDto(created, new Date()),
      plainToken,
    };
  }

  async updateBridge(
    actor: AuthenticatedContext,
    bridgeId: string,
    input: UpdateHolyricsBridgeInput,
  ): Promise<HolyricsBridgeDto> {
    const existing = await this.findBridgeOrThrow(actor.churchId, bridgeId);

    const updated = await this.prisma.holyricsBridge.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    return this.toBridgeDto(updated, new Date());
  }

  async rotateToken(
    actor: AuthenticatedContext,
    bridgeId: string,
  ): Promise<HolyricsBridgeWithTokenDto> {
    const existing = await this.findBridgeOrThrow(actor.churchId, bridgeId);
    const { plainToken, tokenPrefix, tokenHash } = generateBridgeToken();

    const updated = await this.prisma.holyricsBridge.update({
      where: { id: existing.id },
      data: {
        tokenPrefix,
        tokenHash,
      },
    });

    return {
      bridge: this.toBridgeDto(updated, new Date()),
      plainToken,
    };
  }

  async enqueueTestAlert(
    actor: AuthenticatedContext,
    bridgeId: string,
    input: CreateBridgeTestAlertInput,
  ): Promise<HolyricsBridgeTestAlertDto> {
    if (actor.role !== ChurchRole.ADMIN) {
      const access = await this.kidsCheckinService.resolveActorAccess(actor, {
        includeTeamRole: false,
      });
      if (!access.canManageKids) {
        throw new AppException(
          ErrorCode.FORBIDDEN,
          'Apenas administradores ou líderes do Ministério Infantil podem enviar avisos de teste.',
          HttpStatus.FORBIDDEN,
        );
      }
    }

    const bridge = await this.findBridgeOrThrow(actor.churchId, bridgeId);
    if (!bridge.isActive) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Não é possível enviar aviso de teste para uma ponte desativada.',
        HttpStatus.CONFLICT,
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + BRIDGE_TEST_ALERT_TTL_SECONDS * 1000);
    const defaultMessage = `Ministério Infantil — Teste de projeção (${bridge.name})`.slice(0, 240);

    const created = await this.prisma.holyricsBridgeTestAlert.create({
      data: {
        churchId: actor.churchId,
        bridgeId: bridge.id,
        displayMessage: input.message ?? defaultMessage,
        durationSeconds: input.durationSeconds ?? 15,
        status: PrismaHolyricsTestAlertStatus.PENDING,
        requestedByUserId: actor.userId,
        expiresAt,
      },
    });

    return this.toTestAlertDto(created);
  }

  async poll(
    bridge: AuthenticatedBridgeContext,
    input: BridgePollInput,
  ): Promise<BridgePollResponseDto> {
    const now = new Date();

    await Promise.all([
      this.prisma.holyricsBridge.update({
        where: { id: bridge.id },
        data: {
          lastSeenAt: now,
          lastHolyricsStatus: PrismaHolyricsTargetStatus[input.holyricsStatus],
          lastErrorMessage:
            input.holyricsStatus === HolyricsTargetStatus.CONNECTED
              ? null
              : (input.lastErrorMessage ?? null),
          ...(input.agentVersion !== undefined ? { agentVersion: input.agentVersion } : {}),
        },
      }),
      this.prisma.holyricsBridgeTestAlert.updateMany({
        where: {
          churchId: bridge.churchId,
          bridgeId: bridge.id,
          status: PrismaHolyricsTestAlertStatus.PENDING,
          expiresAt: { lte: now },
        },
        data: {
          status: PrismaHolyricsTestAlertStatus.EXPIRED,
        },
      }),
    ]);

    const [kidsAlerts, testAlerts] = await Promise.all([
      this.kidsCheckinService.listPendingAlertsForBridge(bridge.churchId),
      this.prisma.holyricsBridgeTestAlert.findMany({
        where: {
          churchId: bridge.churchId,
          bridgeId: bridge.id,
          status: PrismaHolyricsTestAlertStatus.PENDING,
          expiresAt: { gt: now },
        },
        orderBy: [{ createdAt: 'asc' }],
      }),
    ]);

    const alerts: BridgePollAlertItemDto[] = [
      ...kidsAlerts.map((alert) => ({
        id: alert.id,
        kind: HolyricsBridgeAlertKind.KIDS_ALERT,
        displayMessage: alert.displayMessage,
        durationSeconds: alert.durationSeconds,
        pickupCode: alert.pickupCode,
        roomName: alert.roomName,
        createdAt: alert.triggeredAt,
      })),
      ...testAlerts.map((alert) => ({
        id: alert.id,
        kind: HolyricsBridgeAlertKind.TEST_ALERT,
        displayMessage: alert.displayMessage,
        durationSeconds: alert.durationSeconds,
        pickupCode: null,
        roomName: null,
        createdAt: alert.createdAt.toISOString(),
      })),
    ];

    return {
      serverTime: now.toISOString(),
      pollIntervalMs: BRIDGE_DEFAULT_POLL_INTERVAL_MS,
      alerts,
    };
  }

  async ackAlert(
    bridge: AuthenticatedBridgeContext,
    alertId: string,
    input: BridgeAckInput,
  ): Promise<BridgeAckResponseDto> {
    if (input.kind === HolyricsBridgeAlertKind.TEST_ALERT) {
      const updated = await this.prisma.holyricsBridgeTestAlert.updateMany({
        where: {
          id: alertId,
          churchId: bridge.churchId,
          bridgeId: bridge.id,
          status: PrismaHolyricsTestAlertStatus.PENDING,
        },
        data: {
          status: PrismaHolyricsTestAlertStatus.DISPLAYED,
          displayedAt: new Date(),
        },
      });

      if (updated.count === 0) {
        const existing = await this.prisma.holyricsBridgeTestAlert.findFirst({
          where: {
            id: alertId,
            churchId: bridge.churchId,
            bridgeId: bridge.id,
          },
          select: { status: true },
        });
        if (!existing) {
          throw new AppException(
            ErrorCode.NOT_FOUND,
            'Aviso de teste não encontrado para esta ponte.',
            HttpStatus.NOT_FOUND,
          );
        }
      }

      return {
        acknowledged: true,
        alertId,
        kind: HolyricsBridgeAlertKind.TEST_ALERT,
      };
    }

    const acknowledged = await this.kidsCheckinService.markAlertDisplayedByBridge(
      bridge.churchId,
      alertId,
    );
    if (!acknowledged) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Aviso não encontrado para esta igreja.',
        HttpStatus.NOT_FOUND,
      );
    }

    return {
      acknowledged: true,
      alertId,
      kind: HolyricsBridgeAlertKind.KIDS_ALERT,
    };
  }

  private async findBridgeOrThrow(churchId: string, bridgeId: string): Promise<HolyricsBridge> {
    const bridge = await this.prisma.holyricsBridge.findFirst({
      where: {
        id: bridgeId,
        churchId,
      },
    });
    if (!bridge) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Ponte Holyrics não encontrada.',
        HttpStatus.NOT_FOUND,
      );
    }
    return bridge;
  }

  private toBridgeDto(bridge: HolyricsBridge, now: Date): HolyricsBridgeDto {
    const targetStatus = HolyricsTargetStatus[bridge.lastHolyricsStatus];
    return {
      id: bridge.id,
      churchId: bridge.churchId,
      name: bridge.name,
      tokenPrefix: bridge.tokenPrefix,
      isActive: bridge.isActive,
      connectionState: computeBridgeConnectionState(
        {
          isActive: bridge.isActive,
          lastSeenAt: bridge.lastSeenAt,
          lastHolyricsStatus: targetStatus,
        },
        now,
      ),
      lastSeenAt: bridge.lastSeenAt ? bridge.lastSeenAt.toISOString() : null,
      lastHolyricsStatus: targetStatus,
      lastErrorMessage: bridge.lastErrorMessage,
      agentVersion: bridge.agentVersion,
      createdAt: bridge.createdAt.toISOString(),
      updatedAt: bridge.updatedAt.toISOString(),
    };
  }

  private toTestAlertDto(alert: HolyricsBridgeTestAlert): HolyricsBridgeTestAlertDto {
    return {
      id: alert.id,
      churchId: alert.churchId,
      bridgeId: alert.bridgeId,
      displayMessage: alert.displayMessage,
      durationSeconds: alert.durationSeconds,
      status: HolyricsTestAlertStatus[alert.status],
      displayedAt: alert.displayedAt ? alert.displayedAt.toISOString() : null,
      expiresAt: alert.expiresAt.toISOString(),
      createdAt: alert.createdAt.toISOString(),
    };
  }
}
