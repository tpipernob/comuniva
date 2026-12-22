import type {
  AddRepertoireItemInput,
  AddRepertoireItemsBatchInput,
  CreateWorshipSongInput,
  CreateWorshipSongTagInput,
  ListRepertoireServicesQuery,
  ListWorshipSongsQuery,
  ReorderRepertoireItemsInput,
  UpdateRepertoireItemInput,
  UpdateWorshipSongInput,
  UpdateWorshipSongTagInput,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';
import {
  addRepertoireItem,
  addRepertoireItemsBatch,
  createWorshipSong,
  createWorshipSongTag,
  deleteWorshipSongTag,
  getServiceRepertoireDetail,
  getWorshipSongById,
  listRepertoireServices,
  listWorshipSongTags,
  listWorshipSongs,
  removeRepertoireItem,
  reorderRepertoireItems,
  seedDefaultWorshipTags,
  updateRepertoireItem,
  updateWorshipSong,
  updateWorshipSongTag,
} from './worship-repertoire-api';

export const worshipRepertoireKeys = {
  all: ['worship-repertoire'] as const,
  tags: () => [...worshipRepertoireKeys.all, 'tags'] as const,
  songs: (query: Partial<ListWorshipSongsQuery> = {}) =>
    [...worshipRepertoireKeys.all, 'songs', query] as const,
  songDetail: (songId: string) => [...worshipRepertoireKeys.all, 'song', songId] as const,
  services: (query: Partial<ListRepertoireServicesQuery> = {}) =>
    [...worshipRepertoireKeys.all, 'services', query] as const,
  serviceDetail: (serviceId: string) =>
    [...worshipRepertoireKeys.all, 'service-detail', serviceId] as const,
};

export function useWorshipSongTagsQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipRepertoireKeys.tags(),
    queryFn: () => listWorshipSongTags(apiClient),
    enabled,
  });
}

export function useWorshipSongsQuery(query: Partial<ListWorshipSongsQuery> = {}, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipRepertoireKeys.songs(query),
    queryFn: () => listWorshipSongs(apiClient, query),
    enabled,
  });
}

export function useWorshipSongDetailQuery(songId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipRepertoireKeys.songDetail(songId ?? 'none'),
    queryFn: () => getWorshipSongById(apiClient, songId!),
    enabled: Boolean(songId) && enabled,
  });
}

export function useRepertoireServicesQuery(
  query: Partial<ListRepertoireServicesQuery> = {},
  enabled = true,
) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: worshipRepertoireKeys.services(query),
    queryFn: async () => {
      const response = await listRepertoireServices(apiClient, query);
      if (response.initialDetail) {
        queryClient.setQueryData(
          worshipRepertoireKeys.serviceDetail(response.initialDetail.serviceId),
          response.initialDetail,
        );
      }
      return response;
    },
    enabled,
  });
}

export function useServiceRepertoireDetailQuery(serviceId: string | null, enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: worshipRepertoireKeys.serviceDetail(serviceId ?? 'none'),
    queryFn: () => getServiceRepertoireDetail(apiClient, serviceId!),
    enabled: Boolean(serviceId) && enabled,
  });
}

export function useSeedDefaultWorshipTagsMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => seedDefaultWorshipTags(apiClient),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.tags() });
    },
  });
}

export function useCreateWorshipSongTagMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWorshipSongTagInput) => createWorshipSongTag(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.tags() });
    },
  });
}

export function useUpdateWorshipSongTagMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tagId, input }: { tagId: string; input: UpdateWorshipSongTagInput }) =>
      updateWorshipSongTag(apiClient, tagId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useDeleteWorshipSongTagMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (tagId: string) => deleteWorshipSongTag(apiClient, tagId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useCreateWorshipSongMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWorshipSongInput) => createWorshipSong(apiClient, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useUpdateWorshipSongMutation() {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ songId, input }: { songId: string; input: UpdateWorshipSongInput }) =>
      updateWorshipSong(apiClient, songId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useAddRepertoireItemMutation(serviceId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AddRepertoireItemInput) => addRepertoireItem(apiClient, serviceId, input),
    onSuccess: async (detail) => {
      queryClient.setQueryData(worshipRepertoireKeys.serviceDetail(serviceId), detail);
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useAddRepertoireItemsBatchMutation(serviceId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AddRepertoireItemsBatchInput) =>
      addRepertoireItemsBatch(apiClient, serviceId, input),
    onSuccess: async (detail) => {
      queryClient.setQueryData(worshipRepertoireKeys.serviceDetail(serviceId), detail);
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useUpdateRepertoireItemMutation(serviceId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: UpdateRepertoireItemInput }) =>
      updateRepertoireItem(apiClient, serviceId, itemId, input),
    onSuccess: async (detail) => {
      queryClient.setQueryData(worshipRepertoireKeys.serviceDetail(serviceId), detail);
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useReorderRepertoireItemsMutation(serviceId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ReorderRepertoireItemsInput) =>
      reorderRepertoireItems(apiClient, serviceId, input),
    onSuccess: async (detail) => {
      queryClient.setQueryData(worshipRepertoireKeys.serviceDetail(serviceId), detail);
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useRemoveRepertoireItemMutation(serviceId: string) {
  const { apiClient } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (itemId: string) => removeRepertoireItem(apiClient, serviceId, itemId),
    onSuccess: async (detail) => {
      queryClient.setQueryData(worshipRepertoireKeys.serviceDetail(serviceId), detail);
      await queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}
