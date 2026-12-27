import type {
  CreateWorshipFunctionInput,
  CreateWorshipTeamMemberInput,
  EligibleWorshipPeopleQuery,
  ListWorshipFunctionsQuery,
  ListWorshipTeamMembersQuery,
  UpdateMyWorshipSkillsInput,
  UpdateWorshipFunctionInput,
  UpdateWorshipTeamMemberInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  createWorshipFunction,
  createWorshipTeamMember,
  getMyWorshipTeam,
  listEligibleWorshipPeople,
  listWorshipFunctions,
  listWorshipTeamMembers,
  updateMyWorshipSkills,
  updateWorshipFunction,
  updateWorshipTeamMember,
} from './worship-team-api';

export const worshipTeamKeys = {
  all: ['worship-team'] as const,
  me: () => [...worshipTeamKeys.all, 'me'] as const,
  functions: (query: Partial<ListWorshipFunctionsQuery> = {}) =>
    [...worshipTeamKeys.all, 'functions', query] as const,
  members: (query: Partial<ListWorshipTeamMembersQuery> = {}) =>
    [...worshipTeamKeys.all, 'members', query] as const,
  eligiblePeople: (query: EligibleWorshipPeopleQuery = {}) =>
    [...worshipTeamKeys.all, 'eligible-people', query] as const,
};

export function useMyWorshipTeamQuery() {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipTeamKeys.me(),
    queryFn: () => getMyWorshipTeam(apiClient),
    staleTime: 5 * 60_000,
  });
}

export function useWorshipFunctionsQuery(
  query: Partial<ListWorshipFunctionsQuery> = {},
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipTeamKeys.functions(query),
    queryFn: () => listWorshipFunctions(apiClient, query),
    enabled,
  });
}

export function useWorshipTeamMembersQuery(
  query: Partial<ListWorshipTeamMembersQuery> = {},
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipTeamKeys.members(query),
    queryFn: () => listWorshipTeamMembers(apiClient, query),
    enabled,
  });
}

export function useEligibleWorshipPeopleQuery(
  query: EligibleWorshipPeopleQuery = {},
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipTeamKeys.eligiblePeople(query),
    queryFn: () => listEligibleWorshipPeople(apiClient, query),
    enabled,
  });
}

export function useCreateWorshipFunctionMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWorshipFunctionInput) => createWorshipFunction(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipTeamKeys.all });
    },
  });
}

export function useUpdateWorshipFunctionMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateWorshipFunctionInput }) =>
      updateWorshipFunction(apiClient, id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipTeamKeys.all });
    },
  });
}

export function useReorderWorshipFunctionsMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (updates: Array<{ id: string; displayOrder: number }>) =>
      Promise.all(
        updates.map(({ id, displayOrder }) =>
          updateWorshipFunction(apiClient, id, { displayOrder }),
        ),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipTeamKeys.all });
    },
  });
}

export function useCreateWorshipMemberMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWorshipTeamMemberInput) => createWorshipTeamMember(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: worshipTeamKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['members-overview'] }),
      ]);
    },
  });
}

export function useUpdateWorshipMemberMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateWorshipTeamMemberInput }) =>
      updateWorshipTeamMember(apiClient, id, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: worshipTeamKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: ['members-overview'] }),
      ]);
    },
  });
}

export function useUpdateMyWorshipSkillsMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateMyWorshipSkillsInput) => updateMyWorshipSkills(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipTeamKeys.all });
    },
  });
}
