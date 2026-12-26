import { HttpStatus } from '@nestjs/common';
import {
  ChurchRole,
  ErrorCode,
  KidsTeamRole,
  MEMBERS_EXPORT_MAX_ITEMS,
  MinistryCode,
  MinistryFilter,
  PersonAffiliation,
  PersonMembershipStatus,
  WorshipTeamRole,
  type FamilyDto,
  type PersonDto,
  type PersonGuardianDto,
} from '@comuniva/shared';
import { AppException } from '../../common/errors/app.exception';
import type { UsersAccessService } from '../identity/users-access.service';
import type { KidsCheckinService } from '../kids-checkin/kids-checkin.service';
import type { PeopleService } from '../people/people.service';
import type { WorshipTeamService } from '../worship-team/worship-team.service';
import { MembersOverviewService } from './members-overview.service';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_A_ID = '550e8400-e29b-41d4-a716-446655440011';
const PERSON_B_ID = '550e8400-e29b-41d4-a716-446655440012';
const PERSON_C_ID = '550e8400-e29b-41d4-a716-446655440013';

function makePerson(id: string, overrides: Partial<PersonDto> = {}): PersonDto {
  return {
    id,
    churchId: CHURCH_ID,
    userId: null,
    fullName: `Pessoa ${id.slice(-2)}`,
    displayName: null,
    gender: null,
    birthDate: null,
    affiliation: PersonAffiliation.CHURCH,
    membershipStatus: PersonMembershipStatus.MEMBER,
    maritalStatus: null,
    isBaptized: true,
    baptismDate: null,
    joinedChurchAt: null,
    addressZipCode: null,
    addressStreet: null,
    addressNumber: null,
    addressComplement: null,
    addressNeighborhood: null,
    addressCity: null,
    addressState: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    email: null,
    phone: null,
    notes: 'Nota interna confidencial',
    isActive: true,
    linkedUser: null,
    family: null,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    ...overrides,
  };
}

describe('MembersOverviewService', () => {
  let peopleService: jest.Mocked<
    Pick<
      PeopleService,
      'getMembershipCountsForOverview' | 'listPeopleForOverview' | 'getPersonFullDetailForOverview'
    >
  >;
  let worshipTeamService: jest.Mocked<
    Pick<WorshipTeamService, 'listActiveMinistryMembershipsInChurch'>
  >;
  let kidsCheckinService: jest.Mocked<
    Pick<KidsCheckinService, 'listActiveMinistryMembershipsInChurch'>
  >;
  let usersAccessService: jest.Mocked<
    Pick<UsersAccessService, 'getUserAccessSummaryInChurch' | 'getUserAccessSummaryByEmailInChurch'>
  >;
  let service: MembersOverviewService;

  beforeEach(() => {
    peopleService = {
      getMembershipCountsForOverview: jest.fn(),
      listPeopleForOverview: jest.fn(),
      getPersonFullDetailForOverview: jest.fn(),
    };
    worshipTeamService = {
      listActiveMinistryMembershipsInChurch: jest.fn(),
    };
    kidsCheckinService = {
      listActiveMinistryMembershipsInChurch: jest.fn(),
    };
    usersAccessService = {
      getUserAccessSummaryInChurch: jest.fn(),
      getUserAccessSummaryByEmailInChurch: jest.fn(),
    };
    service = new MembersOverviewService(
      peopleService as unknown as PeopleService,
      worshipTeamService as unknown as WorshipTeamService,
      kidsCheckinService as unknown as KidsCheckinService,
      usersAccessService as unknown as UsersAccessService,
    );
  });

  describe('getSummary', () => {
    it('deduplicates dual-ministry members in servingTotal and respects month override', async () => {
      peopleService.getMembershipCountsForOverview.mockResolvedValue({
        totalActive: 10,
        members: 6,
        attendees: 3,
        visitors: 1,
        baptized: 5,
        familiesWithActiveMembers: 3,
        birthdaysThisMonth: 2,
      });
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValue([
        { personId: PERSON_A_ID, role: WorshipTeamRole.MINISTER, skills: ['Voz'] },
        { personId: PERSON_B_ID, role: WorshipTeamRole.MEMBER, skills: ['Guitarra'] },
      ]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValue([
        { personId: PERSON_A_ID, role: KidsTeamRole.VOLUNTEER },
        { personId: PERSON_C_ID, role: KidsTeamRole.LEADER },
      ]);

      const summary = await service.getSummary(CHURCH_ID, { month: 4 });

      expect(peopleService.getMembershipCountsForOverview).toHaveBeenCalledWith(CHURCH_ID, 4);
      expect(summary).toEqual({
        totalActive: 10,
        members: 6,
        attendees: 3,
        visitors: 1,
        baptized: 5,
        familiesWithActiveMembers: 3,
        birthdaysThisMonth: 2,
        servingTotal: 3,
        servingWorship: 2,
        servingKids: 2,
        referenceMonth: 4,
      });
    });

    it('defaults referenceMonth to current UTC month when omitted', async () => {
      const expectedMonth = new Date().getUTCMonth() + 1;
      peopleService.getMembershipCountsForOverview.mockResolvedValue({
        totalActive: 0,
        members: 0,
        attendees: 0,
        visitors: 0,
        baptized: 0,
        familiesWithActiveMembers: 0,
        birthdaysThisMonth: 0,
      });
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValue([]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValue([]);

      const summary = await service.getSummary(CHURCH_ID, {});
      expect(summary.referenceMonth).toBe(expectedMonth);
      expect(peopleService.getMembershipCountsForOverview).toHaveBeenCalledWith(
        CHURCH_ID,
        expectedMonth,
      );
    });
  });

  describe('listPeople', () => {
    it('enriches page items in batch without calling ministry services when page is empty', async () => {
      peopleService.listPeopleForOverview.mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      });

      const empty = await service.listPeople(CHURCH_ID, { page: 1, pageSize: 20 });
      expect(empty.data).toEqual([]);
      expect(worshipTeamService.listActiveMinistryMembershipsInChurch).not.toHaveBeenCalled();
      expect(kidsCheckinService.listActiveMinistryMembershipsInChurch).not.toHaveBeenCalled();

      peopleService.listPeopleForOverview.mockResolvedValue({
        data: [makePerson(PERSON_A_ID), makePerson(PERSON_B_ID)],
        pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
      });
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValue([
        { personId: PERSON_A_ID, role: WorshipTeamRole.MINISTER, skills: ['Voz'] },
      ]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValue([
        { personId: PERSON_A_ID, role: KidsTeamRole.VOLUNTEER },
      ]);

      const result = await service.listPeople(CHURCH_ID, { page: 1, pageSize: 20 });
      expect(result.data[0]?.ministries).toEqual([
        { ministry: MinistryCode.WORSHIP, role: 'MINISTER', skills: ['Voz'] },
        { ministry: MinistryCode.KIDS, role: 'VOLUNTEER', skills: [] },
      ]);
      expect(result.data[1]?.ministries).toEqual([]);
      expect(worshipTeamService.listActiveMinistryMembershipsInChurch).toHaveBeenCalledWith(
        CHURCH_ID,
        [PERSON_A_ID, PERSON_B_ID],
      );
      expect(kidsCheckinService.listActiveMinistryMembershipsInChurch).toHaveBeenCalledWith(
        CHURCH_ID,
        [PERSON_A_ID, PERSON_B_ID],
      );
    });

    it('filters by WORSHIP, short-circuits when empty, and enriches cross-ministry badges', async () => {
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([]);
      const empty = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.WORSHIP,
      });
      expect(empty.data).toEqual([]);
      expect(peopleService.listPeopleForOverview).not.toHaveBeenCalled();

      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_A_ID, role: WorshipTeamRole.LEADER, skills: ['Piano'] },
      ]);
      peopleService.listPeopleForOverview.mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      });
      const noMatch = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.WORSHIP,
        search: 'inexistente',
      });
      expect(noMatch.data).toEqual([]);
      expect(kidsCheckinService.listActiveMinistryMembershipsInChurch).not.toHaveBeenCalled();

      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_A_ID, role: WorshipTeamRole.LEADER, skills: ['Piano'] },
      ]);
      peopleService.listPeopleForOverview.mockResolvedValueOnce({
        data: [makePerson(PERSON_A_ID)],
        pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      });
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_A_ID, role: KidsTeamRole.VOLUNTEER },
      ]);

      const result = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.WORSHIP,
      });
      expect(peopleService.listPeopleForOverview).toHaveBeenLastCalledWith(
        CHURCH_ID,
        expect.objectContaining({ personIds: [PERSON_A_ID] }),
      );
      expect(result.data[0]?.ministries).toHaveLength(2);
    });

    it('filters by KIDS, short-circuits when empty, and enriches cross-ministry badges', async () => {
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([]);
      const empty = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.KIDS,
      });
      expect(empty.data).toEqual([]);
      expect(peopleService.listPeopleForOverview).not.toHaveBeenCalled();

      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_C_ID, role: KidsTeamRole.MEDIA },
      ]);
      peopleService.listPeopleForOverview.mockResolvedValueOnce({
        data: [makePerson(PERSON_C_ID)],
        pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      });
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([]);

      const result = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.KIDS,
      });
      expect(result.data[0]?.ministries).toEqual([
        { ministry: MinistryCode.KIDS, role: 'MEDIA', skills: [] },
      ]);

      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_C_ID, role: KidsTeamRole.MEDIA },
      ]);
      peopleService.listPeopleForOverview.mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      });
      const noMatch = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.KIDS,
        search: 'nada',
      });
      expect(noMatch.data).toEqual([]);
    });

    it('filters by ANY and NONE reusing already-fetched ministry lists', async () => {
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([]);
      const emptyAny = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.ANY,
      });
      expect(emptyAny.data).toEqual([]);
      expect(peopleService.listPeopleForOverview).not.toHaveBeenCalled();

      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_A_ID, role: WorshipTeamRole.MEMBER, skills: ['Baixo'] },
      ]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_C_ID, role: KidsTeamRole.VOLUNTEER },
      ]);
      peopleService.listPeopleForOverview.mockResolvedValueOnce({
        data: [makePerson(PERSON_A_ID), makePerson(PERSON_C_ID)],
        pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
      });

      const anyRes = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.ANY,
      });
      expect(peopleService.listPeopleForOverview).toHaveBeenLastCalledWith(
        CHURCH_ID,
        expect.objectContaining({ personIds: [PERSON_A_ID, PERSON_C_ID] }),
      );
      expect(anyRes.data[0]?.ministries).toHaveLength(1);
      expect(anyRes.data[1]?.ministries).toHaveLength(1);

      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([
        { personId: PERSON_A_ID, role: WorshipTeamRole.MEMBER, skills: [] },
      ]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValueOnce([]);
      peopleService.listPeopleForOverview.mockResolvedValueOnce({
        data: [makePerson(PERSON_B_ID)],
        pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      });

      const noneRes = await service.listPeople(CHURCH_ID, {
        page: 1,
        pageSize: 20,
        ministry: MinistryFilter.NONE,
      });
      expect(peopleService.listPeopleForOverview).toHaveBeenLastCalledWith(
        CHURCH_ID,
        expect.objectContaining({ excludePersonIds: [PERSON_A_ID] }),
      );
      expect(noneRes.data[0]?.ministries).toEqual([]);
    });
  });

  describe('exportPeople', () => {
    it('strips internal notes and flags truncated when totalItems exceeds export max', async () => {
      peopleService.listPeopleForOverview.mockResolvedValue({
        data: [makePerson(PERSON_A_ID, { notes: 'Segredo interno' })],
        pagination: {
          page: 1,
          pageSize: MEMBERS_EXPORT_MAX_ITEMS,
          totalItems: MEMBERS_EXPORT_MAX_ITEMS + 5,
          totalPages: 2,
        },
      });
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValue([]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValue([]);

      const exported = await service.exportPeople(CHURCH_ID, {});

      expect(exported.totalItems).toBe(MEMBERS_EXPORT_MAX_ITEMS + 5);
      expect(exported.truncated).toBe(true);
      expect(exported.data[0]?.notes).toBeNull();
    });
  });

  describe('getDetail', () => {
    it('returns full 360 detail and propagates NOT_FOUND from PeopleService', async () => {
      const family: FamilyDto = {
        id: '550e8400-e29b-41d4-a716-446655440099',
        churchId: CHURCH_ID,
        name: 'Família A',
        notes: null,
        members: [],
        createdAt: '2026-12-20T12:00:00.000Z',
        updatedAt: '2026-12-20T12:00:00.000Z',
      };
      const guardians: PersonGuardianDto[] = [];
      const dependents: PersonGuardianDto[] = [];

      peopleService.getPersonFullDetailForOverview.mockResolvedValue({
        person: makePerson(PERSON_A_ID),
        family,
        guardians,
        dependents,
        relationships: [],
      });
      worshipTeamService.listActiveMinistryMembershipsInChurch.mockResolvedValue([
        { personId: PERSON_A_ID, role: WorshipTeamRole.MINISTER, skills: ['Voz'] },
      ]);
      kidsCheckinService.listActiveMinistryMembershipsInChurch.mockResolvedValue([
        { personId: PERSON_A_ID, role: KidsTeamRole.VOLUNTEER },
      ]);

      const detail = await service.getDetail(CHURCH_ID, PERSON_A_ID);
      expect(detail.family?.name).toBe('Família A');
      expect(detail.accountAccess).toBeNull();
      expect(detail.ministries).toEqual([
        { ministry: MinistryCode.WORSHIP, role: 'MINISTER', skills: ['Voz'] },
        { ministry: MinistryCode.KIDS, role: 'VOLUNTEER', skills: [] },
      ]);

      const userId = '550e8400-e29b-41d4-a716-446655440077';
      peopleService.getPersonFullDetailForOverview.mockResolvedValue({
        person: makePerson(PERSON_A_ID, { userId }),
        family,
        guardians,
        dependents,
        relationships: [],
      });
      usersAccessService.getUserAccessSummaryInChurch.mockResolvedValue({
        userId,
        email: 'pessoa@igreja.com',
        role: ChurchRole.LEADER,
        isActive: true,
        hasLoggedIn: true,
      });
      const detailWithAccess = await service.getDetail(CHURCH_ID, PERSON_A_ID);
      expect(detailWithAccess.accountAccess).toEqual({
        userId,
        email: 'pessoa@igreja.com',
        role: ChurchRole.LEADER,
        isActive: true,
        hasLoggedIn: true,
      });

      // Fallback by email when userId is still null (pending pre-registration)
      peopleService.getPersonFullDetailForOverview.mockResolvedValue({
        person: makePerson(PERSON_A_ID, { userId: null, email: 'pendente@igreja.com' }),
        family,
        guardians,
        dependents,
        relationships: [],
      });
      usersAccessService.getUserAccessSummaryByEmailInChurch.mockResolvedValue({
        userId,
        email: 'pendente@igreja.com',
        role: ChurchRole.LEADER,
        isActive: true,
        hasLoggedIn: false,
      });
      const detailPendingByEmail = await service.getDetail(CHURCH_ID, PERSON_A_ID);
      expect(usersAccessService.getUserAccessSummaryByEmailInChurch).toHaveBeenCalledWith(
        CHURCH_ID,
        'pendente@igreja.com',
      );
      expect(detailPendingByEmail.accountAccess).toEqual({
        userId,
        email: 'pendente@igreja.com',
        role: ChurchRole.LEADER,
        isActive: true,
        hasLoggedIn: false,
      });

      peopleService.getPersonFullDetailForOverview.mockRejectedValue(
        new AppException(ErrorCode.NOT_FOUND, 'Pessoa não encontrada.', HttpStatus.NOT_FOUND),
      );
      await expect(service.getDetail(CHURCH_ID, PERSON_B_ID)).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
    });
  });
});
