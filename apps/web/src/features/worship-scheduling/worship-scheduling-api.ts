import {
  DeleteWorshipConstraintResponseSchema,
  DeleteWorshipScheduleResponseSchema,
  DeleteWorshipServiceResponseSchema,
  GenerateWorshipScheduleResponseSchema,
  WorshipConstraintDtoSchema,
  WorshipConstraintsResponseSchema,
  WorshipDefaultSlotsResponseSchema,
  WorshipScheduleDetailDtoSchema,
  WorshipSchedulesListResponseSchema,
  WorshipServiceMutationResponseSchema,
  type ApplyDefaultSlotsInput,
  type BatchCreateWorshipConstraintsInput,
  type BatchCreateWorshipServicesInput,
  type CreateServiceAssignmentInput,
  type CreateWorshipConstraintInput,
  type CreateWorshipScheduleInput,
  type CreateWorshipServiceInput,
  type DeleteWorshipConstraintResponseDto,
  type DeleteWorshipScheduleResponseDto,
  type DeleteWorshipServiceResponseDto,
  type GenerateWorshipScheduleResponseDto,
  type ListWorshipConstraintsQuery,
  type ListWorshipSchedulesQuery,
  type ReplaceDefaultSlotsInput,
  type ReplaceScheduleAssignmentsInput,
  type UpdateServiceAssignmentInput,
  type UpdateWorshipConstraintInput,
  type UpdateWorshipScheduleInput,
  type UpdateWorshipServiceInput,
  type WorshipConstraintDto,
  type WorshipConstraintsResponseDto,
  type WorshipDefaultSlotsResponseDto,
  type WorshipScheduleDetailDto,
  type WorshipSchedulesListResponseDto,
  type WorshipServiceMutationResponseDto,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

export function buildSchedulesListPath(query: Partial<ListWorshipSchedulesQuery> = {}): string {
  const params = new URLSearchParams();
  if (query.year !== undefined) {
    params.set('year', String(query.year));
  }
  if (query.includeLatestDetail !== undefined) {
    params.set('includeLatestDetail', String(query.includeLatestDetail));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/worship-scheduling/schedules?${qs}` : '/worship-scheduling/schedules';
}

export function buildConstraintsListPath(
  scheduleId: string,
  query: Partial<ListWorshipConstraintsQuery> = {},
): string {
  const params = new URLSearchParams();
  if (query.teamMemberId) params.set('teamMemberId', query.teamMemberId);
  if (query.type) params.set('type', query.type);
  if (query.severity) params.set('severity', query.severity);
  const qs = params.toString();
  return qs.length > 0
    ? `/worship-scheduling/schedules/${scheduleId}/constraints?${qs}`
    : `/worship-scheduling/schedules/${scheduleId}/constraints`;
}

export function getDefaultWorshipSlots(
  apiClient: ApiClient,
): Promise<WorshipDefaultSlotsResponseDto> {
  return apiClient.get('/worship-scheduling/default-slots', WorshipDefaultSlotsResponseSchema);
}

export function replaceDefaultWorshipSlots(
  apiClient: ApiClient,
  input: ReplaceDefaultSlotsInput,
): Promise<WorshipDefaultSlotsResponseDto> {
  return apiClient.put(
    '/worship-scheduling/default-slots',
    input,
    WorshipDefaultSlotsResponseSchema,
  );
}

export function listWorshipSchedules(
  apiClient: ApiClient,
  query: Partial<ListWorshipSchedulesQuery> = {},
): Promise<WorshipSchedulesListResponseDto> {
  return apiClient.get(buildSchedulesListPath(query), WorshipSchedulesListResponseSchema);
}

export function createWorshipSchedule(
  apiClient: ApiClient,
  input: CreateWorshipScheduleInput,
): Promise<WorshipScheduleDetailDto> {
  return apiClient.post('/worship-scheduling/schedules', input, WorshipScheduleDetailDtoSchema);
}

export function getWorshipScheduleDetail(
  apiClient: ApiClient,
  scheduleId: string,
): Promise<WorshipScheduleDetailDto> {
  return apiClient.get(
    `/worship-scheduling/schedules/${scheduleId}`,
    WorshipScheduleDetailDtoSchema,
  );
}

export function updateWorshipSchedule(
  apiClient: ApiClient,
  scheduleId: string,
  input: UpdateWorshipScheduleInput,
): Promise<WorshipScheduleDetailDto> {
  return apiClient.patch(
    `/worship-scheduling/schedules/${scheduleId}`,
    input,
    WorshipScheduleDetailDtoSchema,
  );
}

export function deleteWorshipSchedule(
  apiClient: ApiClient,
  scheduleId: string,
): Promise<DeleteWorshipScheduleResponseDto> {
  return apiClient.delete(
    `/worship-scheduling/schedules/${scheduleId}`,
    DeleteWorshipScheduleResponseSchema,
  );
}

export function createWorshipService(
  apiClient: ApiClient,
  scheduleId: string,
  input: CreateWorshipServiceInput,
): Promise<WorshipServiceMutationResponseDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/services`,
    input,
    WorshipServiceMutationResponseSchema,
  );
}

export function batchCreateWorshipServices(
  apiClient: ApiClient,
  scheduleId: string,
  input: BatchCreateWorshipServicesInput,
): Promise<WorshipScheduleDetailDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/services/batch`,
    input,
    WorshipScheduleDetailDtoSchema,
  );
}

export function updateWorshipService(
  apiClient: ApiClient,
  scheduleId: string,
  serviceId: string,
  input: UpdateWorshipServiceInput,
): Promise<WorshipServiceMutationResponseDto> {
  return apiClient.patch(
    `/worship-scheduling/schedules/${scheduleId}/services/${serviceId}`,
    input,
    WorshipServiceMutationResponseSchema,
  );
}

export function deleteWorshipService(
  apiClient: ApiClient,
  scheduleId: string,
  serviceId: string,
): Promise<DeleteWorshipServiceResponseDto> {
  return apiClient.delete(
    `/worship-scheduling/schedules/${scheduleId}/services/${serviceId}`,
    DeleteWorshipServiceResponseSchema,
  );
}

export function applyDefaultWorshipSlots(
  apiClient: ApiClient,
  scheduleId: string,
  input: ApplyDefaultSlotsInput = {},
): Promise<WorshipScheduleDetailDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/apply-default-slots`,
    input,
    WorshipScheduleDetailDtoSchema,
  );
}

export function listWorshipConstraints(
  apiClient: ApiClient,
  scheduleId: string,
  query: Partial<ListWorshipConstraintsQuery> = {},
): Promise<WorshipConstraintsResponseDto> {
  return apiClient.get(
    buildConstraintsListPath(scheduleId, query),
    WorshipConstraintsResponseSchema,
  );
}

export function createWorshipConstraint(
  apiClient: ApiClient,
  scheduleId: string,
  input: CreateWorshipConstraintInput,
): Promise<WorshipConstraintDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/constraints`,
    input,
    WorshipConstraintDtoSchema,
  );
}

export function batchCreateWorshipConstraints(
  apiClient: ApiClient,
  scheduleId: string,
  input: BatchCreateWorshipConstraintsInput,
): Promise<WorshipConstraintsResponseDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/constraints/batch`,
    input,
    WorshipConstraintsResponseSchema,
  );
}

export function updateWorshipConstraint(
  apiClient: ApiClient,
  scheduleId: string,
  constraintId: string,
  input: UpdateWorshipConstraintInput,
): Promise<WorshipConstraintDto> {
  return apiClient.patch(
    `/worship-scheduling/schedules/${scheduleId}/constraints/${constraintId}`,
    input,
    WorshipConstraintDtoSchema,
  );
}

export function deleteWorshipConstraint(
  apiClient: ApiClient,
  scheduleId: string,
  constraintId: string,
): Promise<DeleteWorshipConstraintResponseDto> {
  return apiClient.delete(
    `/worship-scheduling/schedules/${scheduleId}/constraints/${constraintId}`,
    DeleteWorshipConstraintResponseSchema,
  );
}

export function generateWorshipScheduleOptions(
  apiClient: ApiClient,
  scheduleId: string,
): Promise<GenerateWorshipScheduleResponseDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/generate`,
    {},
    GenerateWorshipScheduleResponseSchema,
  );
}

export function replaceScheduleAssignments(
  apiClient: ApiClient,
  scheduleId: string,
  input: ReplaceScheduleAssignmentsInput,
): Promise<WorshipScheduleDetailDto> {
  return apiClient.put(
    `/worship-scheduling/schedules/${scheduleId}/assignments`,
    input,
    WorshipScheduleDetailDtoSchema,
  );
}

export function addServiceAssignment(
  apiClient: ApiClient,
  scheduleId: string,
  serviceId: string,
  input: CreateServiceAssignmentInput,
): Promise<WorshipServiceMutationResponseDto> {
  return apiClient.post(
    `/worship-scheduling/schedules/${scheduleId}/services/${serviceId}/assignments`,
    input,
    WorshipServiceMutationResponseSchema,
  );
}

export function updateServiceAssignment(
  apiClient: ApiClient,
  scheduleId: string,
  serviceId: string,
  assignmentId: string,
  input: UpdateServiceAssignmentInput,
): Promise<WorshipServiceMutationResponseDto> {
  return apiClient.patch(
    `/worship-scheduling/schedules/${scheduleId}/services/${serviceId}/assignments/${assignmentId}`,
    input,
    WorshipServiceMutationResponseSchema,
  );
}

export function removeServiceAssignment(
  apiClient: ApiClient,
  scheduleId: string,
  serviceId: string,
  assignmentId: string,
): Promise<WorshipServiceMutationResponseDto> {
  return apiClient.delete(
    `/worship-scheduling/schedules/${scheduleId}/services/${serviceId}/assignments/${assignmentId}`,
    WorshipServiceMutationResponseSchema,
  );
}
