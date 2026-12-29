import { z } from 'zod';
import { PersonGenderSchema } from './people';
import { WorshipFunctionCategorySchema } from './worship-team';

export const WorshipScheduleStatus = {
  COLLECTING: 'COLLECTING',
  PUBLISHED: 'PUBLISHED',
} as const;

export type WorshipScheduleStatus =
  (typeof WorshipScheduleStatus)[keyof typeof WorshipScheduleStatus];

export const WorshipScheduleStatusSchema = z.enum([
  WorshipScheduleStatus.COLLECTING,
  WorshipScheduleStatus.PUBLISHED,
]);

export const WorshipSlotGender = {
  ANY: 'ANY',
  MALE: 'MALE',
  FEMALE: 'FEMALE',
} as const;

export type WorshipSlotGender = (typeof WorshipSlotGender)[keyof typeof WorshipSlotGender];

export const WorshipSlotGenderSchema = z.enum([
  WorshipSlotGender.ANY,
  WorshipSlotGender.MALE,
  WorshipSlotGender.FEMALE,
]);

export const WorshipConstraintType = {
  UNAVAILABLE_SERVICE: 'UNAVAILABLE_SERVICE',
  MAX_SERVICES_PER_MONTH: 'MAX_SERVICES_PER_MONTH',
  PAIR_WITH_MEMBER: 'PAIR_WITH_MEMBER',
} as const;

export type WorshipConstraintType =
  (typeof WorshipConstraintType)[keyof typeof WorshipConstraintType];

export const WorshipConstraintTypeSchema = z.enum([
  WorshipConstraintType.UNAVAILABLE_SERVICE,
  WorshipConstraintType.MAX_SERVICES_PER_MONTH,
  WorshipConstraintType.PAIR_WITH_MEMBER,
]);

export const WorshipConstraintSeverity = {
  HARD: 'HARD',
  SOFT: 'SOFT',
} as const;

export type WorshipConstraintSeverity =
  (typeof WorshipConstraintSeverity)[keyof typeof WorshipConstraintSeverity];

export const WorshipConstraintSeveritySchema = z.enum([
  WorshipConstraintSeverity.HARD,
  WorshipConstraintSeverity.SOFT,
]);

export const WorshipPairMode = {
  SYMMETRIC: 'SYMMETRIC',
  DEPENDENCY: 'DEPENDENCY',
} as const;

export type WorshipPairMode = (typeof WorshipPairMode)[keyof typeof WorshipPairMode];

export const WorshipPairModeSchema = z.enum([
  WorshipPairMode.SYMMETRIC,
  WorshipPairMode.DEPENDENCY,
]);

export const ScheduleSlotSource = {
  DEFAULT: 'DEFAULT',
  PREVIOUS_SCHEDULE: 'PREVIOUS_SCHEDULE',
  NONE: 'NONE',
} as const;

export type ScheduleSlotSource = (typeof ScheduleSlotSource)[keyof typeof ScheduleSlotSource];

export const ScheduleSlotSourceSchema = z.enum([
  ScheduleSlotSource.DEFAULT,
  ScheduleSlotSource.PREVIOUS_SCHEDULE,
  ScheduleSlotSource.NONE,
]);

export const SolverOptionKey = {
  A: 'A',
  B: 'B',
  C: 'C',
} as const;

export type SolverOptionKey = (typeof SolverOptionKey)[keyof typeof SolverOptionKey];

export const SolverOptionKeySchema = z.enum([
  SolverOptionKey.A,
  SolverOptionKey.B,
  SolverOptionKey.C,
]);

function emptyToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function optionalQueryBoolean() {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') {
        return true;
      }
      if (normalized === 'false') {
        return false;
      }
    }
    return value;
  }, z.boolean().optional());
}

function optionalNullableTrimmedString(max: number, maxMessage: string) {
  return z.preprocess(emptyToNull, z.string().max(max, maxMessage).nullable().optional());
}

function optionalNullableDatetime() {
  return z.preprocess(
    emptyToNull,
    z
      .string()
      .datetime({ offset: true, message: 'Informe uma data/hora válida no formato ISO.' })
      .nullable()
      .optional(),
  );
}

export function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day
  );
}

export const ServiceDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'A data do culto deve estar no formato AAAA-MM-DD.')
  .refine(isValidCalendarDate, 'A data informada não existe no calendário.');

export const StartTimeSchema = z
  .string()
  .trim()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'O horário do culto deve estar no formato HH:mm.');

export const ScheduleYearSchema = z
  .number()
  .int('O ano deve ser inteiro.')
  .min(2020, 'O ano mínimo permitido é 2020.')
  .max(2100, 'O ano máximo permitido é 2100.');

export const ScheduleMonthSchema = z
  .number()
  .int('O mês deve ser inteiro.')
  .min(1, 'O mês deve ser entre 1 e 12.')
  .max(12, 'O mês deve ser entre 1 e 12.');

export const WorshipSlotInputSchema = z.object({
  functionId: z.string().uuid('Identificador de função inválido.'),
  vocalGender: WorshipSlotGenderSchema.default(WorshipSlotGender.ANY),
  requiredCount: z
    .number()
    .int('A quantidade de vagas deve ser um número inteiro.')
    .min(0, 'A quantidade mínima de vagas é 0.')
    .max(20, 'A quantidade máxima de vagas por função é 20.'),
});

export type WorshipSlotInput = z.infer<typeof WorshipSlotInputSchema>;

function validateUniqueSlots(
  slots: WorshipSlotInput[],
  ctx: z.RefinementCtx,
  fieldPath: (string | number)[],
): void {
  const seen = new Set<string>();
  slots.forEach((slot, index) => {
    const key = `${slot.functionId}:${slot.vocalGender}`;
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [...fieldPath, index, 'vocalGender'],
        message: 'Não repita a mesma função e gênero vocal na configuração de vagas.',
      });
    }
    seen.add(key);
  });
}

export const ReplaceDefaultSlotsSchema = z
  .object({
    slots: z.array(WorshipSlotInputSchema).max(60, 'Limite máximo de 60 configurações de vaga.'),
  })
  .superRefine((data, ctx) => {
    validateUniqueSlots(data.slots, ctx, ['slots']);
  });

export type ReplaceDefaultSlotsInput = z.infer<typeof ReplaceDefaultSlotsSchema>;

const serviceSlotsArraySchema = z
  .array(WorshipSlotInputSchema)
  .max(60, 'Limite máximo de 60 configurações de vaga por culto.')
  .superRefine((slots, ctx) => {
    validateUniqueSlots(slots, ctx, []);
  });

export const RecurrenceRuleInputSchema = z.object({
  weekday: z
    .number()
    .int('O dia da semana deve ser inteiro (0 = Domingo a 6 = Sábado).')
    .min(0, 'Dia da semana inválido.')
    .max(6, 'Dia da semana inválido.'),
  startTime: StartTimeSchema,
  title: z
    .string()
    .trim()
    .min(2, 'O título do culto deve ter pelo menos 2 caracteres.')
    .max(100, 'O título do culto deve ter no máximo 100 caracteres.'),
  notes: optionalNullableTrimmedString(
    1000,
    'As observações do culto devem ter no máximo 1000 caracteres.',
  ),
  slots: serviceSlotsArraySchema.optional(),
});

export type RecurrenceRuleInput = z.infer<typeof RecurrenceRuleInputSchema>;

export const CreateWorshipScheduleSchema = z.object({
  year: ScheduleYearSchema,
  month: ScheduleMonthSchema,
  constraintDeadlineAt: optionalNullableDatetime(),
  notes: optionalNullableTrimmedString(
    2000,
    'As observações do mês devem ter no máximo 2000 caracteres.',
  ),
  slotSource: ScheduleSlotSourceSchema.default(ScheduleSlotSource.DEFAULT),
  previousScheduleId: z.preprocess(
    emptyToNull,
    z.string().uuid('Escala anterior inválida.').nullable().optional(),
  ),
  recurrences: z.array(RecurrenceRuleInputSchema).max(14).optional(),
});

export type CreateWorshipScheduleInput = z.infer<typeof CreateWorshipScheduleSchema>;

export const UpdateWorshipScheduleSchema = z
  .object({
    status: WorshipScheduleStatusSchema.optional(),
    constraintDeadlineAt: optionalNullableDatetime(),
    notes: optionalNullableTrimmedString(
      2000,
      'As observações do mês devem ter no máximo 2000 caracteres.',
    ),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.constraintDeadlineAt !== undefined ||
      data.notes !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar a escala mensal.',
    },
  );

export type UpdateWorshipScheduleInput = z.infer<typeof UpdateWorshipScheduleSchema>;

export const ListWorshipSchedulesQuerySchema = z.object({
  year: z.preprocess((value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'string') {
      const parsed = Number(value.trim());
      return Number.isNaN(parsed) ? value : parsed;
    }
    return value;
  }, ScheduleYearSchema.optional()),
  includeLatestDetail: optionalQueryBoolean(),
});

export type ListWorshipSchedulesQuery = z.infer<typeof ListWorshipSchedulesQuerySchema>;

export const CreateWorshipServiceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'O título do culto deve ter pelo menos 2 caracteres.')
    .max(100, 'O título do culto deve ter no máximo 100 caracteres.'),
  serviceDate: ServiceDateSchema,
  startTime: StartTimeSchema,
  notes: optionalNullableTrimmedString(
    1000,
    'As observações do culto devem ter no máximo 1000 caracteres.',
  ),
  slots: serviceSlotsArraySchema.optional(),
});

export type CreateWorshipServiceInput = z.infer<typeof CreateWorshipServiceSchema>;

export const BatchCreateWorshipServicesSchema = z.object({
  recurrences: z
    .array(RecurrenceRuleInputSchema)
    .min(1, 'Informe ao menos uma regra semanal para gerar cultos.')
    .max(14, 'Limite máximo de 14 regras semanais por geração.'),
});

export type BatchCreateWorshipServicesInput = z.infer<typeof BatchCreateWorshipServicesSchema>;

export const UpdateWorshipServiceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O título do culto deve ter pelo menos 2 caracteres.')
      .max(100, 'O título do culto deve ter no máximo 100 caracteres.')
      .optional(),
    serviceDate: ServiceDateSchema.optional(),
    startTime: StartTimeSchema.optional(),
    notes: optionalNullableTrimmedString(
      1000,
      'As observações do culto devem ter no máximo 1000 caracteres.',
    ),
    slots: serviceSlotsArraySchema.optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.serviceDate !== undefined ||
      data.startTime !== undefined ||
      data.notes !== undefined ||
      data.slots !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar o culto.',
    },
  );

export type UpdateWorshipServiceInput = z.infer<typeof UpdateWorshipServiceSchema>;

export const ApplyDefaultSlotsSchema = z.object({
  sourceScheduleId: z.preprocess(
    emptyToUndefined,
    z.string().uuid('Escala de origem inválida.').optional(),
  ),
  serviceIds: z
    .array(z.string().uuid('Identificador de culto inválido.'))
    .min(1, 'Selecione ao menos um culto.')
    .optional(),
});

export type ApplyDefaultSlotsInput = z.infer<typeof ApplyDefaultSlotsSchema>;

export const CreateWorshipConstraintSchema = z
  .object({
    teamMemberId: z.preprocess(
      emptyToUndefined,
      z.string().uuid('Selecione um membro válido da equipe.').optional(),
    ),
    type: WorshipConstraintTypeSchema,
    severity: WorshipConstraintSeveritySchema,
    serviceId: z.preprocess(
      emptyToNull,
      z.string().uuid('Selecione um culto válido.').nullable().optional(),
    ),
    maxServices: z
      .number()
      .int('O limite de cultos deve ser um número inteiro.')
      .min(0, 'O limite mínimo é 0 cultos.')
      .max(31, 'O limite máximo é 31 cultos no mês.')
      .nullable()
      .optional(),
    targetTeamMemberId: z.preprocess(
      emptyToNull,
      z.string().uuid('Selecione um colega válido da equipe.').nullable().optional(),
    ),
    pairMode: z.preprocess(emptyToNull, WorshipPairModeSchema.nullable().optional()),
    reason: optionalNullableTrimmedString(240, 'O motivo deve ter no máximo 240 caracteres.'),
  })
  .superRefine((data, ctx) => {
    if (data.type === WorshipConstraintType.UNAVAILABLE_SERVICE) {
      if (!data.serviceId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serviceId'],
          message: 'Selecione o culto da indisponibilidade.',
        });
      }
      if (data.maxServices !== undefined && data.maxServices !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['maxServices'],
          message: 'Limite mensal não se aplica a indisponibilidade em culto.',
        });
      }
      if (data.targetTeamMemberId || data.pairMode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['targetTeamMemberId'],
          message: 'Vínculo com colega não se aplica a indisponibilidade em culto.',
        });
      }
      return;
    }

    if (data.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH) {
      if (data.maxServices === undefined || data.maxServices === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['maxServices'],
          message: 'Informe o número máximo de cultos no mês.',
        });
      }
      if (data.serviceId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serviceId'],
          message: 'Culto específico não se aplica ao limite mensal.',
        });
      }
      if (data.targetTeamMemberId || data.pairMode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['targetTeamMemberId'],
          message: 'Vínculo com colega não se aplica ao limite mensal.',
        });
      }
      return;
    }

    if (data.type === WorshipConstraintType.PAIR_WITH_MEMBER) {
      if (!data.targetTeamMemberId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['targetTeamMemberId'],
          message: 'Selecione o membro vinculado.',
        });
      }
      if (!data.pairMode) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pairMode'],
          message: 'Escolha o modo do vínculo (Sempre juntos ou Só vou se X for).',
        });
      }
      if (data.serviceId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serviceId'],
          message: 'Culto específico não se aplica ao vínculo entre membros.',
        });
      }
      if (data.maxServices !== undefined && data.maxServices !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['maxServices'],
          message: 'Limite mensal não se aplica ao vínculo entre membros.',
        });
      }
      if (
        data.teamMemberId &&
        data.targetTeamMemberId &&
        data.teamMemberId === data.targetTeamMemberId
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['targetTeamMemberId'],
          message: 'Um membro não pode criar vínculo consigo mesmo.',
        });
      }
    }
  });

export type CreateWorshipConstraintInput = z.infer<typeof CreateWorshipConstraintSchema>;

export const BatchCreateWorshipConstraintsSchema = z
  .object({
    teamMemberId: z.preprocess(
      emptyToUndefined,
      z.string().uuid('Selecione um membro válido da equipe.').optional(),
    ),
    severity: WorshipConstraintSeveritySchema,
    serviceIds: z
      .array(z.string().uuid('Selecione um culto válido.'))
      .min(1, 'Selecione ao menos um culto.')
      .max(62, 'Limite máximo de 62 cultos por envio.'),
    reason: optionalNullableTrimmedString(240, 'O motivo deve ter no máximo 240 caracteres.'),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.serviceIds.forEach((serviceId, index) => {
      if (seen.has(serviceId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serviceIds', index],
          message: 'Não repita o mesmo culto na seleção.',
        });
      }
      seen.add(serviceId);
    });
  });

export type BatchCreateWorshipConstraintsInput = z.infer<
  typeof BatchCreateWorshipConstraintsSchema
>;

export const UpdateWorshipConstraintSchema = z
  .object({
    severity: WorshipConstraintSeveritySchema.optional(),
    serviceId: z.preprocess(
      emptyToNull,
      z.string().uuid('Selecione um culto válido.').nullable().optional(),
    ),
    maxServices: z
      .number()
      .int('O limite de cultos deve ser um número inteiro.')
      .min(0, 'O limite mínimo é 0 cultos.')
      .max(31, 'O limite máximo é 31 cultos no mês.')
      .nullable()
      .optional(),
    targetTeamMemberId: z.preprocess(
      emptyToNull,
      z.string().uuid('Selecione um colega válido da equipe.').nullable().optional(),
    ),
    pairMode: z.preprocess(emptyToNull, WorshipPairModeSchema.nullable().optional()),
    reason: optionalNullableTrimmedString(240, 'O motivo deve ter no máximo 240 caracteres.'),
  })
  .refine(
    (data) =>
      data.severity !== undefined ||
      data.serviceId !== undefined ||
      data.maxServices !== undefined ||
      data.targetTeamMemberId !== undefined ||
      data.pairMode !== undefined ||
      data.reason !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar a restrição.',
    },
  );

export type UpdateWorshipConstraintInput = z.infer<typeof UpdateWorshipConstraintSchema>;

export const ListWorshipConstraintsQuerySchema = z.object({
  teamMemberId: z.preprocess(
    emptyToUndefined,
    z.string().uuid('Identificador de membro inválido.').optional(),
  ),
  type: z.preprocess(emptyToUndefined, WorshipConstraintTypeSchema.optional()),
  severity: z.preprocess(emptyToUndefined, WorshipConstraintSeveritySchema.optional()),
});

export type ListWorshipConstraintsQuery = z.infer<typeof ListWorshipConstraintsQuerySchema>;

export const SolverAssignmentInputSchema = z.object({
  serviceId: z.string().uuid('Culto inválido.'),
  functionId: z.string().uuid('Função inválida.'),
  teamMemberId: z.string().uuid('Membro inválido.'),
});

export type SolverAssignmentInput = z.infer<typeof SolverAssignmentInputSchema>;

export const ReplaceScheduleAssignmentsSchema = z
  .object({
    assignments: z
      .array(SolverAssignmentInputSchema)
      .max(500, 'Limite máximo de 500 atribuições por escala mensal.'),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.assignments.forEach((item, index) => {
      const key = `${item.serviceId}:${item.functionId}:${item.teamMemberId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['assignments', index],
          message: 'Atribuição duplicada no mesmo culto e função para o mesmo membro.',
        });
      }
      seen.add(key);
    });
  });

export type ReplaceScheduleAssignmentsInput = z.infer<typeof ReplaceScheduleAssignmentsSchema>;

export const CreateServiceAssignmentSchema = z.object({
  functionId: z.string().uuid('Selecione uma função válida.'),
  teamMemberId: z.string().uuid('Selecione um membro válido.'),
});

export type CreateServiceAssignmentInput = z.infer<typeof CreateServiceAssignmentSchema>;

export const UpdateServiceAssignmentSchema = z.object({
  teamMemberId: z.string().uuid('Selecione um membro válido.'),
});

export type UpdateServiceAssignmentInput = z.infer<typeof UpdateServiceAssignmentSchema>;

export const ScheduleServiceIdParamSchema = z.object({
  id: z.string().uuid('Identificador de escala inválido.'),
  serviceId: z.string().uuid('Identificador de culto inválido.'),
});

export const ScheduleConstraintIdParamSchema = z.object({
  id: z.string().uuid('Identificador de escala inválido.'),
  constraintId: z.string().uuid('Identificador de restrição inválido.'),
});

export const ScheduleServiceAssignmentIdParamSchema = z.object({
  id: z.string().uuid('Identificador de escala inválido.'),
  serviceId: z.string().uuid('Identificador de culto inválido.'),
  assignmentId: z.string().uuid('Identificador de atribuição inválido.'),
});

export const WorshipDefaultSlotDtoSchema = z.object({
  id: z.string().uuid(),
  functionId: z.string().uuid(),
  functionName: z.string(),
  functionCategory: WorshipFunctionCategorySchema,
  functionDisplayOrder: z.number().int(),
  vocalGender: WorshipSlotGenderSchema,
  requiredCount: z.number().int(),
});

export type WorshipDefaultSlotDto = z.infer<typeof WorshipDefaultSlotDtoSchema>;

export const WorshipDefaultSlotsResponseSchema = z.object({
  data: z.array(WorshipDefaultSlotDtoSchema),
});

export type WorshipDefaultSlotsResponseDto = z.infer<typeof WorshipDefaultSlotsResponseSchema>;

export const WorshipSlotDtoSchema = z.object({
  id: z.string().uuid(),
  functionId: z.string().uuid(),
  functionName: z.string(),
  functionCategory: WorshipFunctionCategorySchema,
  functionDisplayOrder: z.number().int(),
  vocalGender: WorshipSlotGenderSchema,
  requiredCount: z.number().int(),
});

export type WorshipSlotDto = z.infer<typeof WorshipSlotDtoSchema>;

export const WorshipServiceAssignmentDtoSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().uuid(),
  functionId: z.string().uuid(),
  functionName: z.string(),
  functionCategory: WorshipFunctionCategorySchema,
  functionDisplayOrder: z.number().int(),
  teamMemberId: z.string().uuid(),
  personId: z.string().uuid(),
  memberName: z.string(),
  memberGender: PersonGenderSchema.nullable(),
});

export type WorshipServiceAssignmentDto = z.infer<typeof WorshipServiceAssignmentDtoSchema>;

export const WorshipScheduleServiceDtoSchema = z.object({
  id: z.string().uuid(),
  scheduleId: z.string().uuid(),
  title: z.string(),
  serviceDate: z.string(),
  startTime: z.string(),
  notes: z.string().nullable(),
  slots: z.array(WorshipSlotDtoSchema),
  assignments: z.array(WorshipServiceAssignmentDtoSchema),
});

export type WorshipScheduleServiceDto = z.infer<typeof WorshipScheduleServiceDtoSchema>;

export const WorshipConstraintDtoSchema = z.object({
  id: z.string().uuid(),
  scheduleId: z.string().uuid(),
  teamMemberId: z.string().uuid(),
  memberName: z.string(),
  type: WorshipConstraintTypeSchema,
  severity: WorshipConstraintSeveritySchema,
  serviceId: z.string().uuid().nullable(),
  serviceTitle: z.string().nullable(),
  serviceDate: z.string().nullable(),
  startTime: z.string().nullable(),
  maxServices: z.number().int().nullable(),
  targetTeamMemberId: z.string().uuid().nullable(),
  targetMemberName: z.string().nullable(),
  pairMode: WorshipPairModeSchema.nullable(),
  reason: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipConstraintDto = z.infer<typeof WorshipConstraintDtoSchema>;

export const WorshipConstraintsResponseSchema = z.object({
  data: z.array(WorshipConstraintDtoSchema),
});

export type WorshipConstraintsResponseDto = z.infer<typeof WorshipConstraintsResponseSchema>;

export const WorshipUnfilledSlotDiagnosticSchema = z.object({
  serviceId: z.string().uuid(),
  serviceTitle: z.string(),
  serviceDate: z.string(),
  startTime: z.string(),
  functionId: z.string().uuid(),
  functionName: z.string(),
  vocalGender: WorshipSlotGenderSchema,
  requiredCount: z.number().int(),
  effectiveRequiredCount: z.number().int(),
  assignedCount: z.number().int(),
  missingCount: z.number().int(),
  reasons: z.array(z.string()),
});

export type WorshipUnfilledSlotDiagnosticDto = z.infer<typeof WorshipUnfilledSlotDiagnosticSchema>;

export const WorshipConstraintViolationDiagnosticSchema = z.object({
  code: z.string(),
  message: z.string(),
  serviceId: z.string().uuid().optional(),
  teamMemberId: z.string().uuid().optional(),
  constraintId: z.string().uuid().optional(),
});

export type WorshipConstraintViolationDiagnosticDto = z.infer<
  typeof WorshipConstraintViolationDiagnosticSchema
>;

export const WorshipDiagnosticWarningSchema = z.object({
  code: z.string(),
  message: z.string(),
  serviceId: z.string().uuid().optional(),
  teamMemberId: z.string().uuid().optional(),
  functionId: z.string().uuid().optional(),
});

export type WorshipDiagnosticWarningDto = z.infer<typeof WorshipDiagnosticWarningSchema>;

export const WorshipMemberWorkloadSchema = z.object({
  teamMemberId: z.string().uuid(),
  memberName: z.string(),
  serviceCount: z.number().int(),
  assignmentCount: z.number().int(),
  primaryCount: z.number().int(),
  secondaryCount: z.number().int(),
});

export type WorshipMemberWorkloadDto = z.infer<typeof WorshipMemberWorkloadSchema>;

export const WorshipScheduleDiagnosticsDtoSchema = z.object({
  unfilledSlots: z.array(WorshipUnfilledSlotDiagnosticSchema),
  hardViolations: z.array(WorshipConstraintViolationDiagnosticSchema),
  softViolations: z.array(WorshipConstraintViolationDiagnosticSchema),
  warnings: z.array(WorshipDiagnosticWarningSchema),
  suggestions: z.array(z.string()),
  memberWorkloads: z.array(WorshipMemberWorkloadSchema),
});

export type WorshipScheduleDiagnosticsDto = z.infer<typeof WorshipScheduleDiagnosticsDtoSchema>;

export const WorshipScheduleSummaryDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  year: z.number().int(),
  month: z.number().int(),
  status: WorshipScheduleStatusSchema,
  constraintDeadlineAt: z.string().datetime().nullable(),
  notes: z.string().nullable(),
  publishedAt: z.string().datetime().nullable(),
  serviceCount: z.number().int(),
  constraintCount: z.number().int(),
  requiredSlotCount: z.number().int(),
  assignedCount: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipScheduleSummaryDto = z.infer<typeof WorshipScheduleSummaryDtoSchema>;

export const WorshipScheduleDetailDtoSchema = z.object({
  schedule: WorshipScheduleSummaryDtoSchema,
  services: z.array(WorshipScheduleServiceDtoSchema),
  constraints: z.array(WorshipConstraintDtoSchema),
  diagnostics: WorshipScheduleDiagnosticsDtoSchema.nullable(),
});

export type WorshipScheduleDetailDto = z.infer<typeof WorshipScheduleDetailDtoSchema>;

export const WorshipSchedulesListResponseSchema = z.object({
  data: z.array(WorshipScheduleSummaryDtoSchema),
  initialDetail: WorshipScheduleDetailDtoSchema.nullable().optional(),
});

export type WorshipSchedulesListResponseDto = z.infer<typeof WorshipSchedulesListResponseSchema>;

export const WorshipSolverOptionDtoSchema = z.object({
  optionKey: SolverOptionKeySchema,
  label: z.string(),
  description: z.string(),
  assignments: z.array(SolverAssignmentInputSchema),
  diagnostics: WorshipScheduleDiagnosticsDtoSchema,
  scoreBreakdown: z.object({
    unfilledCount: z.number().int(),
    hardViolationCount: z.number().int(),
    softViolationCount: z.number().int(),
    secondaryCount: z.number().int(),
    doubleDutyCount: z.number().int(),
    maxWorkloadSpread: z.number().int(),
  }),
});

export type WorshipSolverOptionDto = z.infer<typeof WorshipSolverOptionDtoSchema>;

export const GenerateWorshipScheduleResponseSchema = z.object({
  options: z.array(WorshipSolverOptionDtoSchema),
});

export type GenerateWorshipScheduleResponseDto = z.infer<
  typeof GenerateWorshipScheduleResponseSchema
>;

export const WorshipServiceMutationResponseSchema = z.object({
  service: WorshipScheduleServiceDtoSchema,
  diagnostics: WorshipScheduleDiagnosticsDtoSchema,
});

export type WorshipServiceMutationResponseDto = z.infer<
  typeof WorshipServiceMutationResponseSchema
>;

export const DeleteWorshipServiceResponseSchema = z.object({
  deletedServiceId: z.string().uuid(),
  diagnostics: WorshipScheduleDiagnosticsDtoSchema,
});

export type DeleteWorshipServiceResponseDto = z.infer<typeof DeleteWorshipServiceResponseSchema>;

export const DeleteWorshipScheduleResponseSchema = z.object({
  deletedScheduleId: z.string().uuid(),
});

export type DeleteWorshipScheduleResponseDto = z.infer<typeof DeleteWorshipScheduleResponseSchema>;

export const DeleteWorshipConstraintResponseSchema = z.object({
  deletedConstraintId: z.string().uuid(),
});

export type DeleteWorshipConstraintResponseDto = z.infer<
  typeof DeleteWorshipConstraintResponseSchema
>;

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

function formatServiceDateShortPt(serviceDate: string): { weekday: string; dayMonth: string } {
  const [yearStr, monthStr, dayStr] = serviceDate.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekday = WEEKDAY_SHORT_PT[utcDate.getUTCDay()] ?? '';
  return {
    weekday,
    dayMonth: `${dayStr}/${monthStr}`,
  };
}

function getAssignmentDisplayLabel(assignment: WorshipServiceAssignmentDto): string {
  if (assignment.functionCategory === 'VOCAL' && assignment.memberGender) {
    return `${assignment.functionName} (${assignment.memberGender === 'MALE' ? 'M' : 'F'})`;
  }
  return assignment.functionName;
}

export interface FormatServiceWhatsAppOptions {
  unfilledCount?: number;
}

export function formatServiceForWhatsApp(
  service: WorshipScheduleServiceDto,
  options: FormatServiceWhatsAppOptions = {},
): string {
  const { weekday, dayMonth } = formatServiceDateShortPt(service.serviceDate);
  const lines: string[] = [`*${service.title} — ${weekday}, ${dayMonth} às ${service.startTime}*`];

  const trimmedNotes = service.notes?.trim();
  if (trimmedNotes) {
    lines.push(`_Obs.: ${trimmedNotes}_`);
  }

  const sortedAssignments = [...service.assignments].sort((a, b) => {
    if (a.functionDisplayOrder !== b.functionDisplayOrder) {
      return a.functionDisplayOrder - b.functionDisplayOrder;
    }
    const fnCmp = a.functionName.localeCompare(b.functionName, 'pt-BR');
    if (fnCmp !== 0) {
      return fnCmp;
    }
    const labelCmp = getAssignmentDisplayLabel(a).localeCompare(
      getAssignmentDisplayLabel(b),
      'pt-BR',
    );
    if (labelCmp !== 0) {
      return labelCmp;
    }
    return a.memberName.localeCompare(b.memberName, 'pt-BR');
  });

  if (sortedAssignments.length === 0) {
    lines.push('• Nenhum membro escalado ainda');
  } else {
    const grouped = new Map<string, string[]>();
    for (const assignment of sortedAssignments) {
      const label = getAssignmentDisplayLabel(assignment);
      const list = grouped.get(label) ?? [];
      list.push(assignment.memberName);
      grouped.set(label, list);
    }

    for (const [label, names] of grouped.entries()) {
      lines.push(`• ${label}: ${names.join(', ')}`);
    }
  }

  if (options.unfilledCount && options.unfilledCount > 0) {
    lines.push(
      `⚠️ ${options.unfilledCount} ${options.unfilledCount === 1 ? 'vaga descoberta' : 'vagas descobertas'}`,
    );
  }

  return lines.join('\n');
}

export function formatScheduleForWhatsApp(detail: WorshipScheduleDetailDto): string {
  const monthLabel = MONTH_NAMES_PT[detail.schedule.month - 1] ?? String(detail.schedule.month);
  const lines: string[] = [`*Escala de Louvor — ${monthLabel}/${detail.schedule.year}*`];

  const trimmedScheduleNotes = detail.schedule.notes?.trim();
  if (trimmedScheduleNotes) {
    lines.push(`_Obs.: ${trimmedScheduleNotes}_`);
  }

  const unfilledByService = new Map<string, number>();
  if (detail.diagnostics) {
    for (const slot of detail.diagnostics.unfilledSlots) {
      unfilledByService.set(
        slot.serviceId,
        (unfilledByService.get(slot.serviceId) ?? 0) + slot.missingCount,
      );
    }
  }

  const sortedServices = [...detail.services].sort((a, b) => {
    const dateCmp = a.serviceDate.localeCompare(b.serviceDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) {
      return timeCmp;
    }
    return a.title.localeCompare(b.title, 'pt-BR');
  });

  if (sortedServices.length === 0) {
    lines.push('', 'Nenhum culto cadastrado para este mês.');
    return lines.join('\n');
  }

  for (const service of sortedServices) {
    lines.push(
      '',
      formatServiceForWhatsApp(service, {
        unfilledCount: unfilledByService.get(service.id),
      }),
    );
  }

  return lines.join('\n');
}
