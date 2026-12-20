import {
  HolyricsBridgeDtoSchema,
  HolyricsBridgeStatusResponseSchema,
  HolyricsBridgeTestAlertDtoSchema,
  HolyricsBridgeWithTokenDtoSchema,
  HolyricsBridgesListResponseSchema,
  type CreateBridgeTestAlertInput,
  type CreateHolyricsBridgeInput,
  type HolyricsBridgeDto,
  type HolyricsBridgeStatusResponseDto,
  type HolyricsBridgeTestAlertDto,
  type HolyricsBridgeWithTokenDto,
  type HolyricsBridgesListResponseDto,
  type UpdateHolyricsBridgeInput,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

export function getHolyricsBridgeStatus(api: ApiClient): Promise<HolyricsBridgeStatusResponseDto> {
  return api.get('/holyrics-bridge/status', HolyricsBridgeStatusResponseSchema);
}

export function listHolyricsBridges(api: ApiClient): Promise<HolyricsBridgesListResponseDto> {
  return api.get('/holyrics-bridge', HolyricsBridgesListResponseSchema);
}

export function createHolyricsBridge(
  api: ApiClient,
  input: CreateHolyricsBridgeInput,
): Promise<HolyricsBridgeWithTokenDto> {
  return api.post('/holyrics-bridge', input, HolyricsBridgeWithTokenDtoSchema);
}

export function updateHolyricsBridge(
  api: ApiClient,
  id: string,
  input: UpdateHolyricsBridgeInput,
): Promise<HolyricsBridgeDto> {
  return api.patch(`/holyrics-bridge/${id}`, input, HolyricsBridgeDtoSchema);
}

export function rotateHolyricsBridgeToken(
  api: ApiClient,
  id: string,
): Promise<HolyricsBridgeWithTokenDto> {
  return api.post(`/holyrics-bridge/${id}/rotate-token`, {}, HolyricsBridgeWithTokenDtoSchema);
}

export function sendHolyricsBridgeTestAlert(
  api: ApiClient,
  id: string,
  input: CreateBridgeTestAlertInput = {},
): Promise<HolyricsBridgeTestAlertDto> {
  return api.post(`/holyrics-bridge/${id}/test-alert`, input, HolyricsBridgeTestAlertDtoSchema);
}
