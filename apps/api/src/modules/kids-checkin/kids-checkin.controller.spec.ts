import 'reflect-metadata';
import { ChurchRole, KidsAlertDisplayMode, KidsTeamRole } from '@comuniva/shared';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { KidsCheckinController } from './kids-checkin.controller';
import type { KidsCheckinService } from './kids-checkin.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ID_1 = '550e8400-e29b-41d4-a716-446655440010';
const ID_2 = '550e8400-e29b-41d4-a716-446655440011';

const ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440020',
  authUserId: 'sub-user',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
};

describe('KidsCheckinController', () => {
  it('delegates all 31 endpoints to KidsCheckinService', async () => {
    const svc = {
      resolveActorAccess: jest.fn().mockResolvedValue({}),
      listMyChildrenCheckins: jest.fn().mockResolvedValue({
        activeCheckins: [],
        recentCheckouts: [],
        children: [],
      }),
      listMyChildrenCare: jest.fn().mockResolvedValue({ data: [] }),
      upsertMyChildCare: jest.fn().mockResolvedValue({}),
      getSettings: jest.fn().mockResolvedValue({}),
      updateSettings: jest.fn().mockResolvedValue({}),
      listTeam: jest.fn().mockResolvedValue({ members: [], eligiblePeople: [] }),
      addTeamMember: jest.fn().mockResolvedValue({}),
      updateTeamMember: jest.fn().mockResolvedValue({}),
      listRooms: jest.fn().mockResolvedValue({ data: [] }),
      seedDefaultRooms: jest.fn().mockResolvedValue({ createdCount: 4, rooms: [] }),
      createRoom: jest.fn().mockResolvedValue({}),
      updateRoom: jest.fn().mockResolvedValue({}),
      searchChildren: jest.fn().mockResolvedValue({ data: [] }),
      upsertChildProfile: jest.fn().mockResolvedValue({}),
      linkChildGuardian: jest.fn().mockResolvedValue({}),
      listSchedules: jest.fn().mockResolvedValue({
        data: [],
        nextScheduledSession: null,
        churchTimezone: 'America/Sao_Paulo',
      }),
      createSchedule: jest.fn().mockResolvedValue({}),
      openScheduledSessionNow: jest.fn().mockResolvedValue({}),
      updateSchedule: jest.fn().mockResolvedValue({}),
      deleteSchedule: jest.fn().mockResolvedValue(undefined),
      listSessions: jest.fn().mockResolvedValue({ data: [] }),
      openSession: jest.fn().mockResolvedValue({}),
      getSessionDetail: jest.fn().mockResolvedValue({}),
      extendSession: jest.fn().mockResolvedValue({}),
      closeSession: jest.fn().mockResolvedValue({}),
      cancelSessionOpening: jest.fn().mockResolvedValue(undefined),
      createCheckin: jest.fn().mockResolvedValue({}),
      batchCreateCheckins: jest.fn().mockResolvedValue({
        created: [],
        skippedAlreadyCheckedInIds: [],
      }),
      quickVisitorCheckin: jest.fn().mockResolvedValue({}),
      changeCheckinRoom: jest.fn().mockResolvedValue({}),
      updateVisitorCheckin: jest.fn().mockResolvedValue({}),
      checkoutCheckin: jest.fn().mockResolvedValue({}),
      cancelCheckin: jest.fn().mockResolvedValue({}),
      triggerAlert: jest.fn().mockResolvedValue({}),
      listAlerts: jest.fn().mockResolvedValue({ data: [] }),
      markAlertDisplayed: jest.fn().mockResolvedValue({}),
      resolveAlert: jest.fn().mockResolvedValue({}),
      cancelAlert: jest.fn().mockResolvedValue({}),
    } as unknown as KidsCheckinService;

    const controller = new KidsCheckinController(svc);

    await controller.getMyAccess(ACTOR);
    await controller.listMyChildrenCheckins(ACTOR);
    await controller.listMyChildrenCare(ACTOR);
    await controller.upsertMyChildCare(ACTOR, ID_1, { allergies: 'Leite' });
    await controller.getSettings(ACTOR);
    await controller.updateSettings(ACTOR, {
      alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
    });
    await controller.listTeam(ACTOR);
    await controller.addTeamMember(ACTOR, { personId: ID_1, role: KidsTeamRole.VOLUNTEER });
    await controller.updateTeamMember(ACTOR, ID_1, { isActive: false });
    await controller.listRooms(ACTOR);
    await controller.seedDefaultRooms(ACTOR);
    await controller.createRoom(ACTOR, { name: 'Sala', minAgeYears: 0, maxAgeYears: 2 });
    await controller.updateRoom(ACTOR, ID_1, { name: 'Berçário' });
    await controller.searchChildren(ACTOR, { search: 'Pedro' });
    await controller.upsertChildProfile(ACTOR, ID_1, { internalNotes: 'Nota' });
    await controller.linkChildGuardian(ACTOR, ID_1, { guardianPersonId: ID_2 });
    await controller.listSchedules(ACTOR);
    await controller.createSchedule(ACTOR, {
      title: 'Culto Domingo Manhã',
      dayOfWeek: 0,
      startTime: '09:30',
      openMinutesBefore: 30,
      autoCloseTime: '12:00',
    });
    await controller.openScheduledSessionNow(ACTOR, ID_1);
    await controller.updateSchedule(ACTOR, ID_1, { isActive: false });
    await controller.deleteSchedule(ACTOR, ID_1);
    await controller.listSessions(ACTOR);
    await controller.openSession(ACTOR, { title: 'Culto', sessionDate: '2026-12-20' });
    await controller.getSessionDetail(ACTOR, ID_1);
    await controller.extendSession(ACTOR, ID_1, { minutes: 30 });
    await controller.closeSession(ACTOR, ID_1, { forceCloseWithActiveCheckins: true });
    await controller.cancelSessionOpening(ACTOR, ID_1);
    await controller.createCheckin(ACTOR, ID_1, { childPersonId: ID_1, roomId: ID_2 });
    await controller.batchCreateCheckins(ACTOR, ID_1, {
      roomId: ID_2,
      childPersonIds: [ID_1],
    });
    await controller.quickVisitorCheckin(ACTOR, ID_1, {
      childFullName: 'Sofia',
      childApproximateAgeYears: 4,
      guardianFullName: 'Ana',
      roomId: ID_2,
    });
    await controller.changeCheckinRoom(ACTOR, ID_1, { roomId: ID_2 });
    await controller.updateVisitorCheckin(ACTOR, ID_1, { childFullName: 'Sofia Editada' });
    await controller.checkoutCheckin(ACTOR, ID_1, { checkedOutByName: 'Ana' });
    await controller.cancelCheckin(ACTOR, ID_1);
    await controller.triggerAlert(ACTOR, ID_1, {});
    await controller.listAlerts(ACTOR, { status: 'ACTIVE' });
    await controller.markAlertDisplayed(ACTOR, ID_1);
    await controller.resolveAlert(ACTOR, ID_1);
    await controller.cancelAlert(ACTOR, ID_1);

    expect(svc.resolveActorAccess).toHaveBeenCalledWith(ACTOR);
    expect(svc.updateSettings).toHaveBeenCalledWith(ACTOR, {
      alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
    });
    expect(svc.cancelAlert).toHaveBeenCalledWith(ACTOR, ID_1);
  });

  it('restricts @Roles(ADMIN) exclusively to updateSettings and leaves hybrid routes open', () => {
    const getRoles = (methodName: keyof KidsCheckinController) =>
      Reflect.getMetadata(ROLES_KEY, KidsCheckinController.prototype[methodName]) as
        ChurchRole[] | undefined;

    expect(getRoles('updateSettings')).toEqual([ChurchRole.ADMIN]);
    expect(getRoles('getMyAccess')).toBeUndefined();
    expect(getRoles('listMyChildrenCheckins')).toBeUndefined();
    expect(getRoles('listTeam')).toBeUndefined();
    expect(getRoles('listRooms')).toBeUndefined();
    expect(getRoles('listAlerts')).toBeUndefined();
    expect(getRoles('getSessionDetail')).toBeUndefined();
    expect(getRoles('listSchedules')).toBeUndefined();
    expect(getRoles('createSchedule')).toBeUndefined();
    expect(getRoles('extendSession')).toBeUndefined();
  });
});
