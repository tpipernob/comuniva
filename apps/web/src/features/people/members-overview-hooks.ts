import type {
  MembersExportQuery,
  MembersOverviewQuery,
  UpdateMinistriesAssignmentInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  exportMembersOverview,
  getMemberDetail360,
  getMembersSummary,
  listMembersOverview,
  updatePersonMinistries,
} from './members-overview-api';

export const membersOverviewKeys = {
  all: ['members-overview'] as const,
  summary: (month?: number) => [...membersOverviewKeys.all, 'summary', month ?? 'current'] as const,
  people: () => [...membersOverviewKeys.all, 'people'] as const,
  peopleList: (query: Partial<MembersOverviewQuery>) =>
    [...membersOverviewKeys.people(), query] as const,
  detail: (personId: string) => [...membersOverviewKeys.all, 'detail', personId] as const,
};

export function useMembersSummaryQuery(month?: number, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: membersOverviewKeys.summary(month),
    queryFn: () => getMembersSummary(apiClient, month),
    enabled,
  });
}

export function useMembersOverviewPeopleQuery(
  query: Partial<MembersOverviewQuery>,
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: membersOverviewKeys.peopleList(query),
    queryFn: () => listMembersOverview(apiClient, query),
    enabled,
  });
}

export function useMemberDetail360Query(personId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: membersOverviewKeys.detail(personId ?? ''),
    queryFn: () => getMemberDetail360(apiClient, personId!),
    enabled: enabled && personId !== null,
  });
}

export function useExportMembersOverviewMutation() {
  const { apiClient } = useAuth();
  return useMutation({
    mutationFn: (query: Partial<MembersExportQuery>) => exportMembersOverview(apiClient, query),
  });
}

export function useUpdatePersonMinistriesMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      personId,
      input,
    }: {
      personId: string;
      input: UpdateMinistriesAssignmentInput;
    }) => updatePersonMinistries(apiClient, personId, input),
    onSuccess: (updatedDetail) => {
      queryClient.setQueryData(
        membersOverviewKeys.detail(updatedDetail.person.id),
        updatedDetail,
      );
      void queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      void queryClient.invalidateQueries({ queryKey: ['worship-team'] });
      void queryClient.invalidateQueries({ queryKey: ['kids'] });
    },
  });
}
