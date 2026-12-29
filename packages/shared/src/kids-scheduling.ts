import { z } from 'zod';
import { KidsTeamRoleSchema } from './kids-checkin';

export const KIDS_SCHEDULING_MIN_YEAR = 2020;
export const KIDS_SCHEDULING_MAX_YEAR = 2100;

export const KidsAnnualScheduleStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
} as const;

export type KidsAnnualScheduleStatus =
  (typeof KidsAnnualScheduleStatus)[keyof typeof KidsAnnualScheduleStatus];

export const KidsAnnualScheduleStatusSchema = z.enum([
  KidsAnnualScheduleStatus.DRAFT,
  KidsAnnualScheduleStatus.PUBLISHED,
]);

export const KidsRotationOccurrenceStatus = {
  SCHEDULED: 'SCHEDULED',
  NO_KIDS: 'NO_KIDS',
} as const;

export type KidsRotationOccurrenceStatus =
  (typeof KidsRotationOccurrenceStatus)[keyof typeof KidsRotationOccurrenceStatus];

export const KidsRotationOccurrenceStatusSchema = z.enum([
  KidsRotationOccurrenceStatus.SCHEDULED,
  KidsRotationOccurrenceStatus.NO_KIDS,
]);

export const KidsLessonMaterialStatus = {
  PENDING: 'PENDING',
  DELIVERED: 'DELIVERED',
} as const;

export type KidsLessonMaterialStatus =
  (typeof KidsLessonMaterialStatus)[keyof typeof KidsLessonMaterialStatus];

export const KidsLessonMaterialStatusSchema = z.enum([
  KidsLessonMaterialStatus.PENDING,
  KidsLessonMaterialStatus.DELIVERED,
]);

export const KidsGenerateOccurrencesMode = {
  FILL_MISSING: 'FILL_MISSING',
  REPLACE_RANGE: 'REPLACE_RANGE',
} as const;

export type KidsGenerateOccurrencesMode =
  (typeof KidsGenerateOccurrencesMode)[keyof typeof KidsGenerateOccurrencesMode];

export const KidsGenerateOccurrencesModeSchema = z.enum([
  KidsGenerateOccurrencesMode.FILL_MISSING,
  KidsGenerateOccurrencesMode.REPLACE_RANGE,
]);

export const KidsAnnualScheduleTeamSetup = {
  PRESET_DEFAULT: 'PRESET_DEFAULT',
  CLONE_PREVIOUS: 'CLONE_PREVIOUS',
  EMPTY: 'EMPTY',
} as const;

export type KidsAnnualScheduleTeamSetup =
  (typeof KidsAnnualScheduleTeamSetup)[keyof typeof KidsAnnualScheduleTeamSetup];

export const KidsAnnualScheduleTeamSetupSchema = z.enum([
  KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
  KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS,
  KidsAnnualScheduleTeamSetup.EMPTY,
]);

export interface KidsRotationTeamPreset {
  name: string;
  colorHex: string;
  rotationOrder: number;
}

export const DEFAULT_KIDS_ROTATION_TEAMS: readonly KidsRotationTeamPreset[] = [
  { name: 'Equipe Azul', colorHex: '#0E86A8', rotationOrder: 0 },
  { name: 'Equipe Vermelha', colorHex: '#E11D48', rotationOrder: 1 },
  { name: 'Equipe Amarela', colorHex: '#EAB308', rotationOrder: 2 },
] as const;

export interface KidsRotationColorOption {
  hex: string;
  label: string;
}

export const KIDS_ROTATION_COLOR_PALETTE: readonly KidsRotationColorOption[] = [
  { hex: '#0E86A8', label: 'Azul' },
  { hex: '#E11D48', label: 'Vermelho' },
  { hex: '#EAB308', label: 'Amarelo' },
  { hex: '#16A34A', label: 'Verde' },
  { hex: '#7C3AED', label: 'Roxo' },
  { hex: '#EA580C', label: 'Laranja' },
  { hex: '#0F766E', label: 'Turquesa' },
  { hex: '#475569', label: 'Grafite' },
] as const;

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const START_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function emptyToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export const KidsScheduleDateSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, 'Data inválida. Use o formato AAAA-MM-DD.');

export const KidsScheduleStartTimeSchema = z
  .string()
  .trim()
  .regex(START_TIME_REGEX, 'Horário inválido. Use o formato HH:MM.');

export const KidsRotationColorHexSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR_REGEX, 'Cor inválida. Use formato hexadecimal #RRGGBB.')
  .transform((value) => value.toUpperCase());

export const KidsMaterialUrlSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .max(500, 'O link do material deve ter no máximo 500 caracteres.')
    .refine(isValidHttpUrl, 'O link do material deve começar com http:// ou https://.')
    .nullable()
    .optional(),
);

// --- Query schemas ---

export const ListKidsAnnualSchedulesQuerySchema = z.object({
  includeLatestDetail: z
    .preprocess((val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return undefined;
    }, z.boolean().optional())
    .default(false),
});

export type ListKidsAnnualSchedulesQuery = z.infer<typeof ListKidsAnnualSchedulesQuerySchema>;

export const KidsScheduleByDateQuerySchema = z.object({
  date: KidsScheduleDateSchema,
  includeDraft: z
    .preprocess((val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return undefined;
    }, z.boolean().optional())
    .default(false),
});

export type KidsScheduleByDateQuery = z.infer<typeof KidsScheduleByDateQuerySchema>;

// --- Input schemas ---

export const CreateKidsAnnualScheduleSchema = z
  .object({
    year: z
      .number()
      .int('Informe um ano válido.')
      .min(KIDS_SCHEDULING_MIN_YEAR, `O ano deve ser >= ${KIDS_SCHEDULING_MIN_YEAR}.`)
      .max(KIDS_SCHEDULING_MAX_YEAR, `O ano deve ser <= ${KIDS_SCHEDULING_MAX_YEAR}.`),
    title: z
      .string()
      .trim()
      .min(2, 'O título deve ter pelo menos 2 caracteres.')
      .max(120, 'O título deve ter no máximo 120 caracteres.')
      .optional(),
    notes: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(1000, 'As observações devem ter no máximo 1000 caracteres.')
        .nullable()
        .optional(),
    ),
    teamSetup: KidsAnnualScheduleTeamSetupSchema.default(
      KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
    ),
    cloneFromYearId: z.string().uuid('ID do ano de origem inválido.').nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.teamSetup === KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS && !data.cloneFromYearId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cloneFromYearId'],
        message: 'Selecione o ano de origem para clonar as equipes.',
      });
    }
  });

export type CreateKidsAnnualScheduleInput = z.infer<typeof CreateKidsAnnualScheduleSchema>;

export const UpdateKidsAnnualScheduleSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O título deve ter pelo menos 2 caracteres.')
      .max(120, 'O título deve ter no máximo 120 caracteres.')
      .optional(),
    notes: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(1000, 'As observações devem ter no máximo 1000 caracteres.')
        .nullable()
        .optional(),
    ),
  })
  .refine((data) => data.title !== undefined || data.notes !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateKidsAnnualScheduleInput = z.infer<typeof UpdateKidsAnnualScheduleSchema>;

export const CreateKidsRotationTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome da equipe deve ter pelo menos 2 caracteres.')
    .max(60, 'O nome da equipe deve ter no máximo 60 caracteres.'),
  colorHex: KidsRotationColorHexSchema,
  rotationOrder: z.number().int().min(0).max(99).optional(),
  isActive: z.boolean().optional(),
});

export type CreateKidsRotationTeamInput = z.infer<typeof CreateKidsRotationTeamSchema>;

export const UpdateKidsRotationTeamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome da equipe deve ter pelo menos 2 caracteres.')
      .max(60, 'O nome da equipe deve ter no máximo 60 caracteres.')
      .optional(),
    colorHex: KidsRotationColorHexSchema.optional(),
    rotationOrder: z.number().int().min(0).max(99).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.colorHex !== undefined ||
      data.rotationOrder !== undefined ||
      data.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar a equipe.' },
  );

export type UpdateKidsRotationTeamInput = z.infer<typeof UpdateKidsRotationTeamSchema>;

export const ReplaceKidsRotationTeamMemberItemSchema = z.object({
  roomId: z.string().uuid('Sala inválida.'),
  kidsTeamMemberId: z.string().uuid('Voluntário inválido.'),
  displayOrder: z.number().int().min(0).max(999).default(0),
  notes: z.preprocess(
    emptyToNull,
    z.string().max(200, 'A observação deve ter no máximo 200 caracteres.').nullable().optional(),
  ),
});

export type ReplaceKidsRotationTeamMemberItemInput = z.infer<
  typeof ReplaceKidsRotationTeamMemberItemSchema
>;

export const ReplaceKidsRotationTeamMembersSchema = z.object({
  members: z.array(ReplaceKidsRotationTeamMemberItemSchema).max(200),
});

export type ReplaceKidsRotationTeamMembersInput = z.infer<
  typeof ReplaceKidsRotationTeamMembersSchema
>;

export const KidsGenerationSlotSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  title: z
    .string()
    .trim()
    .min(2, 'O título deve ter pelo menos 2 caracteres.')
    .max(100, 'O título deve ter no máximo 100 caracteres.'),
  startTime: z.preprocess(emptyToNull, KidsScheduleStartTimeSchema.nullable().optional()),
});

export type KidsGenerationSlotInput = z.infer<typeof KidsGenerationSlotSchema>;

export const GenerateKidsOccurrencesSchema = z
  .object({
    startDate: KidsScheduleDateSchema,
    endDate: KidsScheduleDateSchema,
    slots: z.array(KidsGenerationSlotSchema).min(1, 'Informe pelo menos um dia/culto.').max(14),
    startingTeamId: z.string().uuid('Selecione a equipe inicial.'),
    mode: KidsGenerateOccurrencesModeSchema.default(KidsGenerateOccurrencesMode.FILL_MISSING),
  })
  .superRefine((data, ctx) => {
    if (data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'A data final deve ser igual ou posterior à data inicial.',
      });
    }
  });

export type GenerateKidsOccurrencesInput = z.infer<typeof GenerateKidsOccurrencesSchema>;

export const CreateKidsScheduleOccurrenceSchema = z
  .object({
    serviceDate: KidsScheduleDateSchema,
    startTime: z.preprocess(emptyToNull, KidsScheduleStartTimeSchema.nullable().optional()),
    title: z
      .string()
      .trim()
      .min(2, 'O título deve ter pelo menos 2 caracteres.')
      .max(100, 'O título deve ter no máximo 100 caracteres.'),
    status: KidsRotationOccurrenceStatusSchema.default(KidsRotationOccurrenceStatus.SCHEDULED),
    teamId: z.string().uuid('Equipe inválida.').nullable().optional(),
    isExtraService: z.boolean().default(true),
    notes: z.preprocess(
      emptyToNull,
      z.string().max(300, 'A observação deve ter no máximo 300 caracteres.').nullable().optional(),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.status === KidsRotationOccurrenceStatus.SCHEDULED && !data.teamId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['teamId'],
        message: 'Selecione a equipe responsável por esta data.',
      });
    }
    if (data.status === KidsRotationOccurrenceStatus.NO_KIDS && data.teamId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['teamId'],
        message: 'Datas marcadas como "Sem infantil" não devem ter equipe vinculada.',
      });
    }
  });

export type CreateKidsScheduleOccurrenceInput = z.infer<typeof CreateKidsScheduleOccurrenceSchema>;

export const UpdateKidsScheduleOccurrenceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'O título deve ter pelo menos 2 caracteres.')
    .max(100, 'O título deve ter no máximo 100 caracteres.')
    .optional(),
  startTime: z.preprocess(emptyToNull, KidsScheduleStartTimeSchema.nullable().optional()),
  status: KidsRotationOccurrenceStatusSchema.optional(),
  teamId: z.string().uuid('Equipe inválida.').nullable().optional(),
  isTeamOverride: z.boolean().optional(),
  notes: z.preprocess(
    emptyToNull,
    z.string().max(300, 'A observação deve ter no máximo 300 caracteres.').nullable().optional(),
  ),
  shiftSubsequentTeams: z.boolean().optional(),
});

export type UpdateKidsScheduleOccurrenceInput = z.infer<typeof UpdateKidsScheduleOccurrenceSchema>;

export const UpsertKidsRoomLessonSchema = z.object({
  lessonTitle: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(160, 'O título da lição deve ter no máximo 160 caracteres.')
      .nullable()
      .optional(),
  ),
  materialStatus: KidsLessonMaterialStatusSchema.default(KidsLessonMaterialStatus.PENDING),
  materialNotes: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(400, 'As observações do material devem ter no máximo 400 caracteres.')
      .nullable()
      .optional(),
  ),
  materialUrl: KidsMaterialUrlSchema,
});

export type UpsertKidsRoomLessonInput = z.infer<typeof UpsertKidsRoomLessonSchema>;

export const BatchUpsertKidsRoomLessonsSchema = z.object({
  items: z
    .array(
      UpsertKidsRoomLessonSchema.extend({
        occurrenceId: z.string().uuid('Ocorrência inválida.'),
        roomId: z.string().uuid('Sala inválida.'),
      }),
    )
    .min(1, 'Informe pelo menos uma lição para salvar.')
    .max(120),
});

export type BatchUpsertKidsRoomLessonsInput = z.infer<typeof BatchUpsertKidsRoomLessonsSchema>;

// --- DTO schemas ---

export const KidsAnnualScheduleSummarySchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  year: z.number().int(),
  title: z.string(),
  status: KidsAnnualScheduleStatusSchema,
  notes: z.string().nullable(),
  publishedAt: z.string().nullable(),
  teamsCount: z.number().int().min(0),
  occurrencesCount: z.number().int().min(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type KidsAnnualScheduleSummaryDto = z.infer<typeof KidsAnnualScheduleSummarySchema>;

export const KidsRotationTeamMemberSchema = z.object({
  id: z.string().uuid(),
  teamId: z.string().uuid(),
  roomId: z.string().uuid(),
  roomName: z.string(),
  kidsTeamMemberId: z.string().uuid(),
  personId: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  role: KidsTeamRoleSchema,
  isTeamMemberActive: z.boolean(),
  displayOrder: z.number().int(),
  notes: z.string().nullable(),
});

export type KidsRotationTeamMemberDto = z.infer<typeof KidsRotationTeamMemberSchema>;

export const KidsRotationTeamSchema = z.object({
  id: z.string().uuid(),
  annualScheduleId: z.string().uuid(),
  name: z.string(),
  colorHex: z.string(),
  rotationOrder: z.number().int(),
  isActive: z.boolean(),
  members: z.array(KidsRotationTeamMemberSchema),
});

export type KidsRotationTeamDto = z.infer<typeof KidsRotationTeamSchema>;

export const KidsScheduleRoomLessonSchema = z.object({
  id: z.string().uuid(),
  occurrenceId: z.string().uuid(),
  roomId: z.string().uuid(),
  roomName: z.string(),
  lessonTitle: z.string().nullable(),
  materialStatus: KidsLessonMaterialStatusSchema,
  materialDeliveredAt: z.string().nullable(),
  materialNotes: z.string().nullable(),
  materialUrl: z.string().nullable(),
  updatedAt: z.string(),
});

export type KidsScheduleRoomLessonDto = z.infer<typeof KidsScheduleRoomLessonSchema>;

export const KidsScheduleOccurrenceSchema = z.object({
  id: z.string().uuid(),
  annualScheduleId: z.string().uuid(),
  serviceDate: z.string(),
  startTime: z.string().nullable(),
  title: z.string(),
  teamId: z.string().uuid().nullable(),
  teamName: z.string().nullable(),
  teamColorHex: z.string().nullable(),
  status: KidsRotationOccurrenceStatusSchema,
  isExtraService: z.boolean(),
  isTeamOverride: z.boolean(),
  notes: z.string().nullable(),
  lessons: z.array(KidsScheduleRoomLessonSchema),
});

export type KidsScheduleOccurrenceDto = z.infer<typeof KidsScheduleOccurrenceSchema>;

export const KidsSchedulingEligibleRoomSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  minAgeYears: z.number().int(),
  maxAgeYears: z.number().int(),
  displayOrder: z.number().int(),
  isActive: z.boolean(),
});

export type KidsSchedulingEligibleRoomDto = z.infer<typeof KidsSchedulingEligibleRoomSchema>;

export const KidsSchedulingEligibleMemberSchema = z.object({
  kidsTeamMemberId: z.string().uuid(),
  personId: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  role: KidsTeamRoleSchema,
  isActive: z.boolean(),
});

export type KidsSchedulingEligibleMemberDto = z.infer<typeof KidsSchedulingEligibleMemberSchema>;

export const KidsAnnualScheduleDetailSchema = KidsAnnualScheduleSummarySchema.extend({
  canManage: z.boolean(),
  teams: z.array(KidsRotationTeamSchema),
  occurrences: z.array(KidsScheduleOccurrenceSchema),
  eligibleRooms: z.array(KidsSchedulingEligibleRoomSchema),
  eligibleMembers: z.array(KidsSchedulingEligibleMemberSchema),
});

export type KidsAnnualScheduleDetailDto = z.infer<typeof KidsAnnualScheduleDetailSchema>;

export const KidsAnnualSchedulesListResponseSchema = z.object({
  canManage: z.boolean(),
  data: z.array(KidsAnnualScheduleSummarySchema),
  initialDetail: KidsAnnualScheduleDetailSchema.nullable(),
});

export type KidsAnnualSchedulesListResponseDto = z.infer<
  typeof KidsAnnualSchedulesListResponseSchema
>;

export const KidsUpcomingPeerSchema = z.object({
  kidsTeamMemberId: z.string().uuid(),
  personId: z.string().uuid(),
  name: z.string(),
  teamName: z.string(),
  teamColorHex: z.string(),
});

export type KidsUpcomingPeerDto = z.infer<typeof KidsUpcomingPeerSchema>;

export const KidsUpcomingRoomSummarySchema = z.object({
  roomId: z.string().uuid(),
  roomName: z.string(),
  lessonTitle: z.string().nullable(),
  materialStatus: KidsLessonMaterialStatusSchema,
  materialNotes: z.string().nullable(),
  materialUrl: z.string().nullable(),
  sameTeamMembers: z.array(z.string()),
  otherTeamsPeers: z.array(KidsUpcomingPeerSchema),
});

export type KidsUpcomingRoomSummaryDto = z.infer<typeof KidsUpcomingRoomSummarySchema>;

export const KidsUpcomingAssignmentSchema = z.object({
  annualScheduleId: z.string().uuid(),
  year: z.number().int(),
  occurrenceId: z.string().uuid(),
  serviceDate: z.string(),
  startTime: z.string().nullable(),
  title: z.string(),
  teamId: z.string().uuid(),
  teamName: z.string(),
  teamColorHex: z.string(),
  rooms: z.array(KidsUpcomingRoomSummarySchema),
});

export type KidsUpcomingAssignmentDto = z.infer<typeof KidsUpcomingAssignmentSchema>;

export const KidsUpcomingResponseSchema = z.object({
  todayIso: z.string(),
  assignments: z.array(KidsUpcomingAssignmentSchema),
});

export type KidsUpcomingResponseDto = z.infer<typeof KidsUpcomingResponseSchema>;

export const KidsScheduleByDateRoomSchema = z.object({
  roomId: z.string().uuid(),
  roomName: z.string(),
  volunteers: z.array(z.string()),
  lessonTitle: z.string().nullable(),
  materialStatus: KidsLessonMaterialStatusSchema,
  materialNotes: z.string().nullable(),
  materialUrl: z.string().nullable(),
});

export type KidsScheduleByDateRoomDto = z.infer<typeof KidsScheduleByDateRoomSchema>;

export const KidsScheduleByDateOccurrenceSchema = z.object({
  occurrenceId: z.string().uuid(),
  annualScheduleId: z.string().uuid(),
  year: z.number().int(),
  scheduleStatus: KidsAnnualScheduleStatusSchema,
  serviceDate: z.string(),
  startTime: z.string().nullable(),
  title: z.string(),
  status: KidsRotationOccurrenceStatusSchema,
  teamId: z.string().uuid().nullable(),
  teamName: z.string().nullable(),
  teamColorHex: z.string().nullable(),
  rooms: z.array(KidsScheduleByDateRoomSchema),
});

export type KidsScheduleByDateOccurrenceDto = z.infer<typeof KidsScheduleByDateOccurrenceSchema>;

export const KidsScheduleByDateResponseSchema = z.object({
  date: z.string(),
  occurrences: z.array(KidsScheduleByDateOccurrenceSchema),
});

export type KidsScheduleByDateResponseDto = z.infer<typeof KidsScheduleByDateResponseSchema>;

// --- Pure rotation engine & helpers ---

export interface KidsRotationPlanSlot {
  dayOfWeek: number;
  title: string;
  startTime?: string | null;
}

export interface KidsRotationPlanTeam {
  id: string;
  rotationOrder: number;
  name: string;
  isActive: boolean;
}

export interface PlannedKidsOccurrence {
  serviceDate: string;
  startTime: string | null;
  title: string;
  teamId: string;
}

export function compareKidsOccurrenceKeys(
  a: { serviceDate: string; startTime: string | null },
  b: { serviceDate: string; startTime: string | null },
): number {
  if (a.serviceDate !== b.serviceDate) {
    return a.serviceDate.localeCompare(b.serviceDate);
  }
  const timeA = a.startTime ?? '00:00';
  const timeB = b.startTime ?? '00:00';
  return timeA.localeCompare(timeB);
}

export function makeKidsOccurrenceKey(serviceDate: string, startTime: string | null): string {
  return `${serviceDate}|${startTime ?? ''}`;
}

function formatUtcIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDateToUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function sortActiveRotationTeams<T extends KidsRotationPlanTeam>(teams: T[]): T[] {
  return [...teams]
    .filter((team) => team.isActive)
    .sort((a, b) => {
      if (a.rotationOrder !== b.rotationOrder) {
        return a.rotationOrder - b.rotationOrder;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

export function generateKidsRotationPlan(input: {
  startDate: string;
  endDate: string;
  slots: KidsRotationPlanSlot[];
  teams: KidsRotationPlanTeam[];
  startingTeamId: string;
  existingKeys?: Set<string>;
}): PlannedKidsOccurrence[] {
  const activeTeams = sortActiveRotationTeams(input.teams);
  if (activeTeams.length === 0 || input.slots.length === 0) {
    return [];
  }

  const startIndex = activeTeams.findIndex((team) => team.id === input.startingTeamId);
  if (startIndex < 0) {
    return [];
  }

  const rawDates: Array<{ serviceDate: string; startTime: string | null; title: string }> = [];
  const seenKeys = new Set<string>();
  const startUtc = parseIsoDateToUtc(input.startDate);
  const endUtc = parseIsoDateToUtc(input.endDate);

  for (
    let cursor = new Date(startUtc.getTime());
    cursor.getTime() <= endUtc.getTime();
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const dayOfWeek = cursor.getUTCDay();
    const serviceDate = formatUtcIsoDate(cursor);
    for (const slot of input.slots) {
      if (slot.dayOfWeek !== dayOfWeek) {
        continue;
      }
      const startTime = slot.startTime ? slot.startTime.trim() : null;
      const key = makeKidsOccurrenceKey(serviceDate, startTime);
      if (seenKeys.has(key) || input.existingKeys?.has(key)) {
        continue;
      }
      seenKeys.add(key);
      rawDates.push({
        serviceDate,
        startTime,
        title: slot.title.trim(),
      });
    }
  }

  rawDates.sort(compareKidsOccurrenceKeys);

  return rawDates.map((item, idx) => ({
    serviceDate: item.serviceDate,
    startTime: item.startTime,
    title: item.title,
    teamId: activeTeams[(startIndex + idx) % activeTeams.length]!.id,
  }));
}

export interface ShiftableKidsOccurrence {
  id: string;
  serviceDate: string;
  startTime: string | null;
  status: KidsRotationOccurrenceStatus;
  teamId: string | null;
  isExtraService: boolean;
  isTeamOverride: boolean;
}

export function computeShiftedKidsOccurrenceTeams(input: {
  occurrences: ShiftableKidsOccurrence[];
  pivotOccurrenceId: string;
  teams: KidsRotationPlanTeam[];
}): Array<{ occurrenceId: string; teamId: string }> {
  const activeTeams = sortActiveRotationTeams(input.teams);
  if (activeTeams.length === 0) {
    return [];
  }

  const ordered = [...input.occurrences].sort(compareKidsOccurrenceKeys);
  const pivotIndex = ordered.findIndex((occ) => occ.id === input.pivotOccurrenceId);
  if (pivotIndex < 0) {
    return [];
  }

  const teamIndexById = new Map(activeTeams.map((team, idx) => [team.id, idx]));
  const updates: Array<{ occurrenceId: string; teamId: string }> = [];

  for (let i = pivotIndex + 1; i < ordered.length; i += 1) {
    const occ = ordered[i]!;
    if (
      occ.status !== KidsRotationOccurrenceStatus.SCHEDULED ||
      occ.isExtraService ||
      occ.isTeamOverride ||
      !occ.teamId
    ) {
      continue;
    }
    const currentIdx = teamIndexById.get(occ.teamId);
    if (currentIdx === undefined) {
      continue;
    }
    const nextTeam = activeTeams[(currentIdx + 1) % activeTeams.length]!;
    if (nextTeam.id !== occ.teamId) {
      updates.push({ occurrenceId: occ.id, teamId: nextTeam.id });
    }
  }

  return updates;
}

// --- Pure WhatsApp text formatters ---

function formatDateBrShort(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

export function formatKidsNextServiceWhatsApp(input: {
  churchName?: string;
  occurrence: {
    serviceDate: string;
    startTime: string | null;
    title: string;
    status: KidsRotationOccurrenceStatus;
    teamName: string | null;
  };
  rooms: Array<{
    roomName: string;
    volunteers: string[];
    lessonTitle: string | null;
    materialStatus: KidsLessonMaterialStatus;
  }>;
}): string {
  const lines: string[] = [];
  const headerPrefix = input.churchName ? `${input.churchName} · ` : '';
  const timeSuffix = input.occurrence.startTime ? ` às ${input.occurrence.startTime}` : '';
  lines.push(
    `*${headerPrefix}Escala Infantil — ${formatDateBrShort(input.occurrence.serviceDate)}${timeSuffix}*`,
  );
  lines.push(input.occurrence.title);

  if (input.occurrence.status === KidsRotationOccurrenceStatus.NO_KIDS) {
    lines.push('Sem Ministério Infantil nesta data.');
    return lines.join('\n');
  }

  if (input.occurrence.teamName) {
    lines.push(`Equipe: *${input.occurrence.teamName}*`);
  }

  if (input.rooms.length > 0) {
    lines.push('');
    for (const room of input.rooms) {
      const volunteersText = room.volunteers.length > 0 ? room.volunteers.join(', ') : 'A definir';
      lines.push(`• *${room.roomName}:* ${volunteersText}`);
      if (room.lessonTitle) {
        const statusLabel =
          room.materialStatus === KidsLessonMaterialStatus.DELIVERED
            ? 'material entregue'
            : 'material pendente';
        lines.push(`  Lição: ${room.lessonTitle} (${statusLabel})`);
      }
    }
  }

  return lines.join('\n');
}

export function formatKidsMonthWhatsApp(input: {
  churchName?: string;
  year: number;
  monthLabel: string;
  occurrences: Array<{
    serviceDate: string;
    startTime: string | null;
    title: string;
    status: KidsRotationOccurrenceStatus;
    teamName: string | null;
  }>;
}): string {
  const lines: string[] = [];
  const headerPrefix = input.churchName ? `${input.churchName} · ` : '';
  lines.push(`*${headerPrefix}Escala Infantil — ${input.monthLabel} de ${input.year}*`);
  lines.push('');

  for (const occ of input.occurrences) {
    const dateLabel = formatDateBrShort(occ.serviceDate);
    const timeSuffix = occ.startTime ? ` ${occ.startTime}` : '';
    if (occ.status === KidsRotationOccurrenceStatus.NO_KIDS) {
      lines.push(`• ${dateLabel}${timeSuffix} — Sem infantil (${occ.title})`);
    } else {
      lines.push(`• ${dateLabel}${timeSuffix} — *${occ.teamName ?? 'A definir'}* (${occ.title})`);
    }
  }

  return lines.join('\n');
}

export function formatKidsRoomLessonsWhatsApp(input: {
  churchName?: string;
  roomName: string;
  periodLabel: string;
  items: Array<{
    serviceDate: string;
    teamName: string | null;
    status: KidsRotationOccurrenceStatus;
    lessonTitle: string | null;
    materialStatus: KidsLessonMaterialStatus;
  }>;
}): string {
  const lines: string[] = [];
  const headerPrefix = input.churchName ? `${input.churchName} · ` : '';
  lines.push(`*${headerPrefix}Programação ${input.roomName} (${input.periodLabel})*`);
  lines.push('');

  for (const item of input.items) {
    const dateLabel = formatDateBrShort(item.serviceDate);
    if (item.status === KidsRotationOccurrenceStatus.NO_KIDS) {
      lines.push(`• ${dateLabel} — Sem infantil`);
      continue;
    }
    const lessonText = item.lessonTitle ?? 'Lição a definir';
    const statusText =
      item.materialStatus === KidsLessonMaterialStatus.DELIVERED ? 'Entregue' : 'Pendente';
    lines.push(`• ${dateLabel} (${item.teamName ?? 'Equipe'}) — ${lessonText} [${statusText}]`);
  }

  return lines.join('\n');
}
