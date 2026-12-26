import {
  ImportChordChartUrlResponseSchema,
  WorshipServiceChartsResponseSchema,
  WorshipSongChartDetailResponseSchema,
  WorshipSongChartRevisionsResponseSchema,
  type ImportChordChartUrlInput,
  type ImportChordChartUrlResponseDto,
  type RestoreWorshipSongChartRevisionInput,
  type UpsertWorshipSongChartInput,
  type WorshipServiceChartsResponseDto,
  type WorshipSongChartDetailResponseDto,
  type WorshipSongChartRevisionsResponseDto,
} from '@comuniva/shared';
import { getApiClient, type ApiClient } from '@/lib/api-client';

export function createWorshipChordEditorApi(client: ApiClient = getApiClient()) {
  return {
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
  };
}

export const worshipChordEditorApi = createWorshipChordEditorApi();
