import {
  ImportChordChartUrlResponseSchema,
  WorshipChartPreferencesResponseSchema,
  WorshipServiceChartsResponseSchema,
  WorshipSongChartCustomizationDtoSchema,
  WorshipSongChartDetailResponseSchema,
  WorshipSongChartRevisionsResponseSchema,
  WorshipSongTablatureDtoSchema,
  WorshipSongTablaturesResponseSchema,
  type CreateWorshipSongTablatureInput,
  type ImportChordChartUrlInput,
  type ImportChordChartUrlResponseDto,
  type ReorderWorshipSongTablaturesInput,
  type RestoreWorshipSongChartRevisionInput,
  type UpdateWorshipChartPreferencesInput,
  type UpdateWorshipSongTablatureInput,
  type UpsertWorshipSongChartCustomizationInput,
  type UpsertWorshipSongChartInput,
  type WorshipChartPreferencesResponseDto,
  type WorshipServiceChartsResponseDto,
  type WorshipSongChartCustomizationDto,
  type WorshipSongChartDetailResponseDto,
  type WorshipSongChartRevisionsResponseDto,
  type WorshipSongTablatureDto,
  type WorshipSongTablaturesResponseDto,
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

    createSongTablature(
      songId: string,
      input: CreateWorshipSongTablatureInput,
    ): Promise<WorshipSongTablatureDto> {
      return client.post(
        `/worship-charts/songs/${songId}/tablatures`,
        input,
        WorshipSongTablatureDtoSchema,
      );
    },

    updateSongTablature(
      songId: string,
      tablatureId: string,
      input: UpdateWorshipSongTablatureInput,
    ): Promise<WorshipSongTablatureDto> {
      return client.patch(
        `/worship-charts/songs/${songId}/tablatures/${tablatureId}`,
        input,
        WorshipSongTablatureDtoSchema,
      );
    },

    deleteSongTablature(songId: string, tablatureId: string): Promise<void> {
      return client.delete(`/worship-charts/songs/${songId}/tablatures/${tablatureId}`);
    },

    reorderSongTablatures(
      songId: string,
      input: ReorderWorshipSongTablaturesInput,
    ): Promise<WorshipSongTablaturesResponseDto> {
      return client.put(
        `/worship-charts/songs/${songId}/tablatures/reorder`,
        input,
        WorshipSongTablaturesResponseSchema,
      );
    },
  };
}

export const worshipChordEditorApi = createWorshipChordEditorApi();
