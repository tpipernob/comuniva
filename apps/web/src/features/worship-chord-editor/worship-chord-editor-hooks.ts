import type {
  CreateWorshipSongTablatureInput,
  ImportChordChartUrlInput,
  ReorderWorshipSongTablaturesInput,
  RestoreWorshipSongChartRevisionInput,
  UpdateWorshipChartPreferencesInput,
  UpdateWorshipSongTablatureInput,
  UpsertWorshipSongChartCustomizationInput,
  UpsertWorshipSongChartInput,
  WorshipSongChartDetailResponseDto,
} from '@comuniva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { worshipRepertoireKeys } from '@/features/worship-repertoire/worship-repertoire-hooks';
import { worshipChordEditorApi } from './worship-chord-editor-api';

export const worshipChordEditorKeys = {
  all: ['worship-charts'] as const,
  preferences: () => [...worshipChordEditorKeys.all, 'preferences'] as const,
  songChart: (songId: string) => [...worshipChordEditorKeys.all, 'song', songId] as const,
  revisions: (songId: string) => [...worshipChordEditorKeys.all, 'revisions', songId] as const,
  serviceCharts: (serviceId: string) =>
    [...worshipChordEditorKeys.all, 'service', serviceId] as const,
};

export function useWorshipChartPreferencesQuery(enabled = true) {
  return useQuery({
    queryKey: worshipChordEditorKeys.preferences(),
    queryFn: () => worshipChordEditorApi.getChartPreferences(),
    staleTime: 5 * 60_000,
    retry: 1,
    enabled,
  });
}

export function useUpdateWorshipChartPreferencesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWorshipChartPreferencesInput) =>
      worshipChordEditorApi.updateChartPreferences(input),
    onSuccess: (data) => {
      queryClient.setQueryData(worshipChordEditorKeys.preferences(), data);
    },
  });
}

export function useSongChartQuery(songId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: worshipChordEditorKeys.songChart(songId ?? ''),
    queryFn: () => worshipChordEditorApi.getSongChart(songId ?? ''),
    enabled: Boolean(songId) && enabled,
  });
}

export function useSongChartRevisionsQuery(songId: string | undefined, enabled = false) {
  return useQuery({
    queryKey: worshipChordEditorKeys.revisions(songId ?? ''),
    queryFn: () => worshipChordEditorApi.listSongChartRevisions(songId ?? ''),
    enabled: Boolean(songId) && enabled,
  });
}

export function useServiceChartsQuery(serviceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: worshipChordEditorKeys.serviceCharts(serviceId ?? ''),
    queryFn: () => worshipChordEditorApi.getServiceCharts(serviceId ?? ''),
    enabled: Boolean(serviceId) && enabled,
  });
}

export function useUpsertSongChartMutation(songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertWorshipSongChartInput) =>
      worshipChordEditorApi.upsertSongChart(songId, input),
    onSuccess: (data) => {
      queryClient.setQueryData(worshipChordEditorKeys.songChart(songId), data);
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.revisions(songId) });
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.all });
      void queryClient.invalidateQueries({ queryKey: worshipRepertoireKeys.all });
    },
  });
}

export function useRestoreSongChartRevisionMutation(songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      revisionId,
      input,
    }: {
      revisionId: string;
      input: RestoreWorshipSongChartRevisionInput;
    }) => worshipChordEditorApi.restoreSongChartRevision(songId, revisionId, input),
    onSuccess: (data) => {
      queryClient.setQueryData(worshipChordEditorKeys.songChart(songId), data);
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.revisions(songId) });
    },
  });
}

export function useImportChartUrlMutation() {
  return useMutation({
    mutationFn: (input: ImportChordChartUrlInput) => worshipChordEditorApi.importFromUrl(input),
  });
}

export function useUpsertSongChartCustomizationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      songId,
      input,
    }: {
      songId: string;
      input: UpsertWorshipSongChartCustomizationInput;
    }) => worshipChordEditorApi.upsertSongChartCustomization(songId, input),
    onSuccess: (customization, { songId }) => {
      queryClient.setQueryData<WorshipSongChartDetailResponseDto | undefined>(
        worshipChordEditorKeys.songChart(songId),
        (prev) => (prev ? { ...prev, customization } : prev),
      );
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.songChart(songId) });
      void queryClient.invalidateQueries({
        queryKey: [...worshipChordEditorKeys.all, 'service'],
      });
    },
  });
}

export function useDeleteSongChartCustomizationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (songId: string) => worshipChordEditorApi.deleteSongChartCustomization(songId),
    onSuccess: (_data, songId) => {
      queryClient.setQueryData<WorshipSongChartDetailResponseDto | undefined>(
        worshipChordEditorKeys.songChart(songId),
        (prev) => (prev ? { ...prev, customization: null } : prev),
      );
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.songChart(songId) });
      void queryClient.invalidateQueries({
        queryKey: [...worshipChordEditorKeys.all, 'service'],
      });
    },
  });
}

export function useCreateSongTablatureMutation(songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorshipSongTablatureInput) =>
      worshipChordEditorApi.createSongTablature(songId, input),
    onSuccess: (created) => {
      queryClient.setQueryData<WorshipSongChartDetailResponseDto | undefined>(
        worshipChordEditorKeys.songChart(songId),
        (prev) => (prev ? { ...prev, tablatures: [...prev.tablatures, created] } : prev),
      );
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.songChart(songId) });
      void queryClient.invalidateQueries({
        queryKey: [...worshipChordEditorKeys.all, 'service'],
      });
    },
  });
}

export function useUpdateSongTablatureMutation(songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tablatureId,
      input,
    }: {
      tablatureId: string;
      input: UpdateWorshipSongTablatureInput;
    }) => worshipChordEditorApi.updateSongTablature(songId, tablatureId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData<WorshipSongChartDetailResponseDto | undefined>(
        worshipChordEditorKeys.songChart(songId),
        (prev) =>
          prev
            ? {
                ...prev,
                tablatures: prev.tablatures.map((tab) => (tab.id === updated.id ? updated : tab)),
              }
            : prev,
      );
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.songChart(songId) });
      void queryClient.invalidateQueries({
        queryKey: [...worshipChordEditorKeys.all, 'service'],
      });
    },
  });
}

export function useDeleteSongTablatureMutation(songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tablatureId: string) =>
      worshipChordEditorApi.deleteSongTablature(songId, tablatureId),
    onSuccess: (_data, tablatureId) => {
      queryClient.setQueryData<WorshipSongChartDetailResponseDto | undefined>(
        worshipChordEditorKeys.songChart(songId),
        (prev) =>
          prev
            ? {
                ...prev,
                tablatures: prev.tablatures.filter((tab) => tab.id !== tablatureId),
              }
            : prev,
      );
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.songChart(songId) });
      void queryClient.invalidateQueries({
        queryKey: [...worshipChordEditorKeys.all, 'service'],
      });
    },
  });
}

export function useReorderSongTablaturesMutation(songId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReorderWorshipSongTablaturesInput) =>
      worshipChordEditorApi.reorderSongTablatures(songId, input),
    onSuccess: ({ data }) => {
      queryClient.setQueryData<WorshipSongChartDetailResponseDto | undefined>(
        worshipChordEditorKeys.songChart(songId),
        (prev) => (prev ? { ...prev, tablatures: data } : prev),
      );
      void queryClient.invalidateQueries({ queryKey: worshipChordEditorKeys.songChart(songId) });
      void queryClient.invalidateQueries({
        queryKey: [...worshipChordEditorKeys.all, 'service'],
      });
    },
  });
}
