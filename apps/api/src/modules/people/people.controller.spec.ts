import 'reflect-metadata';
import { ChurchRole, GuardianRelationship, PersonGender } from '@comuniva/shared';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { PeopleController } from './people.controller';
import type { PeopleMergeService } from './people-merge.service';
import type { PeopleService } from './people.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440010';
const GUARDIAN_ID = '550e8400-e29b-41d4-a716-446655440011';
const LINK_ID = '550e8400-e29b-41d4-a716-446655440030';

const ACTOR: AuthenticatedContext = {
  userId: '550e8400-e29b-41d4-a716-446655440020',
  authUserId: 'sub-user',
  email: 'membro@igreja.com',
  churchId: CHURCH_ID,
  role: ChurchRole.MEMBER,
};

describe('PeopleController', () => {
  it('delegates all 15 endpoints to PeopleService with expected scope', async () => {
    const peopleService = {
      getMyProfile: jest.fn().mockResolvedValue({ person: null }),
      createMyProfile: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      updateMyProfile: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      listMyDependents: jest.fn().mockResolvedValue({ data: [] }),
      createMyDependent: jest.fn().mockResolvedValue({ dependentPersonId: PERSON_ID }),
      updateMyDependent: jest.fn().mockResolvedValue({ dependentPersonId: PERSON_ID }),
      listLinkableUsers: jest.fn().mockResolvedValue({ data: [] }),
      list: jest.fn().mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      }),
      create: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      listPersonGuardians: jest.fn().mockResolvedValue({ guardians: [], dependents: [] }),
      linkGuardian: jest.fn().mockResolvedValue({ id: LINK_ID }),
      updateGuardianLink: jest.fn().mockResolvedValue({ id: LINK_ID }),
      unlinkGuardian: jest.fn().mockResolvedValue(undefined),
      getById: jest.fn().mockResolvedValue({ id: PERSON_ID }),
      update: jest.fn().mockResolvedValue({ id: PERSON_ID }),
    } as unknown as PeopleService;

    const peopleMergeService = {
      getMergePreview: jest.fn().mockResolvedValue({ target: { id: PERSON_ID } }),
      mergePeople: jest.fn().mockResolvedValue({ person: { id: PERSON_ID } }),
    } as unknown as PeopleMergeService;

    const controller = new PeopleController(peopleService, peopleMergeService);

    await controller.getMyProfile(ACTOR);
    expect(peopleService.getMyProfile).toHaveBeenCalledWith(ACTOR);

    await controller.createMyProfile(ACTOR, {
      fullName: 'João Pedro',
      gender: PersonGender.MALE,
      birthDate: '1992-01-10',
    });
    expect(peopleService.createMyProfile).toHaveBeenCalledWith(ACTOR, {
      fullName: 'João Pedro',
      gender: PersonGender.MALE,
      birthDate: '1992-01-10',
    });

    await controller.updateMyProfile(ACTOR, { displayName: 'JP' });
    expect(peopleService.updateMyProfile).toHaveBeenCalledWith(ACTOR, { displayName: 'JP' });

    await controller.listMyDependents(ACTOR);
    expect(peopleService.listMyDependents).toHaveBeenCalledWith(ACTOR);

    await controller.createMyDependent(ACTOR, {
      fullName: 'Lucas Silva',
      birthDate: '2020-05-10',
      relationship: GuardianRelationship.PARENT,
    });
    expect(peopleService.createMyDependent).toHaveBeenCalledWith(ACTOR, {
      fullName: 'Lucas Silva',
      birthDate: '2020-05-10',
      relationship: GuardianRelationship.PARENT,
    });

    await controller.updateMyDependent(ACTOR, PERSON_ID, { displayName: 'Luquinhas' });
    expect(peopleService.updateMyDependent).toHaveBeenCalledWith(ACTOR, PERSON_ID, {
      displayName: 'Luquinhas',
    });

    await controller.listLinkableUsers(CHURCH_ID, { search: 'ana' });
    expect(peopleService.listLinkableUsers).toHaveBeenCalledWith(CHURCH_ID, { search: 'ana' });

    await controller.list(CHURCH_ID, { page: 1, pageSize: 20 });
    expect(peopleService.list).toHaveBeenCalledWith(CHURCH_ID, { page: 1, pageSize: 20 });

    await controller.create(CHURCH_ID, { fullName: 'Ana Paula' });
    expect(peopleService.create).toHaveBeenCalledWith(CHURCH_ID, { fullName: 'Ana Paula' });

    await controller.listPersonGuardians(CHURCH_ID, PERSON_ID);
    expect(peopleService.listPersonGuardians).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID);

    await controller.linkGuardian(CHURCH_ID, PERSON_ID, { guardianPersonId: GUARDIAN_ID });
    expect(peopleService.linkGuardian).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID, {
      guardianPersonId: GUARDIAN_ID,
    });

    await controller.updateGuardianLink(CHURCH_ID, PERSON_ID, LINK_ID, { canPickup: false });
    expect(peopleService.updateGuardianLink).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID, LINK_ID, {
      canPickup: false,
    });

    await controller.unlinkGuardian(CHURCH_ID, PERSON_ID, LINK_ID);
    expect(peopleService.unlinkGuardian).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID, LINK_ID);

    await controller.getById(CHURCH_ID, PERSON_ID);
    expect(peopleService.getById).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID);

    await controller.update(CHURCH_ID, PERSON_ID, { isActive: false });
    expect(peopleService.update).toHaveBeenCalledWith(CHURCH_ID, PERSON_ID, { isActive: false });

    await controller.getMergePreview(ACTOR, {
      targetPersonId: PERSON_ID,
      sourcePersonId: GUARDIAN_ID,
    });
    expect(peopleMergeService.getMergePreview).toHaveBeenCalledWith(ACTOR, {
      targetPersonId: PERSON_ID,
      sourcePersonId: GUARDIAN_ID,
    });

    await controller.mergePeople(ACTOR, {
      targetPersonId: PERSON_ID,
      sourcePersonId: GUARDIAN_ID,
      fieldChoices: {},
    });
    expect(peopleMergeService.mergePeople).toHaveBeenCalledWith(ACTOR, {
      targetPersonId: PERSON_ID,
      sourcePersonId: GUARDIAN_ID,
      fieldChoices: {},
    });
  });

  it('enforces ADMIN/LEADER @Roles on leadership routes and leaves /me* open to all authenticated roles', () => {
    const getRoles = (methodName: keyof PeopleController) =>
      Reflect.getMetadata(ROLES_KEY, PeopleController.prototype[methodName]) as
        ChurchRole[] | undefined;

    expect(getRoles('getMyProfile')).toBeUndefined();
    expect(getRoles('createMyProfile')).toBeUndefined();
    expect(getRoles('updateMyProfile')).toBeUndefined();
    expect(getRoles('listMyDependents')).toBeUndefined();
    expect(getRoles('createMyDependent')).toBeUndefined();
    expect(getRoles('updateMyDependent')).toBeUndefined();

    const leadershipRoles = [ChurchRole.ADMIN];
    expect(getRoles('listLinkableUsers')).toEqual(leadershipRoles);
    expect(getRoles('getMergePreview')).toEqual(leadershipRoles);
    expect(getRoles('mergePeople')).toEqual(leadershipRoles);
    expect(getRoles('list')).toEqual(leadershipRoles);
    expect(getRoles('create')).toEqual(leadershipRoles);
    expect(getRoles('listPersonGuardians')).toEqual(leadershipRoles);
    expect(getRoles('linkGuardian')).toEqual(leadershipRoles);
    expect(getRoles('updateGuardianLink')).toEqual(leadershipRoles);
    expect(getRoles('unlinkGuardian')).toEqual(leadershipRoles);
    expect(getRoles('getById')).toEqual(leadershipRoles);
    expect(getRoles('update')).toEqual(leadershipRoles);
  });
});
