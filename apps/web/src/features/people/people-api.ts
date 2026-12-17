import {
  LinkableUsersResponseSchema,
  MyPersonProfileDtoSchema,
  MyPersonResponseSchema,
  PaginatedPeopleResponseSchema,
  PersonDtoSchema,
  type CreateMyPersonProfileInput,
  type CreatePersonInput,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListPeopleQuery,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedPeopleResponse,
  type PersonDto,
  type UpdateMyPersonProfileInput,
  type UpdatePersonInput,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

export function buildPeopleListPath(query: Partial<ListPeopleQuery>): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) {
    params.set('page', String(query.page));
  }
  if (query.pageSize !== undefined) {
    params.set('pageSize', String(query.pageSize));
  }
  if (query.search !== undefined && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.gender !== undefined) {
    params.set('gender', query.gender);
  }
  if (query.isActive !== undefined) {
    params.set('isActive', String(query.isActive));
  }
  if (query.hasUser !== undefined) {
    params.set('hasUser', String(query.hasUser));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/people?${qs}` : '/people';
}

export function buildLinkableUsersPath(query: LinkableUsersQuery = {}): string {
  const params = new URLSearchParams();
  if (query.search !== undefined && query.search.trim().length > 0) {
    params.set('search', query.search.trim());
  }
  if (query.includeUserId !== undefined) {
    params.set('includeUserId', query.includeUserId);
  }
  const qs = params.toString();
  return qs.length > 0 ? `/people/linkable-users?${qs}` : '/people/linkable-users';
}

export function listPeople(
  apiClient: ApiClient,
  query: Partial<ListPeopleQuery>,
): Promise<PaginatedPeopleResponse> {
  return apiClient.get(buildPeopleListPath(query), PaginatedPeopleResponseSchema);
}

export function getPerson(apiClient: ApiClient, id: string): Promise<PersonDto> {
  return apiClient.get(`/people/${id}`, PersonDtoSchema);
}

export function createPerson(apiClient: ApiClient, input: CreatePersonInput): Promise<PersonDto> {
  return apiClient.post('/people', input, PersonDtoSchema);
}

export function updatePerson(
  apiClient: ApiClient,
  id: string,
  input: UpdatePersonInput,
): Promise<PersonDto> {
  return apiClient.patch(`/people/${id}`, input, PersonDtoSchema);
}

export function listLinkableUsers(
  apiClient: ApiClient,
  query: LinkableUsersQuery = {},
): Promise<LinkableUsersResponseDto> {
  return apiClient.get(buildLinkableUsersPath(query), LinkableUsersResponseSchema);
}

export function getMyProfile(apiClient: ApiClient): Promise<MyPersonResponseDto> {
  return apiClient.get('/people/me', MyPersonResponseSchema);
}

export function createMyProfile(
  apiClient: ApiClient,
  input: CreateMyPersonProfileInput,
): Promise<MyPersonProfileDto> {
  return apiClient.post('/people/me', input, MyPersonProfileDtoSchema);
}

export function updateMyProfile(
  apiClient: ApiClient,
  input: UpdateMyPersonProfileInput,
): Promise<MyPersonProfileDto> {
  return apiClient.patch('/people/me', input, MyPersonProfileDtoSchema);
}
