import type {
  CreateBridgeTestAlertInput,
  CreateHolyricsBridgeInput,
  UpdateHolyricsBridgeInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  createHolyricsBridge,
  getHolyricsBridgeStatus,
  listHolyricsBridges,
  rotateHolyricsBridgeToken,
  sendHolyricsBridgeTestAlert,
  updateHolyricsBridge,
} from './holyrics-bridge-api';

export const holyricsBridgeKeys = {
  all: ['holyrics-bridge'] as const,
  status: () => [...holyricsBridgeKeys.all, 'status'] as const,
  list: () => [...holyricsBridgeKeys.all, 'list'] as const,
};

export function useHolyricsBridgeStatusQuery(options?: {
  enabled?: boolean;
  refetchInterval?: number | false;
}) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: holyricsBridgeKeys.status(),
    queryFn: () => getHolyricsBridgeStatus(apiClient),
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refetchInterval ?? false,
    refetchIntervalInBackground: false,
  });
}

export function useHolyricsBridgesQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: holyricsBridgeKeys.list(),
    queryFn: () => listHolyricsBridges(apiClient),
    enabled,
  });
}

export function useCreateHolyricsBridgeMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateHolyricsBridgeInput) => createHolyricsBridge(apiClient, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: holyricsBridgeKeys.all });
    },
  });
}

export function useUpdateHolyricsBridgeMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateHolyricsBridgeInput }) =>
      updateHolyricsBridge(apiClient, id, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: holyricsBridgeKeys.all });
    },
  });
}

export function useRotateHolyricsBridgeTokenMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rotateHolyricsBridgeToken(apiClient, id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: holyricsBridgeKeys.all });
    },
  });
}

export function useSendHolyricsBridgeTestAlertMutation() {
  const { apiClient } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input?: CreateBridgeTestAlertInput }) =>
      sendHolyricsBridgeTestAlert(apiClient, id, input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: holyricsBridgeKeys.all });
    },
  });
}
