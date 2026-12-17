import 'reflect-metadata';
import { ChurchRole, PersonGender } from '@comuniva/shared';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleController } from './people.controller';
import type { PeopleService } from './people.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440010';

const ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440020',
  authUserId: 'sub-user',
  email: 'membro@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

describe('PeopleController', () => {
  it('delegates all 8 endpoints to PeopleService with expected scope', async () => {
    const peopleService = {
      getMyProfile: jest.fn().mockResolvedValue({ person: null }),
      createMyProfile: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      updateMyProfile: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      listLinkableUsers: jest.fn().mockResolvedValue({ data: [] }),
      list: jest.fn().mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      }),
      create: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      getById: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      update: jest.fn().mockResolvedValue({ id: PERSON_ID }),
    } as unknown as PeopleService;

    const controller = new PeopleController(peopleService);

    await controller.getMyProfile(ACTOR);
    expect(peopleService.getMyProfile).toHaveBeenCalledWith(ACTOR);

    await controller.createMyProfile(ACTOR, {
      fullName: 'João Pedro',
      gender: PersonGender.MALE,
    });
    expect(peopleService.createMyProfile).toHaveBeenCalledWith(ACTOR, {
      fullName: 'João Pedro',
      gender: PersonGender.MALE,
    });

    await controller.updateMyProfile(ACTOR, { displayName: 'JP' });
    expect(peopleService.updateMyProfile).toHaveBeenCalledWith(ACTOR, { displayName: 'JP' });

    await controller.listLinkableUsers(CHURCH_ID, { search: 'ana' });
    expect(peopleService.listLinkableUsers).toHaveBeenCalledWith(CHURCH_ID, { search: 'ana' });

    await controller.list(CHURCH_ID, { page: 1, pageSize: 20 });
    expect(peopleService.list).toHaveBeenCalledWith(CHURCH_ID, { page: 1, pageSize: 20 });

    await controller.create(CHURCH_ID, { fullName: 'Ana Paula' });
    expect(peopleService.create).toHaveBeenCalledWith(CHURCH_ID, { fullName: 'Ana Paula' });

    await controller.getById(CHURCH_ID, PERSON_ID);
    expect(peopleService.getById).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID);

    await controller.update(CHURCH_ID, PERSON_ID, { isActive: false });
    expect(peopleService.update).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID, { isActive: false });
  });

  it('enforces ADMIN/LEADER @Roles on leadership routes and leaves /me open to all authenticated roles', () => {
    const getRoles = (methodName: keyof PeopleController) =>
      Reflect.getMetadata(ROLES_KEY, PeopleController.prototype[methodName]) as
        ChurchRole[] | undefined;

    expect(getRoles('getMyProfile')).toBeUndefined();
    expect(getRoles('createMyProfile')).toBeUndefined();
    expect(getRoles('updateMyProfile')).toBeUndefined();

    const leadershipRoles = [ChurchRole.ADMIN, ChurchRole.LEADER];
    expect(getRoles('listLinkableUsers')).toEqual(leadershipRoles);
    expect(getRoles('list')).toEqual(leadershipRoles);
    expect(getRoles('create')).toEqual(leadershipRoles);
    expect(getRoles('getById')).toEqual(leadershipRoles);
    expect(getRoles('update')).toEqual(leadershipRoles);
  });
});
