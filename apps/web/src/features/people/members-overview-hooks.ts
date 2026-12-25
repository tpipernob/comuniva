import type { MembersExportQuery, MembersOverviewQuery } from '@comuniva/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  exportMembersOverview,
  getMemberDetail360,
  getMembersSummary,
  listMembersOverview,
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
