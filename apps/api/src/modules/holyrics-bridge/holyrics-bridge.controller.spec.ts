import 'reflect-metadata';
import { ChurchRole, HolyricsBridgeAlertKind, HolyricsTargetStatus } from '@comuniva/shared';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { AuthenticatedBridgeContext } from './bridge-context.decorator';
import { HolyricsBridgeController } from './holyrics-bridge.controller';
import type { HolyricsBridgeService } from './holyrics-bridge.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const BRIDGE_ID = '550e8400-e29b-41d4-a716-446655440010';
const ALERT_ID = '550e8400-e29b-41d4-a716-446655440020';

const ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440030',
  authUserId: 'sub-admin',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
};

const BRIDGE: AuthenticatedBridgeContext = {
  id: BRIDGE_ID,
  churchId: CHURCH_ID,
  name: 'PC Projeção',
};

describe('HolyricsBridgeController', () => {
  it('delegates all 8 endpoints to HolyricsBridgeService', async () => {
    const svc = {
      getStatus: jest.fn().mockResolvedValue({}),
      poll: jest.fn().mockResolvedValue({}),
      ackAlert: jest.fn().mockResolvedValue({}),
      listBridges: jest.fn().mockResolvedValue({ data: [] }),
      createBridge: jest.fn().mockResolvedValue({}),
      updateBridge: jest.fn().mockResolvedValue({}),
      rotateToken: jest.fn().mockResolvedValue({}),
      enqueueTestAlert: jest.fn().mockResolvedValue({}),
    } as unknown as HolyricsBridgeService;

    const controller = new HolyricsBridgeController(svc);

    await controller.getStatus(ACTOR);
    await controller.poll(BRIDGE, { holyricsStatus: HolyricsTargetStatus.CONNECTED });
    await controller.ackAlert(BRIDGE, ALERT_ID, { kind: HolyricsBridgeAlertKind.KIDS_ALERT });
    await controller.listBridges(ACTOR);
    await controller.createBridge(ACTOR, { name: 'PC Projeção' });
    await controller.updateBridge(ACTOR, BRIDGE_ID, { isActive: false });
    await controller.rotateToken(ACTOR, BRIDGE_ID);
    await controller.enqueueTestAlert(ACTOR, BRIDGE_ID, { durationSeconds: 15 });

    expect(svc.getStatus).toHaveBeenCalledWith(ACTOR);
    expect(svc.poll).toHaveBeenCalledWith(BRIDGE, {
      holyricsStatus: HolyricsTargetStatus.CONNECTED,
    });
    expect(svc.ackAlert).toHaveBeenCalledWith(BRIDGE, ALERT_ID, {
      kind: HolyricsBridgeAlertKind.KIDS_ALERT,
    });
    expect(svc.listBridges).toHaveBeenCalledWith(ACTOR);
    expect(svc.createBridge).toHaveBeenCalledWith(ACTOR, { name: 'PC Projeção' });
    expect(svc.updateBridge).toHaveBeenCalledWith(ACTOR, BRIDGE_ID, { isActive: false });
    expect(svc.rotateToken).toHaveBeenCalledWith(ACTOR, BRIDGE_ID);
    expect(svc.enqueueTestAlert).toHaveBeenCalledWith(ACTOR, BRIDGE_ID, { durationSeconds: 15 });
  });

  it('configures RBAC and @Public metadata per spec', () => {
    const proto = HolyricsBridgeController.prototype;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.poll)).toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.ackAlert)).toBe(true);

    expect(Reflect.getMetadata(ROLES_KEY, proto.listBridges)).toEqual([ChurchRole.ADMIN]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.createBridge)).toEqual([ChurchRole.ADMIN]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.updateBridge)).toEqual([ChurchRole.ADMIN]);
    expect(Reflect.getMetadata(ROLES_KEY, proto.rotateToken)).toEqual([ChurchRole.ADMIN]);

    expect(Reflect.getMetadata(ROLES_KEY, proto.getStatus)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, proto.enqueueTestAlert)).toBeUndefined();
  });
});
