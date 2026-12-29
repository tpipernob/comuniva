import {
  ChurchRole,
  ScheduleSlotSource,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipScheduleStatus,
  WorshipSlotGender,
} from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipSchedulingController } from './worship-scheduling.controller';
import type { WorshipSchedulingService } from './worship-scheduling.service';

const ACTOR: AuthenticatedContext = {
  userId: '00000000-0000-4000-8000-000000000001',
  authUserId: 'auth-1',
  email: 'lider@igreja.com',
  churchId: '00000000-0000-4000-8000-000000000002',
  role: ChurchRole.MEMBER,
};

const SCHEDULE_ID = '00000000-0000-4000-8000-000000000010';
const SERVICE_ID = '00000000-0000-4000-8000-000000000020';
const CONSTRAINT_ID = '00000000-0000-4000-8000-000000000030';
const ASSIGNMENT_ID = '00000000-0000-4000-8000-000000000040';
const FN_ID = '00000000-0000-4000-8000-000000000050';
const MEMBER_ID = '00000000-0000-4000-8000-000000000060';

describe('WorshipSchedulingController', () => {
  let service: jest.Mocked<WorshipSchedulingService>;
  let controller: WorshipSchedulingController;

  beforeEach(() => {
    service = {
      getDefaultSlots: jest.fn(),
      replaceDefaultSlots: jest.fn(),
      listSchedules: jest.fn(),
      createSchedule: jest.fn(),
      getScheduleDetail: jest.fn(),
      updateSchedule: jest.fn(),
      deleteSchedule: jest.fn(),
      batchCreateServices: jest.fn(),
      createService: jest.fn(),
      updateService: jest.fn(),
      deleteService: jest.fn(),
      applyDefaultSlots: jest.fn(),
      listConstraints: jest.fn(),
      batchCreateUnavailableConstraints: jest.fn(),
      createConstraint: jest.fn(),
      updateConstraint: jest.fn(),
      deleteConstraint: jest.fn(),
      generateOptions: jest.fn(),
      replaceAssignments: jest.fn(),
      addServiceAssignment: jest.fn(),
      updateServiceAssignment: jest.fn(),
      removeServiceAssignment: jest.fn(),
    } as unknown as jest.Mocked<WorshipSchedulingService>;

    controller = new WorshipSchedulingController(service);
  });

  it('delegates all 20 endpoints cleanly to WorshipSchedulingService', async () => {
    await controller.getDefaultSlots(ACTOR);
    expect(service.getDefaultSlots).toHaveBeenCalledWith(ACTOR);

    await controller.replaceDefaultSlots(ACTOR, {
      slots: [{ functionId: FN_ID, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 }],
    });
    expect(service.replaceDefaultSlots).toHaveBeenCalledWith(ACTOR, {
      slots: [{ functionId: FN_ID, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 }],
    });

    await controller.listSchedules(ACTOR, { year: 2026 });
    expect(service.listSchedules).toHaveBeenCalledWith(ACTOR, { year: 2026 });

    await controller.createSchedule(ACTOR, {
      year: 2026,
      month: 5,
      slotSource: ScheduleSlotSource.DEFAULT,
    });
    expect(service.createSchedule).toHaveBeenCalledWith(ACTOR, {
      year: 2026,
      month: 5,
      slotSource: ScheduleSlotSource.DEFAULT,
    });

    await controller.getScheduleDetail(ACTOR, SCHEDULE_ID);
    expect(service.getScheduleDetail).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID);

    await controller.updateSchedule(ACTOR, SCHEDULE_ID, {
      status: WorshipScheduleStatus.PUBLISHED,
    });
    expect(service.updateSchedule).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      status: WorshipScheduleStatus.PUBLISHED,
    });

    await controller.deleteSchedule(ACTOR, SCHEDULE_ID);
    expect(service.deleteSchedule).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID);

    await controller.batchCreateServices(ACTOR, SCHEDULE_ID, {
      recurrences: [{ weekday: 0, startTime: '19:00', title: 'Culto' }],
    });
    expect(service.batchCreateServices).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      recurrences: [{ weekday: 0, startTime: '19:00', title: 'Culto' }],
    });

    await controller.createService(ACTOR, SCHEDULE_ID, {
      title: 'Culto Extra',
      serviceDate: '2026-05-15',
      startTime: '20:00',
    });
    expect(service.createService).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      title: 'Culto Extra',
      serviceDate: '2026-05-15',
      startTime: '20:00',
    });

    await controller.updateService(ACTOR, SCHEDULE_ID, SERVICE_ID, { notes: 'Santa Ceia' });
    expect(service.updateService).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, SERVICE_ID, {
      notes: 'Santa Ceia',
    });

    await controller.deleteService(ACTOR, SCHEDULE_ID, SERVICE_ID);
    expect(service.deleteService).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, SERVICE_ID);

    await controller.applyDefaultSlots(ACTOR, SCHEDULE_ID, { serviceIds: [SERVICE_ID] });
    expect(service.applyDefaultSlots).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      serviceIds: [SERVICE_ID],
    });

    await controller.listConstraints(ACTOR, SCHEDULE_ID, { teamMemberId: MEMBER_ID });
    expect(service.listConstraints).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      teamMemberId: MEMBER_ID,
    });

    await controller.createConstraint(ACTOR, SCHEDULE_ID, {
      type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
      severity: WorshipConstraintSeverity.SOFT,
      maxServices: 2,
    });
    expect(service.createConstraint).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
      severity: WorshipConstraintSeverity.SOFT,
      maxServices: 2,
    });

    await controller.batchCreateConstraints(ACTOR, SCHEDULE_ID, {
      severity: WorshipConstraintSeverity.HARD,
      serviceIds: [SERVICE_ID],
      reason: 'Viagem',
    });
    expect(service.batchCreateUnavailableConstraints).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      severity: WorshipConstraintSeverity.HARD,
      serviceIds: [SERVICE_ID],
      reason: 'Viagem',
    });

    await controller.updateConstraint(ACTOR, SCHEDULE_ID, CONSTRAINT_ID, {
      severity: WorshipConstraintSeverity.HARD,
    });
    expect(service.updateConstraint).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, CONSTRAINT_ID, {
      severity: WorshipConstraintSeverity.HARD,
    });

    await controller.deleteConstraint(ACTOR, SCHEDULE_ID, CONSTRAINT_ID);
    expect(service.deleteConstraint).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, CONSTRAINT_ID);

    await controller.generateOptions(ACTOR, SCHEDULE_ID);
    expect(service.generateOptions).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID);

    await controller.replaceAssignments(ACTOR, SCHEDULE_ID, {
      assignments: [{ serviceId: SERVICE_ID, functionId: FN_ID, teamMemberId: MEMBER_ID }],
    });
    expect(service.replaceAssignments).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, {
      assignments: [{ serviceId: SERVICE_ID, functionId: FN_ID, teamMemberId: MEMBER_ID }],
    });

    await controller.addServiceAssignment(ACTOR, SCHEDULE_ID, SERVICE_ID, {
      functionId: FN_ID,
      teamMemberId: MEMBER_ID,
    });
    expect(service.addServiceAssignment).toHaveBeenCalledWith(ACTOR, SCHEDULE_ID, SERVICE_ID, {
      functionId: FN_ID,
      teamMemberId: MEMBER_ID,
    });

    await controller.updateServiceAssignment(ACTOR, SCHEDULE_ID, SERVICE_ID, ASSIGNMENT_ID, {
      teamMemberId: MEMBER_ID,
    });
    expect(service.updateServiceAssignment).toHaveBeenCalledWith(
      ACTOR,
      SCHEDULE_ID,
      SERVICE_ID,
      ASSIGNMENT_ID,
      { teamMemberId: MEMBER_ID },
    );

    await controller.removeServiceAssignment(ACTOR, SCHEDULE_ID, SERVICE_ID, ASSIGNMENT_ID);
    expect(service.removeServiceAssignment).toHaveBeenCalledWith(
      ACTOR,
      SCHEDULE_ID,
      SERVICE_ID,
      ASSIGNMENT_ID,
    );
  });
});
