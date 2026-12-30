import { z } from 'zod';
import { PaginationQuerySchema, createPaginatedResponseSchema } from './pagination';

export const ChurchRole = {
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
} as const;

export type ChurchRole = (typeof ChurchRole)[keyof typeof ChurchRole];

export const ChurchRoleSchema = z.enum([ChurchRole.ADMIN, ChurchRole.MEMBER]);

export const MinistryCode = {
  WORSHIP: 'WORSHIP',
  KIDS: 'KIDS',
} as const;

export type MinistryCode = (typeof MinistryCode)[keyof typeof MinistryCode];

export const MinistryCodeSchema = z.enum([MinistryCode.WORSHIP, MinistryCode.KIDS]);

export const MINISTRY_CODE_LABELS: Record<MinistryCode, string> = {
  [MinistryCode.WORSHIP]: 'Louvor',
  [MinistryCode.KIDS]: 'Infantil',
};

export const WorshipMinistryRoleSchema = z.enum(['LEADER', 'MINISTER', 'MEMBER']);
export type WorshipMinistryRole = z.infer<typeof WorshipMinistryRoleSchema>;

export const KidsMinistryRoleSchema = z.enum(['LEADER', 'VOLUNTEER', 'MEDIA']);
export type KidsMinistryRole = z.infer<typeof KidsMinistryRoleSchema>;

export const AuthSessionWorshipAccessSchema = z.object({
  canView: z.boolean(),
  canManage: z.boolean(),
  role: WorshipMinistryRoleSchema.nullable(),
});
export type AuthSessionWorshipAccessDto = z.infer<typeof AuthSessionWorshipAccessSchema>;

export const AuthSessionKidsAccessSchema = z.object({
  canManage: z.boolean(),
  canOperate: z.boolean(),
  canViewAlerts: z.boolean(),
  canEditAlertSettings: z.boolean(),
  hasKidsDependents: z.boolean(),
  role: KidsMinistryRoleSchema.nullable(),
});
export type AuthSessionKidsAccessDto = z.infer<typeof AuthSessionKidsAccessSchema>;

export const AuthSessionAccessSchema = z.object({
  canManagePeople: z.boolean(),
  canManageUsers: z.boolean(),
  worship: AuthSessionWorshipAccessSchema,
  kids: AuthSessionKidsAccessSchema,
});
export type AuthSessionAccessDto = z.infer<typeof AuthSessionAccessSchema>;

export const UserMinistrySummarySchema = z.object({
  ministry: MinistryCodeSchema,
  role: z.string().min(1).max(32),
});
export type UserMinistrySummaryDto = z.infer<typeof UserMinistrySummarySchema>;

export const UserMinistryFilter = {
  WORSHIP: 'WORSHIP',
  KIDS: 'KIDS',
  MINISTRY_LEADER: 'MINISTRY_LEADER',
  ANY: 'ANY',
  NONE: 'NONE',
} as const;

export type UserMinistryFilter = (typeof UserMinistryFilter)[keyof typeof UserMinistryFilter];

export const UserMinistryFilterSchema = z.enum([
  UserMinistryFilter.WORSHIP,
  UserMinistryFilter.KIDS,
  UserMinistryFilter.MINISTRY_LEADER,
  UserMinistryFilter.ANY,
  UserMinistryFilter.NONE,
]);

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
  MINISTRY_ASSIGNED: 'MINISTRY_ASSIGNED',
  MINISTRY_ROLE_CHANGED: 'MINISTRY_ROLE_CHANGED',
  MINISTRY_REMOVED: 'MINISTRY_REMOVED',
  PERSON_MERGED: 'PERSON_MERGED',
} as const;

export type ChurchAccessAuditAction =
  (typeof ChurchAccessAuditAction)[keyof typeof ChurchAccessAuditAction];

export const ChurchAccessAuditActionSchema = z.enum([
  ChurchAccessAuditAction.PRE_REGISTERED,
  ChurchAccessAuditAction.ROLE_CHANGED,
  ChurchAccessAuditAction.DEACTIVATED,
  ChurchAccessAuditAction.REACTIVATED,
  ChurchAccessAuditAction.PRE_REGISTRATION_CANCELLED,
  ChurchAccessAuditAction.MINISTRY_ASSIGNED,
  ChurchAccessAuditAction.MINISTRY_ROLE_CHANGED,
  ChurchAccessAuditAction.MINISTRY_REMOVED,
  ChurchAccessAuditAction.PERSON_MERGED,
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
  access: AuthSessionAccessSchema,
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
  personId: z.string().uuid().nullable().default(null),
  ministries: z.array(UserMinistrySummarySchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ChurchUserDto = z.infer<typeof ChurchUserDtoSchema>;

export const ChurchUsersSummaryDtoSchema = z.object({
  totalUsers: z.number().int().nonnegative(),
  activeAdmins: z.number().int().nonnegative(),
  ministryLeaders: z.number().int().nonnegative(),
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
  ministry: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    UserMinistryFilterSchema.optional(),
  ),
});

export type ListChurchUsersQuery = z.infer<typeof ListChurchUsersQuerySchema>;

export const PaginatedChurchUsersResponseSchema = createPaginatedResponseSchema(
  ChurchUserDtoSchema,
).extend({
  summary: ChurchUsersSummaryDtoSchema,
});

export type PaginatedChurchUsersResponse = z.infer<typeof PaginatedChurchUsersResponseSchema>;

export const UpdateMinistriesAssignmentSchema = z
  .object({
    worshipRole: WorshipMinistryRoleSchema.nullable().optional(),
    kidsRole: KidsMinistryRoleSchema.nullable().optional(),
  })
  .refine((data) => data.worshipRole !== undefined || data.kidsRole !== undefined, {
    message: 'Informe ao menos um ministério para atualizar.',
  });

export type UpdateMinistriesAssignmentInput = z.infer<typeof UpdateMinistriesAssignmentSchema>;

export const PreRegisterMinistriesInputSchema = z.object({
  worshipRole: WorshipMinistryRoleSchema.nullable().optional(),
  kidsRole: KidsMinistryRoleSchema.nullable().optional(),
});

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
  ministries: PreRegisterMinistriesInputSchema.optional(),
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
  targetPersonId: z.string().uuid().nullable().default(null),
  targetName: z.string().min(1).max(120),
  targetEmail: z.string().email().nullable(),
  previousRole: ChurchRoleSchema.nullable(),
  newRole: ChurchRoleSchema.nullable(),
  ministry: MinistryCodeSchema.nullable().default(null),
  previousMinistryRole: z.string().max(32).nullable().default(null),
  newMinistryRole: z.string().max(32).nullable().default(null),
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
