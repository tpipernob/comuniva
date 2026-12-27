import { ChurchRole } from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { MembersOverviewController } from './members-overview.controller';
import type { MembersOverviewService } from './members-overview.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440011';
const ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440001',
  authUserId: 'sub-admin',
  email: 'admin@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.ADMIN,
};

describe('MembersOverviewController', () => {
  let service: jest.Mocked<
    Pick<
      MembersOverviewService,
      'getSummary' | 'listPeople' | 'exportPeople' | 'getDetail' | 'updatePersonMinistries'
    >
  >;
  let controller: MembersOverviewController;

  beforeEach(() => {
    service = {
      getSummary: jest.fn(),
      listPeople: jest.fn(),
      exportPeople: jest.fn(),
      getDetail: jest.fn(),
      updatePersonMinistries: jest.fn(),
    };
    controller = new MembersOverviewController(service as unknown as MembersOverviewService);
  });

  it('delegates summary, people, export, detail and ministries endpoints to MembersOverviewService', async () => {
    service.getSummary.mockResolvedValue({
      totalActive: 1,
      members: 1,
      attendees: 0,
      visitors: 0,
      baptized: 1,
      familiesWithActiveMembers: 0,
      birthdaysThisMonth: 0,
      servingTotal: 0,
      servingWorship: 0,
      servingKids: 0,
      referenceMonth: 12,
    });
    service.listPeople.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
    service.exportPeople.mockResolvedValue({
      data: [],
      totalItems: 0,
      truncated: false,
    });
    service.getDetail.mockResolvedValue({
      person: {} as never,
      family: null,
      guardians: [],
      dependents: [],
      relationships: [],
      ministries: [],
      accountAccess: null,
    });
    service.updatePersonMinistries.mockResolvedValue({
      person: {} as never,
      family: null,
      guardians: [],
      dependents: [],
      relationships: [],
      ministries: [],
      accountAccess: null,
    });

    await controller.getSummary(CHURCH_ID, { month: 12 });
    expect(service.getSummary).toHaveBeenCalledWith(CHURCH_ID, { month: 12 });

    await controller.listPeople(CHURCH_ID, { page: 1, pageSize: 20, ministry: 'WORSHIP' });
    expect(service.listPeople).toHaveBeenCalledWith(CHURCH_ID, {
      page: 1,
      pageSize: 20,
      ministry: 'WORSHIP',
    });

    await controller.exportPeople(CHURCH_ID, { ministry: 'KIDS' });
    expect(service.exportPeople).toHaveBeenCalledWith(CHURCH_ID, { ministry: 'KIDS' });

    await controller.getDetail(CHURCH_ID, PERSON_ID);
    expect(service.getDetail).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID);

    await controller.updatePersonMinistries(ACTOR, PERSON_ID, { worshipRole: 'LEADER' });
    expect(service.updatePersonMinistries).toHaveBeenCalledWith(ACTOR, PERSON_ID, {
      worshipRole: 'LEADER',
    });
  });
});
