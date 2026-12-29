import {
  ApproveDependentLinkRequestResponseDtoSchema,
  BatchCreateKidsCheckinResponseSchema,
  KidsActorAccessDtoSchema,
  KidsAlertDtoSchema,
  KidsAlertsResponseSchema,
  KidsCheckinDtoSchema,
  KidsChildProfileDtoSchema,
  KidsChildrenSearchResponseSchema,
  KidsChurchSettingsDtoSchema,
  KidsGuardianCandidatesResponseDtoSchema,
  KidsRoomDtoSchema,
  KidsRoomsResponseSchema,
  KidsServiceScheduleDtoSchema,
  KidsServiceSchedulesResponseSchema,
  KidsSessionDetailDtoSchema,
  KidsSessionSummaryDtoSchema,
  KidsSessionsListResponseSchema,
  KidsTeamMemberDtoSchema,
  KidsTeamResponseSchema,
  MyChildCareItemDtoSchema,
  MyChildrenCareResponseSchema,
  MyKidsCheckinsResponseSchema,
  PendingDependentLinkRequestsResponseDtoSchema,
  PersonGuardianDtoSchema,
  SeedKidsRoomsResponseSchema,
  type ApproveDependentLinkRequestResponseDto,
  type BatchCreateKidsCheckinInput,
  type BatchCreateKidsCheckinResponseDto,
  type ChangeCheckinRoomInput,
  type CheckoutKidsCheckinInput,
  type CloseKidsSessionInput,
  type CreateKidsAlertInput,
  type CreateKidsCheckinInput,
  type CreateKidsRoomInput,
  type CreateKidsServiceScheduleInput,
  type CreateKidsSessionInput,
  type CreateKidsTeamMemberInput,
  type CreatePersonGuardianInput,
  type ExtendKidsSessionInput,
  type KidsActorAccessDto,
  type KidsAlertDto,
  type KidsAlertsResponseDto,
  type KidsCheckinDto,
  type KidsChildProfileDto,
  type KidsChildrenSearchResponseDto,
  type KidsChurchSettingsDto,
  type KidsGuardianCandidatesResponseDto,
  type KidsRoomDto,
  type KidsRoomsResponseDto,
  type KidsServiceScheduleDto,
  type KidsServiceSchedulesResponseDto,
  type KidsSessionDetailDto,
  type KidsSessionSummaryDto,
  type KidsSessionsListResponseDto,
  type KidsTeamMemberDto,
  type KidsTeamResponseDto,
  type ListKidsAlertsQuery,
  type ListKidsSessionsQuery,
  type MyChildCareItemDto,
  type MyChildrenCareResponseDto,
  type MyKidsCheckinsResponseDto,
  type PendingDependentLinkRequestsResponseDto,
  type PersonGuardianDto,
  type QuickVisitorCheckinInput,
  type SearchKidsChildrenQuery,
  type SeedKidsRoomsResponseDto,
  type UpdateKidsChurchSettingsInput,
  type UpdateKidsRoomInput,
  type UpdateKidsServiceScheduleInput,
  type UpdateKidsTeamMemberInput,
  type UpdateVisitorCheckinInput,
  type UpsertKidsChildProfileInput,
  type UpsertMyChildCareInput,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

export function getKidsAccess(api: ApiClient): Promise<KidsActorAccessDto> {
  return api.get('/kids/me/access', KidsActorAccessDtoSchema);
}

export function listMyChildrenCheckins(api: ApiClient): Promise<MyKidsCheckinsResponseDto> {
  return api.get('/kids/me/checkins', MyKidsCheckinsResponseSchema);
}

export function listMyChildrenCare(api: ApiClient): Promise<MyChildrenCareResponseDto> {
  return api.get('/kids/me/children/care', MyChildrenCareResponseSchema);
}

export function upsertMyChildCare(
  api: ApiClient,
  childPersonId: string,
  input: UpsertMyChildCareInput,
): Promise<MyChildCareItemDto> {
  return api.put(`/kids/me/children/${childPersonId}/care`, input, MyChildCareItemDtoSchema);
}

export function getKidsSettings(api: ApiClient): Promise<KidsChurchSettingsDto> {
  return api.get('/kids/settings', KidsChurchSettingsDtoSchema);
}

export function updateKidsSettings(
  api: ApiClient,
  input: UpdateKidsChurchSettingsInput,
): Promise<KidsChurchSettingsDto> {
  return api.patch('/kids/settings', input, KidsChurchSettingsDtoSchema);
}

export function listKidsTeam(api: ApiClient): Promise<KidsTeamResponseDto> {
  return api.get('/kids/team', KidsTeamResponseSchema);
}

export function addKidsTeamMember(
  api: ApiClient,
  input: CreateKidsTeamMemberInput,
): Promise<KidsTeamMemberDto> {
  return api.post('/kids/team', input, KidsTeamMemberDtoSchema);
}

export function updateKidsTeamMember(
  api: ApiClient,
  id: string,
  input: UpdateKidsTeamMemberInput,
): Promise<KidsTeamMemberDto> {
  return api.patch(`/kids/team/${id}`, input, KidsTeamMemberDtoSchema);
}

export function listKidsRooms(api: ApiClient): Promise<KidsRoomsResponseDto> {
  return api.get('/kids/rooms', KidsRoomsResponseSchema);
}

export function seedDefaultKidsRooms(api: ApiClient): Promise<SeedKidsRoomsResponseDto> {
  return api.post('/kids/rooms/seed-defaults', undefined, SeedKidsRoomsResponseSchema);
}

export function createKidsRoom(api: ApiClient, input: CreateKidsRoomInput): Promise<KidsRoomDto> {
  return api.post('/kids/rooms', input, KidsRoomDtoSchema);
}

export function updateKidsRoom(
  api: ApiClient,
  id: string,
  input: UpdateKidsRoomInput,
): Promise<KidsRoomDto> {
  return api.patch(`/kids/rooms/${id}`, input, KidsRoomDtoSchema);
}

export function searchKidsChildren(
  api: ApiClient,
  query: SearchKidsChildrenQuery,
): Promise<KidsChildrenSearchResponseDto> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.sessionId) params.set('sessionId', query.sessionId);
  const qs = params.toString();
  return api.get(qs ? `/kids/children?${qs}` : '/kids/children', KidsChildrenSearchResponseSchema);
}

export function upsertKidsChildProfile(
  api: ApiClient,
  childPersonId: string,
  input: UpsertKidsChildProfileInput,
): Promise<KidsChildProfileDto> {
  return api.put(`/kids/children/${childPersonId}/profile`, input, KidsChildProfileDtoSchema);
}

export function linkKidsChildGuardian(
  api: ApiClient,
  childPersonId: string,
  input: CreatePersonGuardianInput,
): Promise<PersonGuardianDto> {
  return api.post(`/kids/children/${childPersonId}/guardians`, input, PersonGuardianDtoSchema);
}

export function searchKidsGuardianCandidates(
  api: ApiClient,
  search = '',
): Promise<KidsGuardianCandidatesResponseDto> {
  const params = new URLSearchParams();
  if (search.trim().length > 0) {
    params.set('search', search.trim());
  }
  const qs = params.toString();
  return api.get(
    qs ? `/kids/guardian-candidates?${qs}` : '/kids/guardian-candidates',
    KidsGuardianCandidatesResponseDtoSchema,
  );
}

export function listKidsDependentLinkRequests(
  api: ApiClient,
): Promise<PendingDependentLinkRequestsResponseDto> {
  return api.get('/kids/dependent-link-requests', PendingDependentLinkRequestsResponseDtoSchema);
}

export function approveKidsDependentLinkRequest(
  api: ApiClient,
  requestId: string,
): Promise<ApproveDependentLinkRequestResponseDto> {
  return api.post(
    `/kids/dependent-link-requests/${requestId}/approve`,
    {},
    ApproveDependentLinkRequestResponseDtoSchema,
  );
}

export function rejectKidsDependentLinkRequest(api: ApiClient, requestId: string): Promise<void> {
  return api.post(`/kids/dependent-link-requests/${requestId}/reject`, {});
}

export function listKidsSchedules(api: ApiClient): Promise<KidsServiceSchedulesResponseDto> {
  return api.get('/kids/schedules', KidsServiceSchedulesResponseSchema);
}

export function createKidsSchedule(
  api: ApiClient,
  input: CreateKidsServiceScheduleInput,
): Promise<KidsServiceScheduleDto> {
  return api.post('/kids/schedules', input, KidsServiceScheduleDtoSchema);
}

export function updateKidsSchedule(
  api: ApiClient,
  id: string,
  input: UpdateKidsServiceScheduleInput,
): Promise<KidsServiceScheduleDto> {
  return api.patch(`/kids/schedules/${id}`, input, KidsServiceScheduleDtoSchema);
}

export function deleteKidsSchedule(api: ApiClient, id: string): Promise<void> {
  return api.delete(`/kids/schedules/${id}`);
}

export function openKidsScheduleNow(api: ApiClient, id: string): Promise<KidsSessionSummaryDto> {
  return api.post(`/kids/schedules/${id}/open-now`, {}, KidsSessionSummaryDtoSchema);
}

export function extendKidsSession(
  api: ApiClient,
  sessionId: string,
  input: ExtendKidsSessionInput,
): Promise<KidsSessionSummaryDto> {
  return api.post(`/kids/sessions/${sessionId}/extend`, input, KidsSessionSummaryDtoSchema);
}

export function listKidsSessions(
  api: ApiClient,
  query: ListKidsSessionsQuery = {},
): Promise<KidsSessionsListResponseDto> {
  const params = new URLSearchParams();
  if (query.includeActiveDetail !== undefined) {
    params.set('includeActiveDetail', String(query.includeActiveDetail));
  }
  if (query.includeHidden !== undefined) {
    params.set('includeHidden', String(query.includeHidden));
  }
  const qs = params.toString();
  return api.get(qs ? `/kids/sessions?${qs}` : '/kids/sessions', KidsSessionsListResponseSchema);
}

export function openKidsSession(
  api: ApiClient,
  input: CreateKidsSessionInput,
): Promise<KidsSessionSummaryDto> {
  return api.post('/kids/sessions', input, KidsSessionSummaryDtoSchema);
}

export function getKidsSessionDetail(
  api: ApiClient,
  sessionId: string,
): Promise<KidsSessionDetailDto> {
  return api.get(`/kids/sessions/${sessionId}`, KidsSessionDetailDtoSchema);
}

export function closeKidsSession(
  api: ApiClient,
  sessionId: string,
  input: CloseKidsSessionInput,
): Promise<KidsSessionSummaryDto> {
  return api.patch(`/kids/sessions/${sessionId}/close`, input, KidsSessionSummaryDtoSchema);
}

export function cancelKidsSessionOpening(api: ApiClient, sessionId: string): Promise<void> {
  return api.delete(`/kids/sessions/${sessionId}`);
}

export function createKidsCheckin(
  api: ApiClient,
  sessionId: string,
  input: CreateKidsCheckinInput,
): Promise<KidsCheckinDto> {
  return api.post(`/kids/sessions/${sessionId}/checkins`, input, KidsCheckinDtoSchema);
}

export function batchCreateKidsCheckins(
  api: ApiClient,
  sessionId: string,
  input: BatchCreateKidsCheckinInput,
): Promise<BatchCreateKidsCheckinResponseDto> {
  return api.post(
    `/kids/sessions/${sessionId}/checkins/batch`,
    input,
    BatchCreateKidsCheckinResponseSchema,
  );
}

export function quickVisitorKidsCheckin(
  api: ApiClient,
  sessionId: string,
  input: QuickVisitorCheckinInput,
): Promise<KidsCheckinDto> {
  return api.post(`/kids/sessions/${sessionId}/quick-visitor-checkin`, input, KidsCheckinDtoSchema);
}

export function changeKidsCheckinRoom(
  api: ApiClient,
  checkinId: string,
  input: ChangeCheckinRoomInput,
): Promise<KidsCheckinDto> {
  return api.patch(`/kids/checkins/${checkinId}/room`, input, KidsCheckinDtoSchema);
}

export function updateVisitorKidsCheckin(
  api: ApiClient,
  checkinId: string,
  input: UpdateVisitorCheckinInput,
): Promise<KidsCheckinDto> {
  return api.patch(`/kids/checkins/${checkinId}/visitor`, input, KidsCheckinDtoSchema);
}

export function checkoutKidsCheckin(
  api: ApiClient,
  checkinId: string,
  input: CheckoutKidsCheckinInput,
): Promise<KidsCheckinDto> {
  return api.post(`/kids/checkins/${checkinId}/checkout`, input, KidsCheckinDtoSchema);
}

export function cancelKidsCheckin(api: ApiClient, checkinId: string): Promise<KidsCheckinDto> {
  return api.post(`/kids/checkins/${checkinId}/cancel`, undefined, KidsCheckinDtoSchema);
}

export function triggerKidsAlert(
  api: ApiClient,
  checkinId: string,
  input: CreateKidsAlertInput,
): Promise<KidsAlertDto> {
  return api.post(`/kids/checkins/${checkinId}/alerts`, input, KidsAlertDtoSchema);
}

export function listKidsAlerts(
  api: ApiClient,
  query: ListKidsAlertsQuery = {},
): Promise<KidsAlertsResponseDto> {
  const params = new URLSearchParams();
  if (query.sessionId) params.set('sessionId', query.sessionId);
  if (query.status) params.set('status', query.status);
  const qs = params.toString();
  return api.get(qs ? `/kids/alerts?${qs}` : '/kids/alerts', KidsAlertsResponseSchema);
}

export function markKidsAlertDisplayed(api: ApiClient, alertId: string): Promise<KidsAlertDto> {
  return api.patch(`/kids/alerts/${alertId}/display`, undefined, KidsAlertDtoSchema);
}

export function resolveKidsAlert(api: ApiClient, alertId: string): Promise<KidsAlertDto> {
  return api.patch(`/kids/alerts/${alertId}/resolve`, undefined, KidsAlertDtoSchema);
}

export function cancelKidsAlert(api: ApiClient, alertId: string): Promise<KidsAlertDto> {
  return api.patch(`/kids/alerts/${alertId}/cancel`, undefined, KidsAlertDtoSchema);
}
