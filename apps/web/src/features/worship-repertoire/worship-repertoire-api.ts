import {
  DeleteWorshipTagResponseSchema,
  SeedDefaultWorshipTagsResponseSchema,
  WorshipServiceRepertoireDetailDtoSchema,
  WorshipServiceRepertoireListResponseSchema,
  WorshipSongDtoSchema,
  WorshipSongTagDtoSchema,
  WorshipSongTagsResponseSchema,
  WorshipSongsResponseSchema,
  type AddRepertoireItemInput,
  type AddRepertoireItemsBatchInput,
  type CreateWorshipSongInput,
  type CreateWorshipSongTagInput,
  type DeleteWorshipTagResponseDto,
  type ListRepertoireServicesQuery,
  type ListWorshipSongsQuery,
  type ReorderRepertoireItemsInput,
  type SeedDefaultWorshipTagsResponseDto,
  type UpdateRepertoireItemInput,
  type UpdateWorshipSongInput,
  type UpdateWorshipSongTagInput,
  type WorshipServiceRepertoireDetailDto,
  type WorshipServiceRepertoireListResponseDto,
  type WorshipSongDto,
  type WorshipSongTagDto,
  type WorshipSongTagsResponseDto,
  type WorshipSongsResponseDto,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

export function buildSongsListPath(query: Partial<ListWorshipSongsQuery> = {}): string {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.tagId) params.set('tagId', query.tagId);
  if (query.key) params.set('key', query.key);
  if (query.isActive !== undefined) params.set('isActive', String(query.isActive));
  const qs = params.toString();
  return qs.length > 0 ? `/worship-repertoire/songs?${qs}` : '/worship-repertoire/songs';
}

export function buildRepertoireServicesPath(
  query: Partial<ListRepertoireServicesQuery> = {},
): string {
  const params = new URLSearchParams();
  if (query.year !== undefined) params.set('year', String(query.year));
  if (query.month !== undefined) params.set('month', String(query.month));
  if (query.includeFirstDetail !== undefined) {
    params.set('includeFirstDetail', String(query.includeFirstDetail));
  }
  const qs = params.toString();
  return qs.length > 0 ? `/worship-repertoire/services?${qs}` : '/worship-repertoire/services';
}

export function listWorshipSongTags(apiClient: ApiClient): Promise<WorshipSongTagsResponseDto> {
  return apiClient.get('/worship-repertoire/tags', WorshipSongTagsResponseSchema);
}

export function seedDefaultWorshipTags(
  apiClient: ApiClient,
): Promise<SeedDefaultWorshipTagsResponseDto> {
  return apiClient.post(
    '/worship-repertoire/tags/seed-defaults',
    {},
    SeedDefaultWorshipTagsResponseSchema,
  );
}

export function createWorshipSongTag(
  apiClient: ApiClient,
  input: CreateWorshipSongTagInput,
): Promise<WorshipSongTagDto> {
  return apiClient.post('/worship-repertoire/tags', input, WorshipSongTagDtoSchema);
}

export function updateWorshipSongTag(
  apiClient: ApiClient,
  tagId: string,
  input: UpdateWorshipSongTagInput,
): Promise<WorshipSongTagDto> {
  return apiClient.patch(`/worship-repertoire/tags/${tagId}`, input, WorshipSongTagDtoSchema);
}

export function deleteWorshipSongTag(
  apiClient: ApiClient,
  tagId: string,
): Promise<DeleteWorshipTagResponseDto> {
  return apiClient.delete(`/worship-repertoire/tags/${tagId}`, DeleteWorshipTagResponseSchema);
}

export function listWorshipSongs(
  apiClient: ApiClient,
  query: Partial<ListWorshipSongsQuery> = {},
): Promise<WorshipSongsResponseDto> {
  return apiClient.get(buildSongsListPath(query), WorshipSongsResponseSchema);
}

export function getWorshipSongById(apiClient: ApiClient, songId: string): Promise<WorshipSongDto> {
  return apiClient.get(`/worship-repertoire/songs/${songId}`, WorshipSongDtoSchema);
}

export function createWorshipSong(
  apiClient: ApiClient,
  input: CreateWorshipSongInput,
): Promise<WorshipSongDto> {
  return apiClient.post('/worship-repertoire/songs', input, WorshipSongDtoSchema);
}

export function updateWorshipSong(
  apiClient: ApiClient,
  songId: string,
  input: UpdateWorshipSongInput,
): Promise<WorshipSongDto> {
  return apiClient.patch(`/worship-repertoire/songs/${songId}`, input, WorshipSongDtoSchema);
}

export function listRepertoireServices(
  apiClient: ApiClient,
  query: Partial<ListRepertoireServicesQuery> = {},
): Promise<WorshipServiceRepertoireListResponseDto> {
  return apiClient.get(
    buildRepertoireServicesPath(query),
    WorshipServiceRepertoireListResponseSchema,
  );
}

export function getServiceRepertoireDetail(
  apiClient: ApiClient,
  serviceId: string,
): Promise<WorshipServiceRepertoireDetailDto> {
  return apiClient.get(
    `/worship-repertoire/services/${serviceId}`,
    WorshipServiceRepertoireDetailDtoSchema,
  );
}

export function addRepertoireItem(
  apiClient: ApiClient,
  serviceId: string,
  input: AddRepertoireItemInput,
): Promise<WorshipServiceRepertoireDetailDto> {
  return apiClient.post(
    `/worship-repertoire/services/${serviceId}/items`,
    input,
    WorshipServiceRepertoireDetailDtoSchema,
  );
}

export function addRepertoireItemsBatch(
  apiClient: ApiClient,
  serviceId: string,
  input: AddRepertoireItemsBatchInput,
): Promise<WorshipServiceRepertoireDetailDto> {
  return apiClient.post(
    `/worship-repertoire/services/${serviceId}/items/batch`,
    input,
    WorshipServiceRepertoireDetailDtoSchema,
  );
}

export function updateRepertoireItem(
  apiClient: ApiClient,
  serviceId: string,
  itemId: string,
  input: UpdateRepertoireItemInput,
): Promise<WorshipServiceRepertoireDetailDto> {
  return apiClient.patch(
    `/worship-repertoire/services/${serviceId}/items/${itemId}`,
    input,
    WorshipServiceRepertoireDetailDtoSchema,
  );
}

export function reorderRepertoireItems(
  apiClient: ApiClient,
  serviceId: string,
  input: ReorderRepertoireItemsInput,
): Promise<WorshipServiceRepertoireDetailDto> {
  return apiClient.put(
    `/worship-repertoire/services/${serviceId}/items/reorder`,
    input,
    WorshipServiceRepertoireDetailDtoSchema,
  );
}

export function removeRepertoireItem(
  apiClient: ApiClient,
  serviceId: string,
  itemId: string,
): Promise<WorshipServiceRepertoireDetailDto> {
  return apiClient.delete(
    `/worship-repertoire/services/${serviceId}/items/${itemId}`,
    WorshipServiceRepertoireDetailDtoSchema,
  );
}
