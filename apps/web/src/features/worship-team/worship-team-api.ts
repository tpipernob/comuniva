import {
  EligibleWorshipPeopleResponseSchema,
  MyWorshipTeamResponseSchema,
  SeedDefaultWorshipFunctionsResponseSchema,
  WorshipFunctionDtoSchema,
  WorshipFunctionsResponseSchema,
  WorshipTeamMemberDtoSchema,
  WorshipTeamMemberPublicDtoSchema,
  WorshipTeamMembersListResponseSchema,
  type CreateWorshipFunctionInput,
  type CreateWorshipTeamMemberInput,
  type EligibleWorshipPeopleQuery,
  type EligibleWorshipPeopleResponseDto,
  type ListWorshipFunctionsQuery,
  type ListWorshipTeamMembersQuery,
  type MyWorshipTeamResponseDto,
  type SeedDefaultWorshipFunctionsResponseDto,
  type UpdateMyWorshipSkillsInput,
  type UpdateWorshipFunctionInput,
  type UpdateWorshipTeamMemberInput,
  type WorshipFunctionDto,
  type WorshipFunctionsResponseDto,
  type WorshipTeamMemberDto,
  type WorshipTeamMemberPublicDto,
  type WorshipTeamMembersListResponseDto,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

export function buildWorshipFunctionsPath(query: Partial<ListWorshipFunctionsQuery> = {}): string {
  const params = new URLSearchParams();
  if (query.isActive !== undefined) {
    params.set('isActive', String(query.isActive));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/worship-team/functions?${qs}` : '/worship-team/functions';
}

export function buildWorshipMembersPath(query: Partial<ListWorshipTeamMembersQuery> = {}): string {
  const params = new URLSearchParams();
  if (query.search !== undefined && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.role !== undefined) {
    params.set('role', query.role);
  }
  if (query.functionId !== undefined) {
    params.set('functionId', query.functionId);
  }
  if (query.isActive !== undefined) {
    params.set('isActive', String(query.isActive));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/worship-team/members?${qs}` : '/worship-team/members';
}

export function buildEligiblePeoplePath(query: EligibleWorshipPeopleQuery = {}): string {
  const params = new URLSearchParams();
  if (query.search !== undefined && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  const qs = params.toString();
  return qs.length > 0 ? `/worship-team/eligible-people?${qs}` : '/worship-team/eligible-people';
}

export function getMyWorshipTeam(apiClient: ApiClient): Promise<MyWorshipTeamResponseDto> {
  return apiClient.get('/worship-team/me', MyWorshipTeamResponseSchema);
}

export function updateMyWorshipSkills(
  apiClient: ApiClient,
  input: UpdateMyWorshipSkillsInput,
): Promise<WorshipTeamMemberPublicDto> {
  return apiClient.patch('/worship-team/me', input, WorshipTeamMemberPublicDtoSchema);
}

export function listWorshipFunctions(
  apiClient: ApiClient,
  query: Partial<ListWorshipFunctionsQuery> = {},
): Promise<WorshipFunctionsResponseDto> {
  return apiClient.get(buildWorshipFunctionsPath(query), WorshipFunctionsResponseSchema);
}

export function seedDefaultWorshipFunctions(
  apiClient: ApiClient,
): Promise<SeedDefaultWorshipFunctionsResponseDto> {
  return apiClient.post(
    '/worship-team/functions/seed-defaults',
    {},
    SeedDefaultWorshipFunctionsResponseSchema,
  );
}

export function createWorshipFunction(
  apiClient: ApiClient,
  input: CreateWorshipFunctionInput,
): Promise<WorshipFunctionDto> {
  return apiClient.post('/worship-team/functions', input, WorshipFunctionDtoSchema);
}

export function updateWorshipFunction(
  apiClient: ApiClient,
  id: string,
  input: UpdateWorshipFunctionInput,
): Promise<WorshipFunctionDto> {
  return apiClient.patch(`/worship-team/functions/${id}`, input, WorshipFunctionDtoSchema);
}

export function listEligibleWorshipPeople(
  apiClient: ApiClient,
  query: EligibleWorshipPeopleQuery = {},
): Promise<EligibleWorshipPeopleResponseDto> {
  return apiClient.get(buildEligiblePeoplePath(query), EligibleWorshipPeopleResponseSchema);
}

export function listWorshipTeamMembers(
  apiClient: ApiClient,
  query: Partial<ListWorshipTeamMembersQuery> = {},
): Promise<WorshipTeamMembersListResponseDto> {
  return apiClient.get(buildWorshipMembersPath(query), WorshipTeamMembersListResponseSchema);
}

export function getWorshipTeamMember(
  apiClient: ApiClient,
  id: string,
): Promise<WorshipTeamMemberDto> {
  return apiClient.get(`/worship-team/members/${id}`, WorshipTeamMemberDtoSchema);
}

export function createWorshipTeamMember(
  apiClient: ApiClient,
  input: CreateWorshipTeamMemberInput,
): Promise<WorshipTeamMemberDto> {
  return apiClient.post('/worship-team/members', input, WorshipTeamMemberDtoSchema);
}

export function updateWorshipTeamMember(
  apiClient: ApiClient,
  id: string,
  input: UpdateWorshipTeamMemberInput,
): Promise<WorshipTeamMemberDto> {
  return apiClient.patch(`/worship-team/members/${id}`, input, WorshipTeamMemberDtoSchema);
}
