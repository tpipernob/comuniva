import { z } from 'zod';
import { PaginationQuerySchema, createPaginatedResponseSchema } from './pagination';

export const ChurchRole = {
  ADMIN: 'ADMIN',
  LEADER: 'LEADER',
  MEMBER: 'MEMBER',
} as const;

export type ChurchRole = (typeof ChurchRole)[keyof typeof ChurchRole];

export const ChurchRoleSchema = z.enum([ChurchRole.ADMIN, ChurchRole.LEADER, ChurchRole.MEMBER]);

export const ChurchUserAccessStatus = {
  ACTIVE: 'ACTIVE',
  PENDING_FIRST_LOGIN: 'PENDING_FIRST_LOGIN',
  INACTIVE: 'INACTIVE',
} as const;

export type ChurchUserAccessStatus =
  (typeof ChurchUserAccessStatus)[keyof typeof ChurchUserAccessStatus];

export const ChurchUserAccessStatusSchema = z.enum([
  ChurchUserAccessStatus.ACTIVE,
  ChurchUserAccessStatus.PENDING_FIRST_LOGIN,
  ChurchUserAccessStatus.INACTIVE,
]);

export const ChurchAccessAuditAction = {
  PRE_REGISTERED: 'PRE_REGISTERED',
  ROLE_CHANGED: 'ROLE_CHANGED',
  DEACTIVATED: 'DEACTIVATED',
  REACTIVATED: 'REACTIVATED',
  PRE_REGISTRATION_CANCELLED: 'PRE_REGISTRATION_CANCELLED',
} as const;

export type ChurchAccessAuditAction =
  (typeof ChurchAccessAuditAction)[keyof typeof ChurchAccessAuditAction];

export const ChurchAccessAuditActionSchema = z.enum([
  ChurchAccessAuditAction.PRE_REGISTERED,
  ChurchAccessAuditAction.ROLE_CHANGED,
  ChurchAccessAuditAction.DEACTIVATED,
  ChurchAccessAuditAction.REACTIVATED,
  ChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
]);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const ChurchDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(80),
  timezone: z.string().min(1).max(64),
});

export type ChurchDto = z.infer<typeof ChurchDtoSchema>;

export const UpdateChurchSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome da igreja deve ter pelo menos 2 caracteres.')
      .max(120, 'O nome da igreja deve ter no máximo 120 caracteres.')
      .optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine(isValidTimeZone, 'Fuso horário IANA inválido.')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.timezone !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateChurchInput = z.infer<typeof UpdateChurchSchema>;

export const AuthUserDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1).max(120),
  avatarUrl: z.string().url().nullable(),
});

export type AuthUserDto = z.infer<typeof AuthUserDtoSchema>;

export const AuthSessionDtoSchema = z.object({
  user: AuthUserDtoSchema,
  church: ChurchDtoSchema,
  role: ChurchRoleSchema,
});

export type AuthSessionDto = z.infer<typeof AuthSessionDtoSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['up', 'down']),
  timestamp: z.string().datetime(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

// --- Church User Access Management (`identity-users`) ---

export const MemberAccountAccessSummarySchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  role: ChurchRoleSchema,
  isActive: z.boolean(),
  hasLoggedIn: z.boolean(),
});

export type MemberAccountAccessSummaryDto = z.infer<typeof MemberAccountAccessSummarySchema>;

export const ChurchUserDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1).max(120),
  avatarUrl: z.string().url().nullable(),
  role: ChurchRoleSchema,
  isActive: z.boolean(),
  hasLoggedIn: z.boolean(),
  status: ChurchUserAccessStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ChurchUserDto = z.infer<typeof ChurchUserDtoSchema>;

export const ChurchUsersSummaryDtoSchema = z.object({
  totalUsers: z.number().int().nonnegative(),
  activeAdmins: z.number().int().nonnegative(),
  activeLeaders: z.number().int().nonnegative(),
  activeMembers: z.number().int().nonnegative(),
  pendingFirstLogin: z.number().int().nonnegative(),
  inactiveUsers: z.number().int().nonnegative(),
});

export type ChurchUsersSummaryDto = z.infer<typeof ChurchUsersSummaryDtoSchema>;

export const ListChurchUsersQuerySchema = PaginationQuerySchema.extend({
  search: z.preprocess((value) => {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }, z.string().max(120, 'A busca deve ter no máximo 120 caracteres.').optional()),
  role: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    ChurchRoleSchema.optional(),
  ),
  status: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    ChurchUserAccessStatusSchema.optional(),
  ),
});

export type ListChurchUsersQuery = z.infer<typeof ListChurchUsersQuerySchema>;

export const PaginatedChurchUsersResponseSchema = createPaginatedResponseSchema(
  ChurchUserDtoSchema,
).extend({
  summary: ChurchUsersSummaryDtoSchema,
});

export type PaginatedChurchUsersResponse = z.infer<typeof PaginatedChurchUsersResponseSchema>;

export const PreRegisterChurchUserSchema = z.object({
  email: z
    .string()
    .transform(normalizeEmail)
    .pipe(z.string().email('Informe um e-mail válido.').max(255)),
  name: z
    .string()
    .trim()
    .min(2, 'O nome deve ter pelo menos 2 caracteres.')
    .max(120, 'O nome deve ter no máximo 120 caracteres.'),
  role: ChurchRoleSchema.default(ChurchRole.MEMBER),
});

export type PreRegisterChurchUserInput = z.infer<typeof PreRegisterChurchUserSchema>;

export const UpdateChurchUserRoleSchema = z.object({
  role: ChurchRoleSchema,
});

export type UpdateChurchUserRoleInput = z.infer<typeof UpdateChurchUserRoleSchema>;

export const UpdateChurchUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export type UpdateChurchUserStatusInput = z.infer<typeof UpdateChurchUserStatusSchema>;

export const ChurchAccessAuditLogDtoSchema = z.object({
  id: z.string().uuid(),
  action: ChurchAccessAuditActionSchema,
  actorUserId: z.string().uuid().nullable(),
  actorName: z.string().min(1).max(120),
  actorEmail: z.string().email(),
  targetUserId: z.string().uuid().nullable(),
  targetName: z.string().min(1).max(120),
  targetEmail: z.string().email(),
  previousRole: ChurchRoleSchema.nullable(),
  newRole: ChurchRoleSchema.nullable(),
  createdAt: z.string().datetime(),
});

export type ChurchAccessAuditLogDto = z.infer<typeof ChurchAccessAuditLogDtoSchema>;

export const ListChurchAccessAuditLogsQuerySchema = PaginationQuerySchema.extend({
  action: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    ChurchAccessAuditActionSchema.optional(),
  ),
  targetUserId: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.string().uuid('Identificador de usuário inválido.').optional(),
  ),
});

export type ListChurchAccessAuditLogsQuery = z.infer<typeof ListChurchAccessAuditLogsQuerySchema>;

export const PaginatedChurchAccessAuditLogsResponseSchema = createPaginatedResponseSchema(
  ChurchAccessAuditLogDtoSchema,
);

export type PaginatedChurchAccessAuditLogsResponse = z.infer<
  typeof PaginatedChurchAccessAuditLogsResponseSchema
>;
