import type {
  ApplyDefaultSlotsInput,
  BatchCreateWorshipConstraintsInput,
  BatchCreateWorshipServicesInput,
  CreateServiceAssignmentInput,
  CreateWorshipConstraintInput,
  CreateWorshipScheduleInput,
  CreateWorshipServiceInput,
  ListWorshipSchedulesQuery,
  ReplaceDefaultSlotsInput,
  ReplaceScheduleAssignmentsInput,
  UpdateServiceAssignmentInput,
  UpdateWorshipConstraintInput,
  UpdateWorshipScheduleInput,
  UpdateWorshipServiceInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  addServiceAssignment,
  applyDefaultWorshipSlots,
  batchCreateWorshipConstraints,
  batchCreateWorshipServices,
  createWorshipConstraint,
  createWorshipSchedule,
  createWorshipService,
  deleteWorshipConstraint,
  deleteWorshipSchedule,
  deleteWorshipService,
  generateWorshipScheduleOptions,
  getDefaultWorshipSlots,
  getWorshipScheduleDetail,
  listWorshipSchedules,
  removeServiceAssignment,
  replaceDefaultWorshipSlots,
  replaceScheduleAssignments,
  updateServiceAssignment,
  updateWorshipConstraint,
  updateWorshipSchedule,
  updateWorshipService,
} from './worship-scheduling-api';

export const worshipSchedulingKeys = {
  all: ['worship-scheduling'] as const,
  defaultSlots: () => [...worshipSchedulingKeys.all, 'default-slots'] as const,
  schedules: (query: Partial<ListWorshipSchedulesQuery> = {}) =>
    [...worshipSchedulingKeys.all, 'schedules', query] as const,
  scheduleDetail: (scheduleId: string) =>
    [...worshipSchedulingKeys.all, 'schedule-detail', scheduleId] as const,
};

export function useDefaultWorshipSlotsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipSchedulingKeys.defaultSlots(),
    queryFn: () => getDefaultWorshipSlots(apiClient),
    enabled,
  });
}

export function useWorshipSchedulesQuery(
  query: Partial<ListWorshipSchedulesQuery> = {},
  enabled = true,
) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: worshipSchedulingKeys.schedules(query),
    queryFn: async () => {
      const response = await listWorshipSchedules(apiClient, query);
      if (response.initialDetail) {
        queryClient.setQueryData(
          worshipSchedulingKeys.scheduleDetail(response.initialDetail.schedule.id),
          response.initialDetail,
        );
      }
      return response;
    },
    enabled,
  });
}

export function useWorshipScheduleDetailQuery(scheduleId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipSchedulingKeys.scheduleDetail(scheduleId ?? 'none'),
    queryFn: () => getWorshipScheduleDetail(apiClient, scheduleId!),
    enabled: Boolean(scheduleId) && enabled,
  });
}

export function useReplaceDefaultSlotsMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReplaceDefaultSlotsInput) => replaceDefaultWorshipSlots(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.defaultSlots() });
    },
  });
}

export function useCreateWorshipScheduleMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorshipScheduleInput) => createWorshipSchedule(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useUpdateWorshipScheduleMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWorshipScheduleInput) =>
      updateWorshipSchedule(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useDeleteWorshipScheduleMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scheduleId: string) => deleteWorshipSchedule(apiClient, scheduleId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useCreateWorshipServiceMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorshipServiceInput) =>
      createWorshipService(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useBatchCreateWorshipServicesMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BatchCreateWorshipServicesInput) =>
      batchCreateWorshipServices(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useUpdateWorshipServiceMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ serviceId, input }: { serviceId: string; input: UpdateWorshipServiceInput }) =>
      updateWorshipService(apiClient, scheduleId, serviceId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useDeleteWorshipServiceMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (serviceId: string) => deleteWorshipService(apiClient, scheduleId, serviceId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useApplyDefaultSlotsMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplyDefaultSlotsInput = {}) =>
      applyDefaultWorshipSlots(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useCreateWorshipConstraintMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorshipConstraintInput) =>
      createWorshipConstraint(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useBatchCreateWorshipConstraintsMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BatchCreateWorshipConstraintsInput) =>
      batchCreateWorshipConstraints(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useUpdateWorshipConstraintMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      constraintId,
      input,
    }: {
      constraintId: string;
      input: UpdateWorshipConstraintInput;
    }) => updateWorshipConstraint(apiClient, scheduleId, constraintId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useDeleteWorshipConstraintMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (constraintId: string) =>
      deleteWorshipConstraint(apiClient, scheduleId, constraintId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useGenerateScheduleOptionsMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  return useMutation({
    mutationFn: () => generateWorshipScheduleOptions(apiClient, scheduleId),
  });
}

export function useReplaceScheduleAssignmentsMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReplaceScheduleAssignmentsInput) =>
      replaceScheduleAssignments(apiClient, scheduleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useAddServiceAssignmentMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      serviceId,
      input,
    }: {
      serviceId: string;
      input: CreateServiceAssignmentInput;
    }) => addServiceAssignment(apiClient, scheduleId, serviceId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useUpdateServiceAssignmentMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      serviceId,
      assignmentId,
      input,
    }: {
      serviceId: string;
      assignmentId: string;
      input: UpdateServiceAssignmentInput;
    }) => updateServiceAssignment(apiClient, scheduleId, serviceId, assignmentId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}

export function useRemoveServiceAssignmentMutation(scheduleId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ serviceId, assignmentId }: { serviceId: string; assignmentId: string }) =>
      removeServiceAssignment(apiClient, scheduleId, serviceId, assignmentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipSchedulingKeys.all });
    },
  });
}
