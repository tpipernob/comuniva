import type {
  CreateMyPersonProfileInput,
  CreatePersonInput,
  LinkableUsersQuery,
  ListPeopleQuery,
  UpdateMyPersonProfileInput,
  UpdatePersonInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  createMyProfile,
  createPerson,
  getMyProfile,
  listLinkableUsers,
  listPeople,
  updateMyProfile,
  updatePerson,
} from './people-api';

export const peopleKeys = {
  all: ['people'] as const,
  lists: () => [...peopleKeys.all, 'list'] as const,
  list: (query: Partial<ListPeopleQuery>) => [...peopleKeys.lists(), query] as const,
  linkableUsers: (query: LinkableUsersQuery) =>
    [...peopleKeys.all, 'linkable-users', query] as const,
  me: () => [...peopleKeys.all, 'me'] as const,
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

export function useCreatePersonMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreatePersonInput) => createPerson(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: peopleKeys.all });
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
      await queryClient.invalidateQueries({ queryKey: peopleKeys.all });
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
      await queryClient.invalidateQueries({ queryKey: peopleKeys.lists() });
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
      await queryClient.invalidateQueries({ queryKey: peopleKeys.lists() });
    },
  });
}
