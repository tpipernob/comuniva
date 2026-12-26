import {
  FamilyDtoSchema,
  LinkableUsersResponseSchema,
  MyDependentDtoSchema,
  MyDependentsResponseSchema,
  MyPersonProfileDtoSchema,
  MyPersonResponseSchema,
  PaginatedFamiliesResponseSchema,
  PaginatedPeopleResponseSchema,
  PersonDtoSchema,
  PersonFamilyDetailResponseSchema,
  PersonGuardianDtoSchema,
  PersonGuardiansResponseSchema,
  PersonRelationshipDtoSchema,
  PersonRelationshipsResponseSchema,
  RelationshipCandidatesResponseSchema,
  type AddFamilyMemberInput,
  type CreateFamilyInput,
  type CreateMyDependentInput,
  type CreateMyPersonProfileInput,
  type CreatePersonGuardianInput,
  type CreatePersonInput,
  type CreatePersonRelationshipInput,
  type FamilyDto,
  type LinkableUsersQuery,
  type LinkableUsersResponseDto,
  type ListFamiliesQuery,
  type ListPeopleQuery,
  type MyDependentDto,
  type MyDependentsResponseDto,
  type MyPersonProfileDto,
  type MyPersonResponseDto,
  type PaginatedFamiliesResponse,
  type PaginatedPeopleResponse,
  type PersonDto,
  type PersonFamilyDetailResponseDto,
  type PersonGuardianDto,
  type PersonGuardiansResponseDto,
  type PersonRelationshipDto,
  type PersonRelationshipsResponseDto,
  type RelationshipCandidatesResponseDto,
  type UpdateFamilyInput,
  type UpdateFamilyMemberInput,
  type UpdateMyDependentInput,
  type UpdateMyPersonProfileInput,
  type UpdatePersonGuardianInput,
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

export function listMyDependents(apiClient: ApiClient): Promise<MyDependentsResponseDto> {
  return apiClient.get('/people/me/dependents', MyDependentsResponseSchema);
}

export function createMyDependent(
  apiClient: ApiClient,
  input: CreateMyDependentInput,
): Promise<MyDependentDto> {
  return apiClient.post('/people/me/dependents', input, MyDependentDtoSchema);
}

export function updateMyDependent(
  apiClient: ApiClient,
  dependentId: string,
  input: UpdateMyDependentInput,
): Promise<MyDependentDto> {
  return apiClient.patch(`/people/me/dependents/${dependentId}`, input, MyDependentDtoSchema);
}

export function listPersonGuardians(
  apiClient: ApiClient,
  personId: string,
): Promise<PersonGuardiansResponseDto> {
  return apiClient.get(`/people/${personId}/guardians`, PersonGuardiansResponseSchema);
}

export function linkPersonGuardian(
  apiClient: ApiClient,
  personId: string,
  input: CreatePersonGuardianInput,
): Promise<PersonGuardianDto> {
  return apiClient.post(`/people/${personId}/guardians`, input, PersonGuardianDtoSchema);
}

export function updatePersonGuardian(
  apiClient: ApiClient,
  personId: string,
  linkId: string,
  input: UpdatePersonGuardianInput,
): Promise<PersonGuardianDto> {
  return apiClient.patch(`/people/${personId}/guardians/${linkId}`, input, PersonGuardianDtoSchema);
}

export function unlinkPersonGuardian(
  apiClient: ApiClient,
  personId: string,
  linkId: string,
): Promise<void> {
  return apiClient.delete(`/people/${personId}/guardians/${linkId}`);
}

export function buildFamiliesListPath(query: Partial<ListFamiliesQuery>): string {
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
  const qs = params.toString();
  return qs.length > 0 ? `/people/families?${qs}` : '/people/families';
}

export function getPersonFamily(
  apiClient: ApiClient,
  personId: string,
): Promise<PersonFamilyDetailResponseDto> {
  return apiClient.get(`/people/${personId}/family`, PersonFamilyDetailResponseSchema);
}

export function listFamilies(
  apiClient: ApiClient,
  query: Partial<ListFamiliesQuery> = {},
): Promise<PaginatedFamiliesResponse> {
  return apiClient.get(buildFamiliesListPath(query), PaginatedFamiliesResponseSchema);
}

export function createFamily(apiClient: ApiClient, input: CreateFamilyInput): Promise<FamilyDto> {
  return apiClient.post('/people/families', input, FamilyDtoSchema);
}

export function updateFamily(
  apiClient: ApiClient,
  familyId: string,
  input: UpdateFamilyInput,
): Promise<FamilyDto> {
  return apiClient.patch(`/people/families/${familyId}`, input, FamilyDtoSchema);
}

export function deleteFamily(apiClient: ApiClient, familyId: string): Promise<void> {
  return apiClient.delete(`/people/families/${familyId}`);
}

export function addFamilyMember(
  apiClient: ApiClient,
  familyId: string,
  input: AddFamilyMemberInput,
): Promise<FamilyDto> {
  return apiClient.post(`/people/families/${familyId}/members`, input, FamilyDtoSchema);
}

export function updateFamilyMember(
  apiClient: ApiClient,
  familyId: string,
  personId: string,
  input: UpdateFamilyMemberInput,
): Promise<FamilyDto> {
  return apiClient.patch(
    `/people/families/${familyId}/members/${personId}`,
    input,
    FamilyDtoSchema,
  );
}

export function removeFamilyMember(
  apiClient: ApiClient,
  familyId: string,
  personId: string,
): Promise<void> {
  return apiClient.delete(`/people/families/${familyId}/members/${personId}`);
}

export function listMyRelationships(apiClient: ApiClient): Promise<PersonRelationshipsResponseDto> {
  return apiClient.get('/people/me/relationships', PersonRelationshipsResponseSchema);
}

export function searchMyRelationshipCandidates(
  apiClient: ApiClient,
  search: string,
): Promise<RelationshipCandidatesResponseDto> {
  const params = new URLSearchParams({ search: search.trim() });
  return apiClient.get(
    `/people/me/relationship-candidates?${params.toString()}`,
    RelationshipCandidatesResponseSchema,
  );
}

export function createMyRelationship(
  apiClient: ApiClient,
  input: CreatePersonRelationshipInput,
): Promise<PersonRelationshipDto> {
  return apiClient.post('/people/me/relationships', input, PersonRelationshipDtoSchema);
}

export function deleteMyRelationship(apiClient: ApiClient, relationshipId: string): Promise<void> {
  return apiClient.delete(`/people/me/relationships/${relationshipId}`);
}

export function createPersonRelationship(
  apiClient: ApiClient,
  personId: string,
  input: CreatePersonRelationshipInput,
): Promise<PersonRelationshipDto> {
  return apiClient.post(`/people/${personId}/relationships`, input, PersonRelationshipDtoSchema);
}

export function deletePersonRelationship(
  apiClient: ApiClient,
  personId: string,
  relationshipId: string,
): Promise<void> {
  return apiClient.delete(`/people/${personId}/relationships/${relationshipId}`);
}
