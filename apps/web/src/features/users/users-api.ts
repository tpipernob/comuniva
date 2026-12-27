import {
  ChurchUserDtoSchema,
  PaginatedChurchAccessAuditLogsResponseSchema,
  PaginatedChurchUsersResponseSchema,
  type ChurchUserDto,
  type ListChurchAccessAuditLogsQuery,
  type ListChurchUsersQuery,
  type PaginatedChurchAccessAuditLogsResponse,
  type PaginatedChurchUsersResponse,
  type PreRegisterChurchUserInput,
  type UpdateChurchUserRoleInput,
  type UpdateChurchUserStatusInput,
  type UpdateMinistriesAssignmentInput,
} from '@comuniva/shared';
import type { ApiClient } from '@/lib/api-client';

function buildUsersPath(query: Partial<ListChurchUsersQuery>): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.search && query.search.trim().length > 0) params.set('search', query.search.trim());
  if (query.role !== undefined) params.set('role', query.role);
  if (query.status !== undefined) params.set('status', query.status);
  if (query.ministry !== undefined) params.set('ministry', query.ministry);
  const qs = params.toString();
  return qs.length > 0 ? `/users?${qs}` : '/users';
}

function buildAuditLogsPath(query: Partial<ListChurchAccessAuditLogsQuery>): string {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.action !== undefined) params.set('action', query.action);
  if (query.targetUserId !== undefined) params.set('targetUserId', query.targetUserId);
  const qs = params.toString();
  return qs.length > 0 ? `/users/audit-logs?${qs}` : '/users/audit-logs';
}

export function listChurchUsers(
  apiClient: ApiClient,
  query: Partial<ListChurchUsersQuery>,
): Promise<PaginatedChurchUsersResponse> {
  return apiClient.get(buildUsersPath(query), PaginatedChurchUsersResponseSchema);
}

export function preRegisterChurchUser(
  apiClient: ApiClient,
  input: PreRegisterChurchUserInput,
): Promise<ChurchUserDto> {
  return apiClient.post('/users', input, ChurchUserDtoSchema);
}

export function updateChurchUserRole(
  apiClient: ApiClient,
  userId: string,
  input: UpdateChurchUserRoleInput,
): Promise<ChurchUserDto> {
  return apiClient.patch(`/users/${userId}/role`, input, ChurchUserDtoSchema);
}

export function updateChurchUserStatus(
  apiClient: ApiClient,
  userId: string,
  input: UpdateChurchUserStatusInput,
): Promise<ChurchUserDto> {
  return apiClient.patch(`/users/${userId}/status`, input, ChurchUserDtoSchema);
}

export function updateChurchUserMinistries(
  apiClient: ApiClient,
  userId: string,
  input: UpdateMinistriesAssignmentInput,
): Promise<ChurchUserDto> {
  return apiClient.put(`/users/${userId}/ministries`, input, ChurchUserDtoSchema);
}

export function cancelPreRegisteredChurchUser(apiClient: ApiClient, userId: string): Promise<void> {
  return apiClient.delete(`/users/${userId}`);
}

export function listChurchAccessAuditLogs(
  apiClient: ApiClient,
  query: Partial<ListChurchAccessAuditLogsQuery>,
): Promise<PaginatedChurchAccessAuditLogsResponse> {
  return apiClient.get(buildAuditLogsPath(query), PaginatedChurchAccessAuditLogsResponseSchema);
}
