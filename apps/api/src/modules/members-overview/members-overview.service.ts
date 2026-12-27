import { Injectable } from '@nestjs/common';
import {
  MEMBERS_EXPORT_MAX_ITEMS,
  MinistryCode,
  MinistryFilter,
  type MemberDetail360Dto,
  type MemberOverviewItemDto,
  type MembersExportQuery,
  type MembersExportResponseDto,
  type MembersOverviewQuery,
  type MembersOverviewSummaryDto,
  type MembersSummaryQuery,
  type PaginatedResponse,
  type PersonDto,
  type PersonMinistryMembershipDto,
  type UpdateMinistriesAssignmentInput,
} from '@comuniva/shared';
import type { AuthenticatedContext } from '../../common/types/authenticated-context';
import { UsersAccessService } from '../identity/users-access.service';
import {
  KidsCheckinService,
  type KidsMinistryMembershipSummary,
} from '../kids-checkin/kids-checkin.service';
import { PeopleService } from '../people/people.service';
import {
  WorshipTeamService,
  type WorshipMinistryMembershipSummary,
} from '../worship-team/worship-team.service';

@Injectable()
export class MembersOverviewService {
  constructor(
    private readonly peopleService: PeopleService,
    private readonly worshipTeamService: WorshipTeamService,
    private readonly kidsCheckinService: KidsCheckinService,
    private readonly usersAccessService: UsersAccessService,
  ) {}

  async getSummary(
    churchId: string,
    query: MembersSummaryQuery,
  ): Promise<MembersOverviewSummaryDto> {
    const referenceMonth = query.month ?? new Date().getUTCMonth() + 1;

    const [counts, worshipMemberships, kidsMemberships] = await Promise.all([
      this.peopleService.getMembershipCountsForOverview(churchId, referenceMonth),
      this.worshipTeamService.listActiveMinistryMembershipsInChurch(churchId),
      this.kidsCheckinService.listActiveMinistryMembershipsInChurch(churchId),
    ]);

    const worshipIds = new Set(worshipMemberships.map((m) => m.personId));
    const kidsIds = new Set(kidsMemberships.map((m) => m.personId));
    const servingUnion = new Set<string>([...worshipIds, ...kidsIds]);

    return {
      ...counts,
      servingTotal: servingUnion.size,
      servingWorship: worshipIds.size,
      servingKids: kidsIds.size,
      referenceMonth,
    };
  }

  async listPeople(
    churchId: string,
    query: MembersOverviewQuery,
  ): Promise<PaginatedResponse<MemberOverviewItemDto>> {
    return this.queryEnrichedPeople(churchId, query);
  }

  async exportPeople(
    churchId: string,
    query: MembersExportQuery,
  ): Promise<MembersExportResponseDto> {
    const result = await this.queryEnrichedPeople(churchId, {
      ...query,
      page: 1,
      pageSize: MEMBERS_EXPORT_MAX_ITEMS,
    });

    const sanitizedData: MemberOverviewItemDto[] = result.data.map((item) => ({
      ...item,
      notes: null,
    }));

    return {
      data: sanitizedData,
      totalItems: result.pagination.totalItems,
      truncated: result.pagination.totalItems > MEMBERS_EXPORT_MAX_ITEMS,
    };
  }

  async getDetail(churchId: string, personId: string): Promise<MemberDetail360Dto> {
    const [detail, worshipMemberships, kidsMemberships] = await Promise.all([
      this.peopleService.getPersonFullDetailForOverview(churchId, personId),
      this.worshipTeamService.listActiveMinistryMembershipsInChurch(churchId, [personId]),
      this.kidsCheckinService.listActiveMinistryMembershipsInChurch(churchId, [personId]),
    ]);

    const ministriesMap = this.buildMinistriesMap(worshipMemberships, kidsMemberships);
    const accountAccess = detail.person.userId
      ? await this.usersAccessService.getUserAccessSummaryInChurch(churchId, detail.person.userId)
      : detail.person.email
        ? await this.usersAccessService.getUserAccessSummaryByEmailInChurch(
            churchId,
            detail.person.email,
          )
        : null;

    return {
      person: detail.person,
      family: detail.family,
      guardians: detail.guardians,
      dependents: detail.dependents,
      relationships: detail.relationships,
      ministries: ministriesMap.get(personId) ?? [],
      accountAccess,
    };
  }

  async updatePersonMinistries(
    actor: AuthenticatedContext,
    personId: string,
    input: UpdateMinistriesAssignmentInput,
  ): Promise<MemberDetail360Dto> {
    await this.usersAccessService.updatePersonMinistries(actor, personId, input);
    return this.getDetail(actor.churchId, personId);
  }

  private async queryEnrichedPeople(
    churchId: string,
    query: MembersOverviewQuery,
  ): Promise<PaginatedResponse<MemberOverviewItemDto>> {
    const { ministry, ...peopleQuery } = query;

    if (!ministry) {
      const pageResult = await this.peopleService.listPeopleForOverview(churchId, peopleQuery);
      if (pageResult.data.length === 0) {
        return { data: [], pagination: pageResult.pagination };
      }

      const pagePersonIds = pageResult.data.map((person) => person.id);
      const [worshipMemberships, kidsMemberships] = await Promise.all([
        this.worshipTeamService.listActiveMinistryMembershipsInChurch(churchId, pagePersonIds),
        this.kidsCheckinService.listActiveMinistryMembershipsInChurch(churchId, pagePersonIds),
      ]);

      const ministriesMap = this.buildMinistriesMap(worshipMemberships, kidsMemberships);
      return {
        data: this.attachMinistries(pageResult.data, ministriesMap),
        pagination: pageResult.pagination,
      };
    }

    if (ministry === MinistryFilter.WORSHIP) {
      const worshipMemberships =
        await this.worshipTeamService.listActiveMinistryMembershipsInChurch(churchId);
      const worshipIds = [...new Set(worshipMemberships.map((m) => m.personId))];
      if (worshipIds.length === 0) {
        return this.emptyPage(peopleQuery.page, peopleQuery.pageSize);
      }

      const pageResult = await this.peopleService.listPeopleForOverview(churchId, {
        ...peopleQuery,
        personIds: worshipIds,
      });
      if (pageResult.data.length === 0) {
        return { data: [], pagination: pageResult.pagination };
      }

      const pagePersonIds = pageResult.data.map((person) => person.id);
      const kidsMemberships = await this.kidsCheckinService.listActiveMinistryMembershipsInChurch(
        churchId,
        pagePersonIds,
      );
      const ministriesMap = this.buildMinistriesMap(worshipMemberships, kidsMemberships);

      return {
        data: this.attachMinistries(pageResult.data, ministriesMap),
        pagination: pageResult.pagination,
      };
    }

    if (ministry === MinistryFilter.KIDS) {
      const kidsMemberships =
        await this.kidsCheckinService.listActiveMinistryMembershipsInChurch(churchId);
      const kidsIds = [...new Set(kidsMemberships.map((m) => m.personId))];
      if (kidsIds.length === 0) {
        return this.emptyPage(peopleQuery.page, peopleQuery.pageSize);
      }

      const pageResult = await this.peopleService.listPeopleForOverview(churchId, {
        ...peopleQuery,
        personIds: kidsIds,
      });
      if (pageResult.data.length === 0) {
        return { data: [], pagination: pageResult.pagination };
      }

      const pagePersonIds = pageResult.data.map((person) => person.id);
      const worshipMemberships =
        await this.worshipTeamService.listActiveMinistryMembershipsInChurch(
          churchId,
          pagePersonIds,
        );
      const ministriesMap = this.buildMinistriesMap(worshipMemberships, kidsMemberships);

      return {
        data: this.attachMinistries(pageResult.data, ministriesMap),
        pagination: pageResult.pagination,
      };
    }

    const [worshipMemberships, kidsMemberships] = await Promise.all([
      this.worshipTeamService.listActiveMinistryMembershipsInChurch(churchId),
      this.kidsCheckinService.listActiveMinistryMembershipsInChurch(churchId),
    ]);

    const servingIds = [
      ...new Set([
        ...worshipMemberships.map((m) => m.personId),
        ...kidsMemberships.map((m) => m.personId),
      ]),
    ];

    if (ministry === MinistryFilter.ANY) {
      if (servingIds.length === 0) {
        return this.emptyPage(peopleQuery.page, peopleQuery.pageSize);
      }

      const pageResult = await this.peopleService.listPeopleForOverview(churchId, {
        ...peopleQuery,
        personIds: servingIds,
      });
      const ministriesMap = this.buildMinistriesMap(worshipMemberships, kidsMemberships);

      return {
        data: this.attachMinistries(pageResult.data, ministriesMap),
        pagination: pageResult.pagination,
      };
    }

    // MinistryFilter.NONE
    const pageResult = await this.peopleService.listPeopleForOverview(churchId, {
      ...peopleQuery,
      ...(servingIds.length > 0 ? { excludePersonIds: servingIds } : {}),
    });

    return {
      data: pageResult.data.map((person) => ({ ...person, ministries: [] })),
      pagination: pageResult.pagination,
    };
  }

  private buildMinistriesMap(
    worshipMemberships: WorshipMinistryMembershipSummary[],
    kidsMemberships: KidsMinistryMembershipSummary[],
  ): Map<string, PersonMinistryMembershipDto[]> {
    const map = new Map<string, PersonMinistryMembershipDto[]>();

    for (const worship of worshipMemberships) {
      const list = map.get(worship.personId) ?? [];
      list.push({
        ministry: MinistryCode.WORSHIP,
        role: worship.role,
        skills: worship.skills,
      });
      map.set(worship.personId, list);
    }

    for (const kids of kidsMemberships) {
      const list = map.get(kids.personId) ?? [];
      list.push({
        ministry: MinistryCode.KIDS,
        role: kids.role,
        skills: [],
      });
      map.set(kids.personId, list);
    }

    return map;
  }

  private attachMinistries(
    people: PersonDto[],
    ministriesMap: Map<string, PersonMinistryMembershipDto[]>,
  ): MemberOverviewItemDto[] {
    return people.map((person) => ({
      ...person,
      ministries: ministriesMap.get(person.id) ?? [],
    }));
  }

  private emptyPage(page: number, pageSize: number): PaginatedResponse<MemberOverviewItemDto> {
    return {
      data: [],
      pagination: {
        page,
        pageSize,
        totalItems: 0,
        totalPages: 0,
      },
    };
  }
}
