import type {
  AddFamilyMemberInput,
  ApproveMyDependentLinkRequestInput,
  CreateFamilyInput,
  CreateFamilyInvitationInput,
  CreateMyDependentInput,
  CreateMyDependentLinkRequestInput,
  CreateMyFamilyInput,
  CreateMyPersonProfileInput,
  CreatePersonGuardianInput,
  CreatePersonInput,
  CreatePersonRelationshipInput,
  LinkableUsersQuery,
  ListFamiliesQuery,
  ListPeopleQuery,
  MergePeopleInput,
  PersonMergePreviewQuery,
  UpdateFamilyInput,
  UpdateFamilyMemberInput,
  UpdateMyDependentInput,
  UpdateMyFamilyInput,
  UpdateMyPersonProfileInput,
  UpdatePersonGuardianInput,
  UpdatePersonInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import { membersOverviewKeys } from './members-overview-hooks';
import {
  acceptFamilyInvitationByCode,
  acceptFamilyInvitationById,
  addFamilyMember,
  approveDependentLinkRequestByAdmin,
  approveMyDependentLinkRequest,
  cancelFamilyInvitation,
  cancelMyDependentLinkRequest,
  createFamily,
  createFamilyInvitation,
  createMyDependent,
  createMyDependentLinkRequest,
  createMyFamily,
  createMyProfile,
  createMyRelationship,
  createPerson,
  createPersonRelationship,
  declineFamilyInvitation,
  deleteFamily,
  deleteMyRelationship,
  deletePersonRelationship,
  getMyFamilyHub,
  getMyProfile,
  getPersonFamily,
  getPersonMergePreview,
  leaveMyFamily,
  linkPersonGuardian,
  listFamilies,
  listLinkableUsers,
  listMyDependents,
  listMyRelationships,
  listPendingDependentLinkRequests,
  listPeople,
  listPersonGuardians,
  mergePeople,
  previewFamilyInvitationByCode,
  rejectDependentLinkRequestByAdmin,
  rejectMyDependentLinkRequest,
  removeFamilyMember,
  revokeMyDependentExternalGuardian,
  searchFamilyInviteCandidates,
  searchMyRelationshipCandidates,
  unlinkPersonGuardian,
  updateFamily,
  updateFamilyMember,
  updateMyDependent,
  updateMyFamily,
  updateMyProfile,
  updatePerson,
  updatePersonGuardian,
} from './people-api';

export const peopleKeys = {
  all: ['people'] as const,
  lists: () => [...peopleKeys.all, 'list'] as const,
  list: (query: Partial<ListPeopleQuery>) => [...peopleKeys.lists(), query] as const,
  linkableUsers: (query: LinkableUsersQuery) =>
    [...peopleKeys.all, 'linkable-users', query] as const,
  me: () => [...peopleKeys.all, 'me'] as const,
  myDependents: () => [...peopleKeys.all, 'me', 'dependents'] as const,
  myFamily: () => [...peopleKeys.all, 'me', 'family'] as const,
  myFamilyInviteCandidates: (search: string, scope: 'family' | 'guardian') =>
    [...peopleKeys.all, 'me', 'family', 'invite-candidates', scope, search] as const,
  familyInviteCodePreview: (code: string) =>
    [...peopleKeys.all, 'me', 'family', 'invite-preview', code] as const,
  pendingDependentLinkRequests: () => [...peopleKeys.all, 'dependent-link-requests'] as const,
  myRelationships: () => [...peopleKeys.all, 'me', 'relationships'] as const,
  myRelationshipCandidates: (search: string) =>
    [...peopleKeys.all, 'me', 'relationship-candidates', search] as const,
  guardians: (personId: string) => [...peopleKeys.all, 'guardians', personId] as const,
  personFamily: (personId: string) => [...peopleKeys.all, 'family', personId] as const,
  families: () => [...peopleKeys.all, 'families'] as const,
  familiesList: (query: Partial<ListFamiliesQuery>) => [...peopleKeys.families(), query] as const,
  mergePreview: (targetPersonId: string, sourcePersonId: string) =>
    [...peopleKeys.all, 'merge-preview', targetPersonId, sourcePersonId] as const,
};

export function usePeopleListQuery(query: Partial<ListPeopleQuery>, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.list(query),
    queryFn: () => listPeople(apiClient, query),
    enabled,
  });
}

export function useLinkableUsersQuery(query: LinkableUsersQuery, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.linkableUsers(query),
    queryFn: () => listLinkableUsers(apiClient, query),
    enabled,
  });
}

export function useMyProfileQuery() {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.me(),
    queryFn: () => getMyProfile(apiClient),
  });
}

export function useMyDependentsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.myDependents(),
    queryFn: () => listMyDependents(apiClient),
    enabled,
  });
}

export function usePersonGuardiansQuery(personId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.guardians(personId ?? ''),
    queryFn: () => listPersonGuardians(apiClient, personId!),
    enabled: enabled && personId !== null,
  });
}

export function useCreatePersonMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePersonInput) => createPerson(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useUpdatePersonMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePersonInput }) =>
      updatePerson(apiClient, id, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useCreateMyProfileMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMyPersonProfileInput) => createMyProfile(apiClient, input),
    onSuccess: async (person) => {
      queryClient.setQueryData(peopleKeys.me(), { person });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useUpdateMyProfileMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateMyPersonProfileInput) => updateMyProfile(apiClient, input),
    onSuccess: async (person) => {
      queryClient.setQueryData(peopleKeys.me(), { person });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useCreateMyDependentMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMyDependentInput) => createMyDependent(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.myDependents() }),
        queryClient.invalidateQueries({ queryKey: peopleKeys.myFamily() }),
        queryClient.invalidateQueries({ queryKey: peopleKeys.me() }),
        queryClient.invalidateQueries({ queryKey: peopleKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'access'] }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'me', 'checkins'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useUpdateMyDependentMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ dependentId, input }: { dependentId: string; input: UpdateMyDependentInput }) =>
      updateMyDependent(apiClient, dependentId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.myDependents() }),
        queryClient.invalidateQueries({ queryKey: peopleKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'access'] }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'me', 'checkins'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useLinkPersonGuardianMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ personId, input }: { personId: string; input: CreatePersonGuardianInput }) =>
      linkPersonGuardian(apiClient, personId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'access'] }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'me', 'checkins'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function useUpdatePersonGuardianMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      personId,
      linkId,
      input,
    }: {
      personId: string;
      linkId: string;
      input: UpdatePersonGuardianInput;
    }) => updatePersonGuardian(apiClient, personId, linkId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useUnlinkPersonGuardianMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ personId, linkId }: { personId: string; linkId: string }) =>
      unlinkPersonGuardian(apiClient, personId, linkId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'access'] }),
        queryClient.invalidateQueries({ queryKey: ['kids', 'me', 'checkins'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });
}

export function usePersonFamilyQuery(personId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.personFamily(personId ?? ''),
    queryFn: () => getPersonFamily(apiClient, personId!),
    enabled: enabled && personId !== null,
  });
}

export function useFamiliesListQuery(query: Partial<ListFamiliesQuery> = {}, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.familiesList(query),
    queryFn: () => listFamilies(apiClient, query),
    enabled,
  });
}

export function useCreateFamilyMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateFamilyInput) => createFamily(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useUpdateFamilyMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ familyId, input }: { familyId: string; input: UpdateFamilyInput }) =>
      updateFamily(apiClient, familyId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useDeleteFamilyMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (familyId: string) => deleteFamily(apiClient, familyId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useAddFamilyMemberMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ familyId, input }: { familyId: string; input: AddFamilyMemberInput }) =>
      addFamilyMember(apiClient, familyId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useUpdateFamilyMemberMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      familyId,
      personId,
      input,
    }: {
      familyId: string;
      personId: string;
      input: UpdateFamilyMemberInput;
    }) => updateFamilyMember(apiClient, familyId, personId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useRemoveFamilyMemberMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ familyId, personId }: { familyId: string; personId: string }) =>
      removeFamilyMember(apiClient, familyId, personId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useMyRelationshipsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.myRelationships(),
    queryFn: () => listMyRelationships(apiClient),
    enabled,
  });
}

export function useMyRelationshipCandidatesQuery(search: string, enabled = true) {
  const { apiClient } = useAuth();
  const trimmed = search.trim();
  return useQuery({
    queryKey: peopleKeys.myRelationshipCandidates(trimmed),
    queryFn: () => searchMyRelationshipCandidates(apiClient, trimmed),
    enabled: enabled && trimmed.length >= 3,
  });
}

export function useCreateMyRelationshipMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePersonRelationshipInput) => createMyRelationship(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useDeleteMyRelationshipMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (relationshipId: string) => deleteMyRelationship(apiClient, relationshipId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useCreatePersonRelationshipMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ personId, input }: { personId: string; input: CreatePersonRelationshipInput }) =>
      createPersonRelationship(apiClient, personId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

export function useDeletePersonRelationshipMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ personId, relationshipId }: { personId: string; relationshipId: string }) =>
      deletePersonRelationship(apiClient, personId, relationshipId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
      ]);
    },
  });
}

// --- Family Self-Service, Invitations & Dependent Link Requests (BL-014) ---

async function invalidateFamilySelfQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: peopleKeys.me() }),
    queryClient.invalidateQueries({ queryKey: peopleKeys.myFamily() }),
    queryClient.invalidateQueries({ queryKey: peopleKeys.myDependents() }),
    queryClient.invalidateQueries({ queryKey: peopleKeys.pendingDependentLinkRequests() }),
    queryClient.invalidateQueries({ queryKey: peopleKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: peopleKeys.families() }),
    queryClient.invalidateQueries({ queryKey: ['kids', 'access'] }),
    queryClient.invalidateQueries({ queryKey: ['kids', 'me', 'checkins'] }),
    queryClient.invalidateQueries({ queryKey: ['kids', 'dependent-link-requests'] }),
    queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
  ]);
}

export function useMyFamilyHubQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.myFamily(),
    queryFn: () => getMyFamilyHub(apiClient),
    enabled,
  });
}

export function useCreateMyFamilyMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMyFamilyInput) => createMyFamily(apiClient, input),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useUpdateMyFamilyMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMyFamilyInput) => updateMyFamily(apiClient, input),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useLeaveMyFamilyMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => leaveMyFamily(apiClient),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useFamilyInviteCandidatesQuery(
  search: string,
  scope: 'family' | 'guardian',
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.myFamilyInviteCandidates(search, scope),
    queryFn: () => searchFamilyInviteCandidates(apiClient, search, scope),
    enabled: enabled && search.trim().length >= 3,
  });
}

export function useCreateFamilyInvitationMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFamilyInvitationInput) => createFamilyInvitation(apiClient, input),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function usePreviewFamilyInvitationByCodeQuery(code: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.familyInviteCodePreview(code ?? ''),
    queryFn: () => previewFamilyInvitationByCode(apiClient, code!),
    enabled: enabled && Boolean(code && code.trim().length >= 6),
    retry: false,
  });
}

export function useAcceptFamilyInvitationByIdMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => acceptFamilyInvitationById(apiClient, invitationId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useAcceptFamilyInvitationByCodeMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => acceptFamilyInvitationByCode(apiClient, code),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useDeclineFamilyInvitationMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => declineFamilyInvitation(apiClient, invitationId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useCancelFamilyInvitationMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => cancelFamilyInvitation(apiClient, invitationId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useRevokeMyDependentExternalGuardianMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ dependentId, linkId }: { dependentId: string; linkId: string }) =>
      revokeMyDependentExternalGuardian(apiClient, dependentId, linkId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useCreateMyDependentLinkRequestMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateMyDependentLinkRequestInput) =>
      createMyDependentLinkRequest(apiClient, input),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useApproveMyDependentLinkRequestMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      input,
    }: {
      requestId: string;
      input: ApproveMyDependentLinkRequestInput;
    }) => approveMyDependentLinkRequest(apiClient, requestId, input),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useRejectMyDependentLinkRequestMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => rejectMyDependentLinkRequest(apiClient, requestId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useCancelMyDependentLinkRequestMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => cancelMyDependentLinkRequest(apiClient, requestId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function usePendingDependentLinkRequestsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: peopleKeys.pendingDependentLinkRequests(),
    queryFn: () => listPendingDependentLinkRequests(apiClient),
    enabled,
  });
}

export function useApproveDependentLinkRequestByAdminMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => approveDependentLinkRequestByAdmin(apiClient, requestId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function useRejectDependentLinkRequestByAdminMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => rejectDependentLinkRequestByAdmin(apiClient, requestId),
    onSuccess: async () => invalidateFamilySelfQueries(queryClient),
  });
}

export function usePersonMergePreviewQuery(
  query: PersonMergePreviewQuery | null,
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: query
      ? peopleKeys.mergePreview(query.targetPersonId, query.sourcePersonId)
      : [...peopleKeys.all, 'merge-preview', 'idle'],
    queryFn: () => getPersonMergePreview(apiClient, query!),
    enabled: enabled && query !== null && query.targetPersonId !== query.sourcePersonId,
  });
}

export function useMergePeopleMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MergePeopleInput) => mergePeople(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: peopleKeys.all }),
        queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['worship-team'] }),
        queryClient.invalidateQueries({ queryKey: ['kids-checkin'] }),
      ]);
    },
  });
}
