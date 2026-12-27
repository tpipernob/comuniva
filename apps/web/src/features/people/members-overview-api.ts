import {
  MemberDetail360Schema,
  MembersExportResponseSchema,
  MembersOverviewSummarySchema,
  PaginatedMembersOverviewResponseSchema,
  type MemberDetail360Dto,
  type MembersExportQuery,
  type MembersExportResponseDto,
  type MembersOverviewQuery,
  type MembersOverviewSummaryDto,
  type PaginatedMembersOverviewResponse,
  type UpdateMinistriesAssignmentInput,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

function appendCommonFilterParams(
  params: URLSearchParams,
  query: Partial<MembersOverviewQuery>,
): void {
  if (query.search !== undefined && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.gender !== undefined) {
    params.set('gender', query.gender);
  }
  if (query.affiliation !== undefined) {
    params.set('affiliation', query.affiliation);
  }
  if (query.membershipStatus !== undefined) {
    params.set('membershipStatus', query.membershipStatus);
  }
  if (query.maritalStatus !== undefined) {
    params.set('maritalStatus', query.maritalStatus);
  }
  if (query.isBaptized !== undefined) {
    params.set('isBaptized', String(query.isBaptized));
  }
  if (query.birthMonth !== undefined) {
    params.set('birthMonth', String(query.birthMonth));
  }
  if (query.hasFamily !== undefined) {
    params.set('hasFamily', String(query.hasFamily));
  }
  if (query.isActive !== undefined) {
    params.set('isActive', String(query.isActive));
  }
  if (query.hasUser !== undefined) {
    params.set('hasUser', String(query.hasUser));
  }
  if (query.ministry !== undefined) {
    params.set('ministry', query.ministry);
  }
}

export function buildMembersOverviewPeoplePath(query: Partial<MembersOverviewQuery>): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) {
    params.set('page', String(query.page));
  }
  if (query.pageSize !== undefined) {
    params.set('pageSize', String(query.pageSize));
  }
  appendCommonFilterParams(params, query);
  const qs = params.toString();
  return qs.length > 0 ? `/members-overview/people?${qs}` : '/members-overview/people';
}

export function buildMembersExportPath(query: Partial<MembersExportQuery>): string {
  const params = new URLSearchParams();
  appendCommonFilterParams(params, query);
  const qs = params.toString();
  return qs.length > 0 ? `/members-overview/export?${qs}` : '/members-overview/export';
}

export function getMembersSummary(
  apiClient: ApiClient,
  month?: number,
): Promise<MembersOverviewSummaryDto> {
  const path =
    month !== undefined ? `/members-overview/summary?month=${month}` : '/members-overview/summary';
  return apiClient.get(path, MembersOverviewSummarySchema);
}

export function listMembersOverview(
  apiClient: ApiClient,
  query: Partial<MembersOverviewQuery>,
): Promise<PaginatedMembersOverviewResponse> {
  return apiClient.get(
    buildMembersOverviewPeoplePath(query),
    PaginatedMembersOverviewResponseSchema,
  );
}

export function exportMembersOverview(
  apiClient: ApiClient,
  query: Partial<MembersExportQuery>,
): Promise<MembersExportResponseDto> {
  return apiClient.get(buildMembersExportPath(query), MembersExportResponseSchema);
}

export function getMemberDetail360(
  apiClient: ApiClient,
  personId: string,
): Promise<MemberDetail360Dto> {
  return apiClient.get(`/members-overview/${personId}`, MemberDetail360Schema);
}

export function updatePersonMinistries(
  apiClient: ApiClient,
  personId: string,
  input: UpdateMinistriesAssignmentInput,
): Promise<MemberDetail360Dto> {
  return apiClient.put(`/members-overview/${personId}/ministries`, input, MemberDetail360Schema);
}
