import {
  KidsAnnualScheduleDetailSchema,
  KidsAnnualSchedulesListResponseSchema,
  KidsRotationTeamSchema,
  KidsScheduleByDateResponseSchema,
  KidsScheduleOccurrenceSchema,
  KidsScheduleRoomLessonSchema,
  KidsUpcomingResponseSchema,
  type BatchUpsertKidsRoomLessonsInput,
  type CreateKidsAnnualScheduleInput,
  type CreateKidsRotationTeamInput,
  type CreateKidsScheduleOccurrenceInput,
  type GenerateKidsOccurrencesInput,
  type KidsAnnualScheduleDetailDto,
  type KidsAnnualSchedulesListResponseDto,
  type KidsRotationTeamDto,
  type KidsScheduleByDateResponseDto,
  type KidsScheduleOccurrenceDto,
  type KidsScheduleRoomLessonDto,
  type KidsUpcomingResponseDto,
  type ReplaceKidsRotationTeamMembersInput,
  type UpdateKidsAnnualScheduleInput,
  type UpdateKidsRotationTeamInput,
  type UpdateKidsScheduleOccurrenceInput,
  type UpsertKidsRoomLessonInput,
} from '@comuniva/shared';
import { z } from 'zod';
import type { ApiClient } from '@/lib/api-client';

const BatchLessonsResponseSchema = z.array(KidsScheduleRoomLessonSchema);

export async function listKidsAnnualSchedules(
  apiClient: ApiClient,
  options: { includeLatestDetail?: boolean } = {},
): Promise<KidsAnnualSchedulesListResponseDto> {
  const qs = options.includeLatestDetail ? '?includeLatestDetail=true' : '';
  return apiClient.get(`/kids-scheduling/years${qs}`, KidsAnnualSchedulesListResponseSchema);
}

export async function getKidsAnnualScheduleDetail(
  apiClient: ApiClient,
  id: string,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.get(`/kids-scheduling/years/${id}`, KidsAnnualScheduleDetailSchema);
}

export async function createKidsAnnualSchedule(
  apiClient: ApiClient,
  input: CreateKidsAnnualScheduleInput,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.post('/kids-scheduling/years', input, KidsAnnualScheduleDetailSchema);
}

export async function updateKidsAnnualSchedule(
  apiClient: ApiClient,
  id: string,
  input: UpdateKidsAnnualScheduleInput,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.patch(`/kids-scheduling/years/${id}`, input, KidsAnnualScheduleDetailSchema);
}

export async function publishKidsAnnualSchedule(
  apiClient: ApiClient,
  id: string,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.post(`/kids-scheduling/years/${id}/publish`, {}, KidsAnnualScheduleDetailSchema);
}

export async function unpublishKidsAnnualSchedule(
  apiClient: ApiClient,
  id: string,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.post(
    `/kids-scheduling/years/${id}/unpublish`,
    {},
    KidsAnnualScheduleDetailSchema,
  );
}

export async function deleteKidsAnnualSchedule(apiClient: ApiClient, id: string): Promise<void> {
  await apiClient.delete(`/kids-scheduling/years/${id}`);
}

export async function createKidsRotationTeam(
  apiClient: ApiClient,
  yearId: string,
  input: CreateKidsRotationTeamInput,
): Promise<KidsRotationTeamDto> {
  return apiClient.post(`/kids-scheduling/years/${yearId}/teams`, input, KidsRotationTeamSchema);
}

export async function updateKidsRotationTeam(
  apiClient: ApiClient,
  yearId: string,
  teamId: string,
  input: UpdateKidsRotationTeamInput,
): Promise<KidsRotationTeamDto> {
  return apiClient.patch(
    `/kids-scheduling/years/${yearId}/teams/${teamId}`,
    input,
    KidsRotationTeamSchema,
  );
}

export async function deleteKidsRotationTeam(
  apiClient: ApiClient,
  yearId: string,
  teamId: string,
): Promise<void> {
  await apiClient.delete(`/kids-scheduling/years/${yearId}/teams/${teamId}`);
}

export async function replaceKidsRotationTeamMembers(
  apiClient: ApiClient,
  yearId: string,
  teamId: string,
  input: ReplaceKidsRotationTeamMembersInput,
): Promise<KidsRotationTeamDto> {
  return apiClient.put(
    `/kids-scheduling/years/${yearId}/teams/${teamId}/members`,
    input,
    KidsRotationTeamSchema,
  );
}

export async function generateKidsScheduleOccurrences(
  apiClient: ApiClient,
  yearId: string,
  input: GenerateKidsOccurrencesInput,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.post(
    `/kids-scheduling/years/${yearId}/occurrences/generate`,
    input,
    KidsAnnualScheduleDetailSchema,
  );
}

export async function createKidsScheduleOccurrence(
  apiClient: ApiClient,
  yearId: string,
  input: CreateKidsScheduleOccurrenceInput,
): Promise<KidsScheduleOccurrenceDto> {
  return apiClient.post(
    `/kids-scheduling/years/${yearId}/occurrences`,
    input,
    KidsScheduleOccurrenceSchema,
  );
}

export async function updateKidsScheduleOccurrence(
  apiClient: ApiClient,
  yearId: string,
  occurrenceId: string,
  input: UpdateKidsScheduleOccurrenceInput,
): Promise<KidsAnnualScheduleDetailDto> {
  return apiClient.patch(
    `/kids-scheduling/years/${yearId}/occurrences/${occurrenceId}`,
    input,
    KidsAnnualScheduleDetailSchema,
  );
}

export async function deleteKidsScheduleOccurrence(
  apiClient: ApiClient,
  yearId: string,
  occurrenceId: string,
): Promise<void> {
  await apiClient.delete(`/kids-scheduling/years/${yearId}/occurrences/${occurrenceId}`);
}

export async function upsertKidsRoomLesson(
  apiClient: ApiClient,
  yearId: string,
  occurrenceId: string,
  roomId: string,
  input: UpsertKidsRoomLessonInput,
): Promise<KidsScheduleRoomLessonDto> {
  return apiClient.put(
    `/kids-scheduling/years/${yearId}/occurrences/${occurrenceId}/lessons/${roomId}`,
    input,
    KidsScheduleRoomLessonSchema,
  );
}

export async function batchUpsertKidsRoomLessons(
  apiClient: ApiClient,
  yearId: string,
  input: BatchUpsertKidsRoomLessonsInput,
): Promise<KidsScheduleRoomLessonDto[]> {
  return apiClient.put(
    `/kids-scheduling/years/${yearId}/lessons/batch`,
    input,
    BatchLessonsResponseSchema,
  );
}

export async function getMyUpcomingKidsSchedule(
  apiClient: ApiClient,
): Promise<KidsUpcomingResponseDto> {
  return apiClient.get('/kids-scheduling/me/upcoming', KidsUpcomingResponseSchema);
}

export async function getKidsScheduleByDate(
  apiClient: ApiClient,
  date: string,
  options: { includeDraft?: boolean } = {},
): Promise<KidsScheduleByDateResponseDto> {
  const params = new URLSearchParams({ date });
  if (options.includeDraft) {
    params.set('includeDraft', 'true');
  }
  return apiClient.get(
    `/kids-scheduling/by-date?${params.toString()}`,
    KidsScheduleByDateResponseSchema,
  );
}
