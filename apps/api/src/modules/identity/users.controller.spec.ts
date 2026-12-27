import { ChurchAccessAuditAction, ChurchRole } from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import type { UsersAccessService } from './users-access.service';
import { UsersController } from './users.controller';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ADMIN_ID = '550e8400-e29b-41d4-a716-446655440001';
const TARGET_ID = '550e8400-e29b-41d4-a716-446655440002';

const ACTOR: AuthenticatedContext = {
  userId: ADMIN_ID,
  authUserId: 'sub-admin',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
};

describe('UsersController', () => {
  let service: jest.Mocked<
    Pick<
      UsersAccessService,
      | 'listUsers'
      | 'listAuditLogs'
      | 'preRegisterUser'
      | 'updateUserRole'
      | 'updateUserStatus'
      | 'updateUserMinistries'
      | 'cancelPreRegistration'
    >
  >;
  let controller: UsersController;

  beforeEach(() => {
    service = {
      listUsers: jest.fn(),
      listAuditLogs: jest.fn(),
      preRegisterUser: jest.fn(),
      updateUserRole: jest.fn(),
      updateUserStatus: jest.fn(),
      updateUserMinistries: jest.fn(),
      cancelPreRegistration: jest.fn(),
    };
    controller = new UsersController(service as unknown as UsersAccessService);
  });

  it('delegates all user access endpoints to UsersAccessService', async () => {
    await controller.listUsers(CHURCH_ID, { page: 1, pageSize: 20 });
    expect(service.listUsers).toHaveBeenCalledWith(CHURCH_ID, { page: 1, pageSize: 20 });

    await controller.listAuditLogs(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      action: ChurchAccessAuditAction.PRE_REGISTERED,
    });
    expect(service.listAuditLogs).toHaveBeenCalledWith(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      action: ChurchAccessAuditAction.PRE_REGISTERED,
    });

    await controller.preRegisterUser(ACTOR, {
      email: 'novo@igreja.com',
      name: 'Novo',
      role: ChurchRole.MEMBER,
    });
    expect(service.preRegisterUser).toHaveBeenCalledWith(ACTOR, {
      email: 'novo@igreja.com',
      name: 'Novo',
      role: ChurchRole.MEMBER,
    });

    await controller.updateUserRole(ACTOR, TARGET_ID, { role: ChurchRole.ADMIN });
    expect(service.updateUserRole).toHaveBeenCalledWith(ACTOR, TARGET_ID, {
      role: ChurchRole.ADMIN,
    });

    await controller.updateUserStatus(ACTOR, TARGET_ID, { isActive: false });
    expect(service.updateUserStatus).toHaveBeenCalledWith(ACTOR, TARGET_ID, { isActive: false });

    await controller.updateUserMinistries(ACTOR, TARGET_ID, {
      worshipRole: 'LEADER',
      kidsRole: 'VOLUNTEER',
    });
    expect(service.updateUserMinistries).toHaveBeenCalledWith(ACTOR, TARGET_ID, {
      worshipRole: 'LEADER',
      kidsRole: 'VOLUNTEER',
    });

    await controller.cancelPreRegistration(ACTOR, TARGET_ID);
    expect(service.cancelPreRegistration).toHaveBeenCalledWith(ACTOR, TARGET_ID);
  });
});
