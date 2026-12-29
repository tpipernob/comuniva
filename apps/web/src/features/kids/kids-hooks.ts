import type {
  BatchCreateKidsCheckinInput,
  ChangeCheckinRoomInput,
  CheckoutKidsCheckinInput,
  CloseKidsSessionInput,
  CreateKidsAlertInput,
  CreateKidsCheckinInput,
  CreateKidsRoomInput,
  CreateKidsServiceScheduleInput,
  CreateKidsSessionInput,
  CreateKidsTeamMemberInput,
  CreatePersonGuardianInput,
  ExtendKidsSessionInput,
  ListKidsAlertsQuery,
  MyKidsCheckinsResponseDto,
  QuickVisitorCheckinInput,
  SearchKidsChildrenQuery,
  UpdateKidsChurchSettingsInput,
  UpdateKidsRoomInput,
  UpdateKidsServiceScheduleInput,
  UpdateKidsTeamMemberInput,
  UpdateVisitorCheckinInput,
  UpsertKidsChildProfileInput,
  UpsertMyChildCareInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import { KIDS_ACCESS_QUERY_KEY, useKidsAccessQuery } from './kids-access-hook';
import {
  addKidsTeamMember,
  approveKidsDependentLinkRequest,
  batchCreateKidsCheckins,
  cancelKidsAlert,
  cancelKidsCheckin,
  cancelKidsSessionOpening,
  changeKidsCheckinRoom,
  checkoutKidsCheckin,
  closeKidsSession,
  createKidsCheckin,
  createKidsRoom,
  createKidsSchedule,
  deleteKidsSchedule,
  extendKidsSession,
  getKidsSessionDetail,
  getKidsSettings,
  linkKidsChildGuardian,
  listKidsAlerts,
  listKidsDependentLinkRequests,
  listKidsRooms,
  listKidsSchedules,
  listKidsSessions,
  listKidsTeam,
  listMyChildrenCare,
  listMyChildrenCheckins,
  markKidsAlertDisplayed,
  openKidsScheduleNow,
  openKidsSession,
  quickVisitorKidsCheckin,
  rejectKidsDependentLinkRequest,
  resolveKidsAlert,
  searchKidsChildren,
  searchKidsGuardianCandidates,
  seedDefaultKidsRooms,
  triggerKidsAlert,
  updateKidsRoom,
  updateKidsSchedule,
  updateKidsSettings,
  updateKidsTeamMember,
  updateVisitorKidsCheckin,
  upsertKidsChildProfile,
  upsertMyChildCare,
} from './kids-api';

export { useKidsAccessQuery };

export const kidsKeys = {
  all: ['kids'] as const,
  access: () => KIDS_ACCESS_QUERY_KEY,
  myChildrenCheckins: () => [...kidsKeys.all, 'me', 'checkins'] as const,
  myChildrenCare: () => [...kidsKeys.all, 'me', 'children-care'] as const,
  settings: () => [...kidsKeys.all, 'settings'] as const,
  team: () => [...kidsKeys.all, 'team'] as const,
  rooms: () => [...kidsKeys.all, 'rooms'] as const,
  childrenPrefix: () => [...kidsKeys.all, 'children'] as const,
  children: (query: SearchKidsChildrenQuery) => [...kidsKeys.all, 'children', query] as const,
  schedules: () => [...kidsKeys.all, 'schedules'] as const,
  sessions: () => [...kidsKeys.all, 'sessions'] as const,
  sessionDetailPrefix: () => [...kidsKeys.all, 'session'] as const,
  sessionDetail: (sessionId: string) => [...kidsKeys.all, 'session', sessionId] as const,
  alertsPrefix: () => [...kidsKeys.all, 'alerts'] as const,
  alerts: (query: ListKidsAlertsQuery) => [...kidsKeys.all, 'alerts', query] as const,
  guardianCandidates: (search: string) => [...kidsKeys.all, 'guardian-candidates', search] as const,
  dependentLinkRequests: () => [...kidsKeys.all, 'dependent-link-requests'] as const,
};

export function useMyChildrenCheckinsQuery(
  options: {
    enabled?: boolean;
    refetchInterval?:
      number | false | ((data: MyKidsCheckinsResponseDto | undefined) => number | false);
  } = {},
) {
  const { apiClient } = useAuth();
  const refetchInterval = options.refetchInterval ?? false;
  return useQuery({
    queryKey: kidsKeys.myChildrenCheckins(),
    queryFn: () => listMyChildrenCheckins(apiClient),
    enabled: options.enabled ?? true,
    refetchInterval:
      typeof refetchInterval === 'function'
        ? (query) => refetchInterval(query.state.data)
        : refetchInterval,
    refetchIntervalInBackground: false,
  });
}

export function useMyChildrenCareQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.myChildrenCare(),
    queryFn: () => listMyChildrenCare(apiClient),
    enabled,
  });
}

export function useUpsertMyChildCareMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      childPersonId,
      input,
    }: {
      childPersonId: string;
      input: UpsertMyChildCareInput;
    }) => upsertMyChildCare(apiClient, childPersonId, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: kidsKeys.myChildrenCare() });
    },
  });
}

export function useKidsSettingsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.settings(),
    queryFn: () => getKidsSettings(apiClient),
    enabled,
  });
}

export function useUpdateKidsSettingsMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateKidsChurchSettingsInput) => updateKidsSettings(apiClient, input),
    onSuccess: async (settings) => {
      qc.setQueryData(kidsKeys.settings(), settings);
    },
  });
}

export function useKidsTeamQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.team(),
    queryFn: () => listKidsTeam(apiClient),
    enabled,
  });
}

export function useAddKidsTeamMemberMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKidsTeamMemberInput) => addKidsTeamMember(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.team() }),
        qc.invalidateQueries({ queryKey: kidsKeys.access() }),
        qc.invalidateQueries({ queryKey: ['kids-scheduling'] }),
        qc.invalidateQueries({ queryKey: ['auth', 'me'] }),
        qc.invalidateQueries({ queryKey: ['users'] }),
        qc.invalidateQueries({ queryKey: ['members-overview'] }),
      ]);
    },
  });
}

export function useUpdateKidsTeamMemberMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateKidsTeamMemberInput }) =>
      updateKidsTeamMember(apiClient, id, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.team() }),
        qc.invalidateQueries({ queryKey: kidsKeys.access() }),
        qc.invalidateQueries({ queryKey: ['kids-scheduling'] }),
        qc.invalidateQueries({ queryKey: ['auth', 'me'] }),
        qc.invalidateQueries({ queryKey: ['users'] }),
        qc.invalidateQueries({ queryKey: ['members-overview'] }),
      ]);
    },
  });
}

export function useKidsRoomsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.rooms(),
    queryFn: () => listKidsRooms(apiClient),
    enabled,
  });
}

export function useSeedKidsRoomsMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => seedDefaultKidsRooms(apiClient),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: kidsKeys.rooms() });
    },
  });
}

export function useCreateKidsRoomMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKidsRoomInput) => createKidsRoom(apiClient, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: kidsKeys.rooms() });
    },
  });
}

export function useUpdateKidsRoomMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateKidsRoomInput }) =>
      updateKidsRoom(apiClient, id, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.rooms() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useKidsChildrenSearchQuery(query: SearchKidsChildrenQuery, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.children(query),
    queryFn: () => searchKidsChildren(apiClient, query),
    enabled,
  });
}

export function useUpsertKidsChildProfileMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      childPersonId,
      input,
    }: {
      childPersonId: string;
      input: UpsertKidsChildProfileInput;
    }) => upsertKidsChildProfile(apiClient, childPersonId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.myChildrenCare() }),
      ]);
    },
  });
}

export function useKidsSessionsQuery(
  enabled = true,
  options: { includeActiveDetail?: boolean } = {},
) {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  const query =
    options.includeActiveDetail !== undefined
      ? { includeActiveDetail: options.includeActiveDetail }
      : undefined;
  return useQuery({
    queryKey: query ? [...kidsKeys.sessions(), query] : kidsKeys.sessions(),
    queryFn: async () => {
      const response = await listKidsSessions(apiClient, query);
      if (response.initialDetail) {
        qc.setQueryData(
          kidsKeys.sessionDetail(response.initialDetail.session.id),
          response.initialDetail,
        );
      }
      return response;
    },
    enabled,
  });
}

export function useKidsSessionDetailQuery(sessionId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.sessionDetail(sessionId ?? ''),
    queryFn: () => getKidsSessionDetail(apiClient, sessionId!),
    enabled: enabled && sessionId !== null,
  });
}

export function useKidsSchedulesQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.schedules(),
    queryFn: () => listKidsSchedules(apiClient),
    enabled,
  });
}

export function useCreateKidsScheduleMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKidsServiceScheduleInput) => createKidsSchedule(apiClient, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.schedules() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
      ]);
    },
  });
}

export function useUpdateKidsScheduleMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateKidsServiceScheduleInput }) =>
      updateKidsSchedule(apiClient, id, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.schedules() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
      ]);
    },
  });
}

export function useDeleteKidsScheduleMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteKidsSchedule(apiClient, id),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.schedules() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
      ]);
    },
  });
}

export function useOpenKidsScheduleNowMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => openKidsScheduleNow(apiClient, id),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.schedules() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useExtendKidsSessionMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, input }: { sessionId: string; input: ExtendKidsSessionInput }) =>
      extendKidsSession(apiClient, sessionId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useOpenKidsSessionMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKidsSessionInput) => openKidsSession(apiClient, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: kidsKeys.sessions() });
    },
  });
}

export function useCloseKidsSessionMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, input }: { sessionId: string; input: CloseKidsSessionInput }) =>
      closeKidsSession(apiClient, sessionId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useCancelKidsSessionOpeningMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => cancelKidsSessionOpening(apiClient, sessionId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.schedules() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useCreateKidsCheckinMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, input }: { sessionId: string; input: CreateKidsCheckinInput }) =>
      createKidsCheckin(apiClient, sessionId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useBatchCreateKidsCheckinsMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, input }: { sessionId: string; input: BatchCreateKidsCheckinInput }) =>
      batchCreateKidsCheckins(apiClient, sessionId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.myChildrenCheckins() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useQuickVisitorCheckinMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, input }: { sessionId: string; input: QuickVisitorCheckinInput }) =>
      quickVisitorKidsCheckin(apiClient, sessionId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useChangeCheckinRoomMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ checkinId, input }: { checkinId: string; input: ChangeCheckinRoomInput }) =>
      changeKidsCheckinRoom(apiClient, checkinId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useUpdateVisitorCheckinMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ checkinId, input }: { checkinId: string; input: UpdateVisitorCheckinInput }) =>
      updateVisitorKidsCheckin(apiClient, checkinId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useCheckoutKidsCheckinMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ checkinId, input }: { checkinId: string; input: CheckoutKidsCheckinInput }) =>
      checkoutKidsCheckin(apiClient, checkinId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useCancelKidsCheckinMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (checkinId: string) => cancelKidsCheckin(apiClient, checkinId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
      ]);
    },
  });
}

export function useTriggerKidsAlertMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ checkinId, input }: { checkinId: string; input: CreateKidsAlertInput }) =>
      triggerKidsAlert(apiClient, checkinId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useKidsAlertsQuery(
  query: ListKidsAlertsQuery,
  options: { enabled?: boolean; refetchInterval?: number | false } = {},
) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.alerts(query),
    queryFn: () => listKidsAlerts(apiClient, query),
    enabled: options.enabled ?? true,
    refetchInterval: options.refetchInterval ?? false,
    refetchIntervalInBackground: false,
  });
}

export function useMarkAlertDisplayedMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) => markKidsAlertDisplayed(apiClient, alertId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useResolveAlertMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) => resolveKidsAlert(apiClient, alertId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useCancelAlertMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) => cancelKidsAlert(apiClient, alertId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.alertsPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
      ]);
    },
  });
}

export function useKidsGuardianCandidatesQuery(search: string, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.guardianCandidates(search),
    queryFn: () => searchKidsGuardianCandidates(apiClient, search),
    enabled,
  });
}

export function useLinkKidsChildGuardianMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      childPersonId,
      input,
    }: {
      childPersonId: string;
      input: CreatePersonGuardianInput;
    }) => linkKidsChildGuardian(apiClient, childPersonId, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: kidsKeys.childrenPrefix() }),
        qc.invalidateQueries({ queryKey: ['people'] }),
      ]);
    },
  });
}

export function useKidsDependentLinkRequestsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: kidsKeys.dependentLinkRequests(),
    queryFn: () => listKidsDependentLinkRequests(apiClient),
    enabled,
  });
}

export function useApproveKidsDependentLinkRequestMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => approveKidsDependentLinkRequest(apiClient, requestId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.dependentLinkRequests() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessions() }),
        qc.invalidateQueries({ queryKey: kidsKeys.sessionDetailPrefix() }),
        qc.invalidateQueries({ queryKey: ['people'] }),
      ]);
    },
  });
}

export function useRejectKidsDependentLinkRequestMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => rejectKidsDependentLinkRequest(apiClient, requestId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: kidsKeys.dependentLinkRequests() }),
        qc.invalidateQueries({ queryKey: ['people', 'dependent-link-requests'] }),
      ]);
    },
  });
}
