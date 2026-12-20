import { createHash } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import {
  BRIDGE_TOKEN_PREFIX,
  ChurchRole,
  ErrorCode,
  HolyricsBridgeAlertKind,
  HolyricsBridgeConnectionState,
  HolyricsTargetStatus,
  HolyricsTestAlertStatus,
} from '@comuniva/shared';
import type { PrismaService } from '../../common/database/prisma.service';
import { AppException } from '../../common/errors/app.exception';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { KidsCheckinService } from '../kids-checkin/kids-checkin.service';
import type { AuthenticatedBridgeContext } from './bridge-context.decorator';
import { BridgeTokenGuard } from './bridge-token.guard';
import { HolyricsBridgeService, generateBridgeToken } from './holyrics-bridge.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const BRIDGE_ID = '550e8400-e29b-41d4-a716-446655440010';
const ALERT_ID = '550e8400-e29b-41d4-a716-446655440020';
const TEST_ALERT_ID = '550e8400-e29b-41d4-a716-446655440021';

const ADMIN_ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440030',
  authUserId: 'sub-admin',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
};

const LEADER_ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440031',
  authUserId: 'sub-leader',
  email: 'leader@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

const BRIDGE_CTX: AuthenticatedBridgeContext = {
  id: BRIDGE_ID,
  churchId: CHURCH_ID,
  name: 'PC Projeção',
};

function makeBridgeRecord(overrides: Record<string, unknown> = {}) {
  const now = new Date();
  return {
    id: BRIDGE_ID,
    churchId: CHURCH_ID,
    name: 'PC Projeção',
    tokenPrefix: 'cmv_brg_abcdef',
    tokenHash: 'a'.repeat(64),
    isActive: true,
    lastSeenAt: now,
    lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
    lastErrorMessage: null,
    agentVersion: '0.1.0',
    createdByUserId: ADMIN_ACTOR.userId,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeMockContext(tokenHeader?: string) {
  const request: { headers: Record<string, string | undefined>; bridge?: unknown } = {
    headers: tokenHeader !== undefined ? { 'x-bridge-token': tokenHeader } : {},
  };
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { ctx, request };
}

describe('generateBridgeToken', () => {
  it('generates prefixed token and SHA-256 hash without storing plaintext in hash', () => {
    const generated = generateBridgeToken();
    expect(generated.plainToken.startsWith(BRIDGE_TOKEN_PREFIX)).toBe(true);
    expect(generated.tokenPrefix).toBe(generated.plainToken.slice(0, 14));
    expect(generated.tokenHash).toBe(
      createHash('sha256').update(generated.plainToken).digest('hex'),
    );
    expect(generated.tokenHash).toHaveLength(64);
    expect(generated.tokenHash).not.toBe(generated.plainToken);
  });
});

describe('BridgeTokenGuard', () => {
  it('authenticates valid active token and attaches request.bridge', async () => {
    const { plainToken, tokenHash } = generateBridgeToken();
    const prisma = {
      holyricsBridge: {
        findUnique: jest.fn().mockResolvedValue({
          id: BRIDGE_ID,
          churchId: CHURCH_ID,
          name: 'PC Projeção',
          tokenHash,
          isActive: true,
        }),
      },
    } as unknown as PrismaService;

    const guard = new BridgeTokenGuard(prisma);
    const { ctx, request } = makeMockContext(plainToken);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.bridge).toEqual({
      id: BRIDGE_ID,
      churchId: CHURCH_ID,
      name: 'PC Projeção',
    });
  });

  it('rejects missing or malformed tokens with 401', async () => {
    const prisma = { holyricsBridge: { findUnique: jest.fn() } } as unknown as PrismaService;
    const guard = new BridgeTokenGuard(prisma);

    await expect(guard.canActivate(makeMockContext().ctx)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(guard.canActivate(makeMockContext('bad_token_1234567890').ctx)).rejects.toThrow(
      AppException,
    );
    expect(prisma.holyricsBridge.findUnique).not.toHaveBeenCalled();
  });

  it('rejects unknown or revoked bridges with 401', async () => {
    const { plainToken, tokenHash } = generateBridgeToken();
    const findUnique = jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: BRIDGE_ID,
      churchId: CHURCH_ID,
      name: 'PC Projeção',
      tokenHash,
      isActive: false,
    });

    const prisma = { holyricsBridge: { findUnique } } as unknown as PrismaService;
    const guard = new BridgeTokenGuard(prisma);

    await expect(guard.canActivate(makeMockContext(plainToken).ctx)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(guard.canActivate(makeMockContext(plainToken).ctx)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });

  it('rejects mismatched hash length / timingSafeEqual mismatch', async () => {
    const { plainToken } = generateBridgeToken();
    const prisma = {
      holyricsBridge: {
        findUnique: jest.fn().mockResolvedValue({
          id: BRIDGE_ID,
          churchId: CHURCH_ID,
          name: 'PC Projeção',
          tokenHash: '0'.repeat(64),
          isActive: true,
        }),
      },
    } as unknown as PrismaService;
    const guard = new BridgeTokenGuard(prisma);
    await expect(guard.canActivate(makeMockContext(plainToken).ctx)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });
});

describe('HolyricsBridgeService', () => {
  function createMocks() {
    const prisma = {
      holyricsBridge: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      holyricsBridgeTestAlert: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    const kidsCheckinService = {
      resolveActorAccess: jest.fn(),
      listPendingAlertsForBridge: jest.fn(),
      markAlertDisplayedByBridge: jest.fn(),
    };
    const service = new HolyricsBridgeService(
      prisma as unknown as PrismaService,
      kidsCheckinService as unknown as KidsCheckinService,
    );
    return { prisma, kidsCheckinService, service };
  }

  it('getStatus allows ADMIN and computes consolidated state (ONLINE / HOLYRICS_UNREACHABLE / CONNECTING / OFFLINE)', async () => {
    const { prisma, service } = createMocks();
    const now = new Date();
    prisma.holyricsBridge.findMany
      .mockResolvedValueOnce([makeBridgeRecord({ lastSeenAt: now })])
      .mockResolvedValueOnce([
        makeBridgeRecord({ lastSeenAt: now, lastHolyricsStatus: HolyricsTargetStatus.UNREACHABLE }),
      ])
      .mockResolvedValueOnce([
        makeBridgeRecord({ lastSeenAt: null, lastHolyricsStatus: HolyricsTargetStatus.UNKNOWN }),
      ])
      .mockResolvedValueOnce([]);

    const s1 = await service.getStatus(ADMIN_ACTOR);
    expect(s1.overallState).toBe(HolyricsBridgeConnectionState.ONLINE);
    expect(s1.onlineCount).toBe(1);

    const s2 = await service.getStatus(ADMIN_ACTOR);
    expect(s2.overallState).toBe(HolyricsBridgeConnectionState.HOLYRICS_UNREACHABLE);

    const s3 = await service.getStatus(ADMIN_ACTOR);
    expect(s3.overallState).toBe(HolyricsBridgeConnectionState.CONNECTING);

    const s4 = await service.getStatus(ADMIN_ACTOR);
    expect(s4.overallState).toBe(HolyricsBridgeConnectionState.OFFLINE);
    expect(s4.activeCount).toBe(0);
  });

  it('getStatus forbids non-kids non-media members', async () => {
    const { kidsCheckinService, service } = createMocks();
    kidsCheckinService.resolveActorAccess.mockResolvedValue({
      canOperateKids: false,
      canViewAlerts: false,
      canManageKids: false,
    });

    await expect(service.getStatus(LEADER_ACTOR)).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
  });

  it('createBridge persists only SHA-256 hash and returns plainToken once', async () => {
    const { prisma, service } = createMocks();
    prisma.holyricsBridge.create.mockImplementation(async ({ data }) =>
      makeBridgeRecord({
        name: data.name,
        tokenPrefix: data.tokenPrefix,
        tokenHash: data.tokenHash,
        lastSeenAt: null,
        lastHolyricsStatus: HolyricsTargetStatus.UNKNOWN,
      }),
    );

    const result = await service.createBridge(ADMIN_ACTOR, { name: 'PC Auditório' });
    const createArg = prisma.holyricsBridge.create.mock.calls[0][0];

    expect(createArg.data.tokenHash).toBe(
      createHash('sha256').update(result.plainToken).digest('hex'),
    );
    expect(createArg.data.tokenHash).not.toBe(result.plainToken);
    expect('tokenHash' in result.bridge).toBe(false);
    expect('plainToken' in result.bridge).toBe(false);
  });

  it('listBridges, updateBridge, and rotateToken manage bridges safely', async () => {
    const { prisma, service } = createMocks();
    prisma.holyricsBridge.findMany.mockResolvedValue([makeBridgeRecord()]);
    prisma.holyricsBridge.findFirst.mockResolvedValue(makeBridgeRecord());
    prisma.holyricsBridge.update.mockImplementation(async ({ data }) => makeBridgeRecord(data));

    const list = await service.listBridges(ADMIN_ACTOR);
    expect(list.data).toHaveLength(1);
    expect('tokenHash' in list.data[0]!).toBe(false);

    const updated = await service.updateBridge(ADMIN_ACTOR, BRIDGE_ID, {
      name: 'PC Novo',
      isActive: false,
    });
    expect(updated.connectionState).toBe(HolyricsBridgeConnectionState.REVOKED);

    const rotated = await service.rotateToken(ADMIN_ACTOR, BRIDGE_ID);
    expect(rotated.plainToken.startsWith(BRIDGE_TOKEN_PREFIX)).toBe(true);
    expect(prisma.holyricsBridge.update).toHaveBeenCalledTimes(2);
  });

  it('updateBridge throws NOT_FOUND when bridge does not exist in church', async () => {
    const { prisma, service } = createMocks();
    prisma.holyricsBridge.findFirst.mockResolvedValue(null);

    await expect(
      service.updateBridge(ADMIN_ACTOR, BRIDGE_ID, { name: 'Outro' }),
    ).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });
  });

  it('enqueueTestAlert checks permissions, active status, and sets 2-minute TTL', async () => {
    const { prisma, kidsCheckinService, service } = createMocks();
    kidsCheckinService.resolveActorAccess.mockResolvedValue({ canManageKids: false });

    await expect(service.enqueueTestAlert(LEADER_ACTOR, BRIDGE_ID, {})).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });

    prisma.holyricsBridge.findFirst.mockResolvedValueOnce(makeBridgeRecord({ isActive: false }));
    await expect(service.enqueueTestAlert(ADMIN_ACTOR, BRIDGE_ID, {})).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
    });

    const now = new Date();
    prisma.holyricsBridge.findFirst.mockResolvedValueOnce(makeBridgeRecord({ isActive: true }));
    prisma.holyricsBridgeTestAlert.create.mockImplementation(async ({ data }) => ({
      id: TEST_ALERT_ID,
      churchId: data.churchId,
      bridgeId: data.bridgeId,
      displayMessage: data.displayMessage,
      durationSeconds: data.durationSeconds,
      status: HolyricsTestAlertStatus.PENDING,
      displayedAt: null,
      expiresAt: data.expiresAt,
      createdAt: now,
    }));

    const created = await service.enqueueTestAlert(ADMIN_ACTOR, BRIDGE_ID, {});
    expect(created.durationSeconds).toBe(15);
    expect(created.status).toBe(HolyricsTestAlertStatus.PENDING);
    const diffSec = Math.round((new Date(created.expiresAt).getTime() - now.getTime()) / 1000);
    expect(diffSec).toBeGreaterThanOrEqual(119);
    expect(diffSec).toBeLessThanOrEqual(121);
  });

  it('poll updates heartbeat, expires stale test alerts, and merges KIDS_ALERT + TEST_ALERT', async () => {
    const { prisma, kidsCheckinService, service } = createMocks();
    const now = new Date();
    prisma.holyricsBridge.update.mockResolvedValue(makeBridgeRecord());
    prisma.holyricsBridgeTestAlert.updateMany.mockResolvedValue({ count: 1 });
    kidsCheckinService.listPendingAlertsForBridge.mockResolvedValue([
      {
        id: ALERT_ID,
        churchId: CHURCH_ID,
        sessionId: '550e8400-e29b-41d4-a716-446655440099',
        roomName: 'Maternal',
        pickupCode: '#03',
        displayMessage: 'Ministério Infantil — Código #03 • Maternal',
        durationSeconds: 20,
        triggeredAt: now.toISOString(),
      },
    ]);
    prisma.holyricsBridgeTestAlert.findMany.mockResolvedValue([
      {
        id: TEST_ALERT_ID,
        churchId: CHURCH_ID,
        bridgeId: BRIDGE_ID,
        displayMessage: 'Teste de projeção',
        durationSeconds: 15,
        status: HolyricsTestAlertStatus.PENDING,
        displayedAt: null,
        expiresAt: new Date(now.getTime() + 60_000),
        createdAt: now,
      },
    ]);

    const res = await service.poll(BRIDGE_CTX, {
      holyricsStatus: HolyricsTargetStatus.CONNECTED,
      agentVersion: '0.1.0',
      lastErrorMessage: 'old error should clear',
    });

    expect(prisma.holyricsBridge.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
          lastErrorMessage: null,
          agentVersion: '0.1.0',
        }),
      }),
    );
    expect(prisma.holyricsBridgeTestAlert.updateMany).toHaveBeenCalledTimes(1);
    expect(res.alerts).toHaveLength(2);
    expect(res.alerts[0]?.kind).toBe(HolyricsBridgeAlertKind.KIDS_ALERT);
    expect(res.alerts[1]?.kind).toBe(HolyricsBridgeAlertKind.TEST_ALERT);
  });

  it('ackAlert handles KIDS_ALERT and TEST_ALERT idempotently and returns 404 when missing', async () => {
    const { prisma, kidsCheckinService, service } = createMocks();

    kidsCheckinService.markAlertDisplayedByBridge.mockResolvedValueOnce(true);
    const ackKids = await service.ackAlert(BRIDGE_CTX, ALERT_ID, {
      kind: HolyricsBridgeAlertKind.KIDS_ALERT,
    });
    expect(ackKids).toEqual({
      acknowledged: true,
      alertId: ALERT_ID,
      kind: HolyricsBridgeAlertKind.KIDS_ALERT,
    });

    kidsCheckinService.markAlertDisplayedByBridge.mockResolvedValueOnce(false);
    await expect(
      service.ackAlert(BRIDGE_CTX, ALERT_ID, { kind: HolyricsBridgeAlertKind.KIDS_ALERT }),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });

    prisma.holyricsBridgeTestAlert.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.holyricsBridgeTestAlert.findFirst.mockResolvedValueOnce({
      status: HolyricsTestAlertStatus.DISPLAYED,
    });
    const ackTestIdempotent = await service.ackAlert(BRIDGE_CTX, TEST_ALERT_ID, {
      kind: HolyricsBridgeAlertKind.TEST_ALERT,
    });
    expect(ackTestIdempotent.acknowledged).toBe(true);

    prisma.holyricsBridgeTestAlert.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.holyricsBridgeTestAlert.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.ackAlert(BRIDGE_CTX, TEST_ALERT_ID, { kind: HolyricsBridgeAlertKind.TEST_ALERT }),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
  });
});
