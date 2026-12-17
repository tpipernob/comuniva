import 'reflect-metadata';
import { ChurchRole, WorshipFunctionCategory, WorshipTeamRole } from '@comuniva/shared';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { WorshipTeamController } from './worship-team.controller';
import type { WorshipTeamService } from './worship-team.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const FUNC_ID = '550e8400-e29b-41d4-a716-446655440041';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440020';
const MEMBER_ID = '550e8400-e29b-41d4-a716-446655440030';

const ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440010',
  authUserId: 'sub-leader',
  email: 'lider@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

describe('WorshipTeamController', () => {
  it('delegates all 10 endpoints to WorshipTeamService with actor context', async () => {
    const worshipTeamService = {
      getMyTeamStatus: jest.fn().mockResolvedValue({ membership: null, canManage: false }),
      updateMySkills: jest.fn().mockResolvedValue({ id: MEMBER_ID }),
      listFunctions: jest.fn().mockResolvedValue({ data: [] }),
      seedDefaultFunctions: jest.fn().mockResolvedValue({ createdCount: 8, data: [] }),
      createFunction: jest.fn().mockResolvedValue({ id: FUNC_ID }),
      updateFunction: jest.fn().mockResolvedValue({ id: FUNC_ID }),
      listEligiblePeople: jest.fn().mockResolvedValue({ data: [] }),
      listMembers: jest.fn().mockResolvedValue({ data: [] }),
      createMember: jest.fn().mockResolvedValue({ id: MEMBER_ID }),
      getMemberById: jest.fn().mockResolvedValue({ id: MEMBER_ID }),
      updateMember: jest.fn().mockResolvedValue({ id: MEMBER_ID }),
    } as unknown as WorshipTeamService;

    const controller = new WorshipTeamController(worshipTeamService);

    await controller.getMyTeamStatus(ACTOR);
    expect(worshipTeamService.getMyTeamStatus).toHaveBeenCalledWith(ACTOR);

    await controller.updateMySkills(ACTOR, {
      skills: [{ functionId: FUNC_ID, priority: 'PRIMARY' }],
    });
    expect(worshipTeamService.updateMySkills).toHaveBeenCalledWith(ACTOR, {
      skills: [{ functionId: FUNC_ID, priority: 'PRIMARY' }],
    });

    await controller.listFunctions(ACTOR, { isActive: true });
    expect(worshipTeamService.listFunctions).toHaveBeenCalledWith(ACTOR, { isActive: true });

    await controller.seedDefaultFunctions(ACTOR);
    expect(worshipTeamService.seedDefaultFunctions).toHaveBeenCalledWith(ACTOR);

    await controller.createFunction(ACTOR, {
      name: 'Cajón',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 90,
    });
    expect(worshipTeamService.createFunction).toHaveBeenCalledWith(ACTOR, {
      name: 'Cajón',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 90,
    });

    await controller.updateFunction(ACTOR, FUNC_ID, { isActive: false });
    expect(worshipTeamService.updateFunction).toHaveBeenCalledWith(ACTOR, FUNC_ID, {
      isActive: false,
    });

    await controller.listEligiblePeople(ACTOR, { search: 'ana' });
    expect(worshipTeamService.listEligiblePeople).toHaveBeenCalledWith(ACTOR, { search: 'ana' });

    await controller.listMembers(ACTOR, { role: WorshipTeamRole.MINISTER });
    expect(worshipTeamService.listMembers).toHaveBeenCalledWith(ACTOR, {
      role: WorshipTeamRole.MINISTER,
    });

    await controller.createMember(ACTOR, {
      personId: PERSON_ID,
      role: WorshipTeamRole.MEMBER,
      skills: [],
      allowedCombinations: [],
    });
    expect(worshipTeamService.createMember).toHaveBeenCalledWith(ACTOR, {
      personId: PERSON_ID,
      role: WorshipTeamRole.MEMBER,
      skills: [],
      allowedCombinations: [],
    });

    await controller.getMemberById(ACTOR, MEMBER_ID);
    expect(worshipTeamService.getMemberById).toHaveBeenCalledWith(ACTOR, MEMBER_ID);

    await controller.updateMember(ACTOR, MEMBER_ID, { isActive: false });
    expect(worshipTeamService.updateMember).toHaveBeenCalledWith(ACTOR, MEMBER_ID, {
      isActive: false,
    });
  });

  it('omits global @Roles metadata so hybrid WorshipTeamRole.LEADER authorization runs in service', () => {
    expect(Reflect.getMetadata(ROLES_KEY, WorshipTeamController)).toBeUndefined();

    const methods: Array<keyof WorshipTeamController> = [
      'getMyTeamStatus',
      'updateMySkills',
      'listFunctions',
      'seedDefaultFunctions',
      'createFunction',
      'updateFunction',
      'listEligiblePeople',
      'listMembers',
      'createMember',
      'getMemberById',
      'updateMember',
    ];

    for (const method of methods) {
      expect(
        Reflect.getMetadata(ROLES_KEY, WorshipTeamController.prototype[method]),
      ).toBeUndefined();
    }
  });
});
