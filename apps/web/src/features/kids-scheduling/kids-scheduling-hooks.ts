import type {
  BatchUpsertKidsRoomLessonsInput,
  CreateKidsAnnualScheduleInput,
  CreateKidsRotationTeamInput,
  CreateKidsScheduleOccurrenceInput,
  GenerateKidsOccurrencesInput,
  ReplaceKidsRotationTeamMembersInput,
  UpdateKidsAnnualScheduleInput,
  UpdateKidsRotationTeamInput,
  UpdateKidsScheduleOccurrenceInput,
  UpsertKidsRoomLessonInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  batchUpsertKidsRoomLessons,
  createKidsAnnualSchedule,
  createKidsRotationTeam,
  createKidsScheduleOccurrence,
  deleteKidsAnnualSchedule,
  deleteKidsRotationTeam,
  deleteKidsScheduleOccurrence,
  generateKidsScheduleOccurrences,
  getKidsAnnualScheduleDetail,
  getKidsScheduleByDate,
  getMyUpcomingKidsSchedule,
  listKidsAnnualSchedules,
  publishKidsAnnualSchedule,
  replaceKidsRotationTeamMembers,
  unpublishKidsAnnualSchedule,
  updateKidsAnnualSchedule,
  updateKidsRotationTeam,
  updateKidsScheduleOccurrence,
  upsertKidsRoomLesson,
} from './kids-scheduling-api';

export const KIDS_SCHEDULING_QUERY_KEYS = {
  all: ['kids-scheduling'] as const,
  years: (includeLatestDetail = false) =>
    ['kids-scheduling', 'years', { includeLatestDetail }] as const,
  detail: (id: string) => ['kids-scheduling', 'detail', id] as const,
  upcoming: ['kids-scheduling', 'me', 'upcoming'] as const,
  byDate: (date: string) => ['kids-scheduling', 'by-date', date] as const,
};

export function useKidsAnnualSchedulesQuery(
  enabled = true,
  options: { includeLatestDetail?: boolean } = {},
) {
  const { apiClient } = useAuth();
  const includeLatestDetail = options.includeLatestDetail ?? false;
  return useQuery({
    queryKey: KIDS_SCHEDULING_QUERY_KEYS.years(includeLatestDetail),
    queryFn: () => listKidsAnnualSchedules(apiClient, { includeLatestDetail }),
    enabled,
  });
}

export function useKidsAnnualScheduleDetailQuery(id: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: KIDS_SCHEDULING_QUERY_KEYS.detail(id ?? ''),
    queryFn: () => getKidsAnnualScheduleDetail(apiClient, id!),
    enabled: Boolean(enabled && id),
  });
}

export function useMyUpcomingKidsScheduleQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: KIDS_SCHEDULING_QUERY_KEYS.upcoming,
    queryFn: () => getMyUpcomingKidsSchedule(apiClient),
    staleTime: 60_000,
    enabled,
  });
}

export function useKidsScheduleByDateQuery(date: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: KIDS_SCHEDULING_QUERY_KEYS.byDate(date ?? ''),
    queryFn: () => getKidsScheduleByDate(apiClient, date!),
    staleTime: 60_000,
    enabled: Boolean(enabled && date),
  });
}

function useInvalidateKidsScheduling() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: KIDS_SCHEDULING_QUERY_KEYS.all });
}

export function useCreateKidsAnnualScheduleMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (input: CreateKidsAnnualScheduleInput) =>
      createKidsAnnualSchedule(apiClient, input),
    onSuccess: invalidate,
  });
}

export function useUpdateKidsAnnualScheduleMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (input: UpdateKidsAnnualScheduleInput) =>
      updateKidsAnnualSchedule(apiClient, yearId, input),
    onSuccess: invalidate,
  });
}

export function usePublishKidsAnnualScheduleMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (yearId: string) => publishKidsAnnualSchedule(apiClient, yearId),
    onSuccess: invalidate,
  });
}

export function useUnpublishKidsAnnualScheduleMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (yearId: string) => unpublishKidsAnnualSchedule(apiClient, yearId),
    onSuccess: invalidate,
  });
}

export function useDeleteKidsAnnualScheduleMutation() {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (yearId: string) => deleteKidsAnnualSchedule(apiClient, yearId),
    onSuccess: invalidate,
  });
}

export function useCreateKidsRotationTeamMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (input: CreateKidsRotationTeamInput) =>
      createKidsRotationTeam(apiClient, yearId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateKidsRotationTeamMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: ({ teamId, input }: { teamId: string; input: UpdateKidsRotationTeamInput }) =>
      updateKidsRotationTeam(apiClient, yearId, teamId, input),
    onSuccess: invalidate,
  });
}

export function useDeleteKidsRotationTeamMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (teamId: string) => deleteKidsRotationTeam(apiClient, yearId, teamId),
    onSuccess: invalidate,
  });
}

export function useReplaceKidsRotationTeamMembersMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: ({
      teamId,
      input,
    }: {
      teamId: string;
      input: ReplaceKidsRotationTeamMembersInput;
    }) => replaceKidsRotationTeamMembers(apiClient, yearId, teamId, input),
    onSuccess: invalidate,
  });
}

export function useGenerateKidsOccurrencesMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (input: GenerateKidsOccurrencesInput) =>
      generateKidsScheduleOccurrences(apiClient, yearId, input),
    onSuccess: invalidate,
  });
}

export function useCreateKidsOccurrenceMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (input: CreateKidsScheduleOccurrenceInput) =>
      createKidsScheduleOccurrence(apiClient, yearId, input),
    onSuccess: invalidate,
  });
}

export function useUpdateKidsOccurrenceMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: ({
      occurrenceId,
      input,
    }: {
      occurrenceId: string;
      input: UpdateKidsScheduleOccurrenceInput;
    }) => updateKidsScheduleOccurrence(apiClient, yearId, occurrenceId, input),
    onSuccess: invalidate,
  });
}

export function useDeleteKidsOccurrenceMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (occurrenceId: string) =>
      deleteKidsScheduleOccurrence(apiClient, yearId, occurrenceId),
    onSuccess: invalidate,
  });
}

export function useUpsertKidsRoomLessonMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: ({
      occurrenceId,
      roomId,
      input,
    }: {
      occurrenceId: string;
      roomId: string;
      input: UpsertKidsRoomLessonInput;
    }) => upsertKidsRoomLesson(apiClient, yearId, occurrenceId, roomId, input),
    onSuccess: invalidate,
  });
}

export function useBatchUpsertKidsRoomLessonsMutation(yearId: string) {
  const { apiClient } = useAuth();
  const invalidate = useInvalidateKidsScheduling();
  return useMutation({
    mutationFn: (input: BatchUpsertKidsRoomLessonsInput) =>
      batchUpsertKidsRoomLessons(apiClient, yearId, input),
    onSuccess: invalidate,
  });
}
