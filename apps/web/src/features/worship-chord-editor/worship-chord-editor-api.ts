import {
  ImportChordChartUrlResponseSchema,
  WorshipChartPreferencesResponseSchema,
  WorshipServiceChartsResponseSchema,
  WorshipSongChartCustomizationDtoSchema,
  WorshipSongChartDetailResponseSchema,
  WorshipSongChartRevisionsResponseSchema,
  type ImportChordChartUrlInput,
  type ImportChordChartUrlResponseDto,
  type RestoreWorshipSongChartRevisionInput,
  type UpdateWorshipChartPreferencesInput,
  type UpsertWorshipSongChartCustomizationInput,
  type UpsertWorshipSongChartInput,
  type WorshipChartPreferencesResponseDto,
  type WorshipServiceChartsResponseDto,
  type WorshipSongChartCustomizationDto,
  type WorshipSongChartDetailResponseDto,
  type WorshipSongChartRevisionsResponseDto,
} from '@comuniva/shared';
import { getApiClient, type ApiClient } from '@/lib/api-client';

export function createWorshipChordEditorApi(client: ApiClient = getApiClient()) {
  return {
    getChartPreferences(): Promise<WorshipChartPreferencesResponseDto> {
      return client.get('/worship-charts/preferences', WorshipChartPreferencesResponseSchema);
    },

    updateChartPreferences(
      input: UpdateWorshipChartPreferencesInput,
    ): Promise<WorshipChartPreferencesResponseDto> {
      return client.patch(
        '/worship-charts/preferences',
        input,
        WorshipChartPreferencesResponseSchema,
      );
    },

    getSongChart(songId: string): Promise<WorshipSongChartDetailResponseDto> {
      return client.get(`/worship-charts/songs/${songId}`, WorshipSongChartDetailResponseSchema);
    },

    upsertSongChart(
      songId: string,
      input: UpsertWorshipSongChartInput,
    ): Promise<WorshipSongChartDetailResponseDto> {
      return client.put(
        `/worship-charts/songs/${songId}`,
        input,
        WorshipSongChartDetailResponseSchema,
      );
    },

    listSongChartRevisions(songId: string): Promise<WorshipSongChartRevisionsResponseDto> {
      return client.get(
        `/worship-charts/songs/${songId}/revisions`,
        WorshipSongChartRevisionsResponseSchema,
      );
    },

    restoreSongChartRevision(
      songId: string,
      revisionId: string,
      input: RestoreWorshipSongChartRevisionInput,
    ): Promise<WorshipSongChartDetailResponseDto> {
      return client.post(
        `/worship-charts/songs/${songId}/revisions/${revisionId}/restore`,
        input,
        WorshipSongChartDetailResponseSchema,
      );
    },

    getServiceCharts(serviceId: string): Promise<WorshipServiceChartsResponseDto> {
      return client.get(
        `/worship-charts/services/${serviceId}`,
        WorshipServiceChartsResponseSchema,
      );
    },

    importFromUrl(input: ImportChordChartUrlInput): Promise<ImportChordChartUrlResponseDto> {
      return client.post('/worship-charts/import-url', input, ImportChordChartUrlResponseSchema);
    },

    upsertSongChartCustomization(
      songId: string,
      input: UpsertWorshipSongChartCustomizationInput,
    ): Promise<WorshipSongChartCustomizationDto> {
      return client.put(
        `/worship-charts/songs/${songId}/customization`,
        input,
        WorshipSongChartCustomizationDtoSchema,
      );
    },

    deleteSongChartCustomization(songId: string): Promise<void> {
      return client.delete(`/worship-charts/songs/${songId}/customization`);
    },
  };
}

export const worshipChordEditorApi = createWorshipChordEditorApi();
