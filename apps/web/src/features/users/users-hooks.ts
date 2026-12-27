import type {
  ListChurchAccessAuditLogsQuery,
  ListChurchUsersQuery,
  PreRegisterChurchUserInput,
  UpdateChurchUserRoleInput,
  UpdateChurchUserStatusInput,
  UpdateMinistriesAssignmentInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import { membersOverviewKeys } from '@/features/people/members-overview-hooks';
import { peopleKeys } from '@/features/people/people-hooks';
import {
  cancelPreRegisteredChurchUser,
  listChurchAccessAuditLogs,
  listChurchUsers,
  preRegisterChurchUser,
  updateChurchUserMinistries,
  updateChurchUserRole,
  updateChurchUserStatus,
} from './users-api';

export const usersKeys = {
  all: ['users'] as const,
  lists: () => [...usersKeys.all, 'list'] as const,
  list: (query: Partial<ListChurchUsersQuery>) => [...usersKeys.lists(), query] as const,
  auditLogs: () => [...usersKeys.all, 'audit-logs'] as const,
  auditLogsList: (query: Partial<ListChurchAccessAuditLogsQuery>) =>
    [...usersKeys.auditLogs(), query] as const,
};

function useInvalidateAccessQueries() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: usersKeys.all });
    void queryClient.invalidateQueries({ queryKey: membersOverviewKeys.all });
    void queryClient.invalidateQueries({ queryKey: peopleKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    void queryClient.invalidateQueries({ queryKey: ['worship-team'] });
    void queryClient.invalidateQueries({ queryKey: ['kids'] });
  };
}

export function useChurchUsersQuery(query: Partial<ListChurchUsersQuery>, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: usersKeys.list(query),
    queryFn: () => listChurchUsers(apiClient, query),
    enabled,
  });
}

export function useChurchAccessAuditLogsQuery(
  query: Partial<ListChurchAccessAuditLogsQuery>,
  enabled = true,
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: usersKeys.auditLogsList(query),
    queryFn: () => listChurchAccessAuditLogs(apiClient, query),
    enabled,
  });
}

export function usePreRegisterChurchUserMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateAccessQueries();
  return useMutation({
    mutationFn: (input: PreRegisterChurchUserInput) => preRegisterChurchUser(apiClient, input),
    onSuccess: invalidate,
  });
}

export function useUpdateChurchUserRoleMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateAccessQueries();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UpdateChurchUserRoleInput }) =>
      updateChurchUserRole(apiClient, userId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateChurchUserStatusMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateAccessQueries();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UpdateChurchUserStatusInput }) =>
      updateChurchUserStatus(apiClient, userId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateChurchUserMinistriesMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateAccessQueries();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UpdateMinistriesAssignmentInput }) =>
      updateChurchUserMinistries(apiClient, userId, input),
    onSuccess: invalidate,
  });
}

export function useCancelPreRegisteredChurchUserMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateAccessQueries();
  return useMutation({
    mutationFn: (userId: string) => cancelPreRegisteredChurchUser(apiClient, userId),
    onSuccess: invalidate,
  });
}
