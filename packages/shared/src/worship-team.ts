import { z } from 'zod';
import { PersonGenderSchema } from './people';

export const WorshipFunctionCategory = {
  MINISTER: 'MINISTER',
  VOCAL: 'VOCAL',
  INSTRUMENT: 'INSTRUMENT',
  SUPPORT: 'SUPPORT',
} as const;

export type WorshipFunctionCategory =
  (typeof WorshipFunctionCategory)[keyof typeof WorshipFunctionCategory];

export const WorshipFunctionCategorySchema = z.enum([
  WorshipFunctionCategory.MINISTER,
  WorshipFunctionCategory.VOCAL,
  WorshipFunctionCategory.INSTRUMENT,
  WorshipFunctionCategory.SUPPORT,
]);

export const WorshipTeamRole = {
  LEADER: 'LEADER',
  MINISTER: 'MINISTER',
  MEMBER: 'MEMBER',
} as const;

export type WorshipTeamRole = (typeof WorshipTeamRole)[keyof typeof WorshipTeamRole];

export const WorshipTeamRoleSchema = z.enum([
  WorshipTeamRole.LEADER,
  WorshipTeamRole.MINISTER,
  WorshipTeamRole.MEMBER,
]);

export const WorshipSkillPriority = {
  PRIMARY: 'PRIMARY',
  SECONDARY: 'SECONDARY',
} as const;

export type WorshipSkillPriority = (typeof WorshipSkillPriority)[keyof typeof WorshipSkillPriority];

export const WorshipSkillPrioritySchema = z.enum([
  WorshipSkillPriority.PRIMARY,
  WorshipSkillPriority.SECONDARY,
]);

export function slugifyWorshipFunctionName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function canonicalizeFunctionPair(
  a: string,
  b: string,
): { functionAId: string; functionBId: string } {
  return a < b ? { functionAId: a, functionBId: b } : { functionAId: b, functionBId: a };
}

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

function optionalNullableTrimmedString(max: number, maxMessage: string) {
  return z.preprocess(emptyToNull, z.string().max(max, maxMessage).nullable().optional());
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

function optionalQuerySearch() {
  return z.preprocess(
    emptyToUndefined,
    z.string().max(120, 'O termo de busca deve ter no máximo 120 caracteres.').optional(),
  );
}

const functionNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome da função deve ter pelo menos 2 caracteres.')
  .max(80, 'O nome da função deve ter no máximo 80 caracteres.')
  .refine((value) => slugifyWorshipFunctionName(value).length > 0, {
    message: 'O nome da função deve conter letras ou números.',
  });

export const WorshipFunctionDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  name: z.string().min(2).max(80),
  slug: z.string().min(1).max(80),
  category: WorshipFunctionCategorySchema,
  displayOrder: z.number().int().min(0),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipFunctionDto = z.infer<typeof WorshipFunctionDtoSchema>;

export const WorshipFunctionsResponseSchema = z.object({
  data: z.array(WorshipFunctionDtoSchema),
});

export type WorshipFunctionsResponseDto = z.infer<typeof WorshipFunctionsResponseSchema>;

export const SeedDefaultWorshipFunctionsResponseSchema = z.object({
  createdCount: z.number().int().min(0),
  data: z.array(WorshipFunctionDtoSchema),
});

export type SeedDefaultWorshipFunctionsResponseDto = z.infer<
  typeof SeedDefaultWorshipFunctionsResponseSchema
>;

export const WorshipMemberSkillDtoSchema = z.object({
  id: z.string().uuid(),
  functionId: z.string().uuid(),
  functionName: z.string().min(1).max(80),
  functionSlug: z.string().min(1).max(80),
  functionCategory: WorshipFunctionCategorySchema,
  priority: WorshipSkillPrioritySchema,
});

export type WorshipMemberSkillDto = z.infer<typeof WorshipMemberSkillDtoSchema>;

export const WorshipAllowedCombinationDtoSchema = z.object({
  id: z.string().uuid(),
  functionAId: z.string().uuid(),
  functionAName: z.string().min(1).max(80),
  functionBId: z.string().uuid(),
  functionBName: z.string().min(1).max(80),
});

export type WorshipAllowedCombinationDto = z.infer<typeof WorshipAllowedCombinationDtoSchema>;

export const WorshipTeamPersonRefDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  isActive: z.boolean(),
  hasLinkedUser: z.boolean(),
});

export type WorshipTeamPersonRefDto = z.infer<typeof WorshipTeamPersonRefDtoSchema>;

export const WorshipTeamMemberDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  personId: z.string().uuid(),
  person: WorshipTeamPersonRefDtoSchema,
  role: WorshipTeamRoleSchema,
  isActive: z.boolean(),
  notes: z.string().max(1000).nullable(),
  skills: z.array(WorshipMemberSkillDtoSchema),
  allowedCombinations: z.array(WorshipAllowedCombinationDtoSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipTeamMemberDto = z.infer<typeof WorshipTeamMemberDtoSchema>;

export const WorshipTeamMemberPublicDtoSchema = WorshipTeamMemberDtoSchema.omit({ notes: true });

export type WorshipTeamMemberPublicDto = z.infer<typeof WorshipTeamMemberPublicDtoSchema>;

export const WorshipTeamMemberListItemSchema = WorshipTeamMemberPublicDtoSchema.extend({
  notes: z.string().max(1000).nullable().optional(),
});

export type WorshipTeamMemberListItemDto = z.infer<typeof WorshipTeamMemberListItemSchema>;

export const WorshipTeamMembersResponseSchema = z.object({
  data: z.array(WorshipTeamMemberDtoSchema),
});

export type WorshipTeamMembersResponseDto = z.infer<typeof WorshipTeamMembersResponseSchema>;

export const WorshipTeamMembersPublicResponseSchema = z.object({
  data: z.array(WorshipTeamMemberPublicDtoSchema),
});

export type WorshipTeamMembersPublicResponseDto = z.infer<
  typeof WorshipTeamMembersPublicResponseSchema
>;

export const WorshipTeamMembersListResponseSchema = z.object({
  data: z.array(WorshipTeamMemberListItemSchema),
});

export type WorshipTeamMembersListResponseDto = z.infer<
  typeof WorshipTeamMembersListResponseSchema
>;

export const MyWorshipTeamResponseSchema = z.object({
  membership: WorshipTeamMemberPublicDtoSchema.nullable(),
  canManage: z.boolean(),
});

export type MyWorshipTeamResponseDto = z.infer<typeof MyWorshipTeamResponseSchema>;

export const EligibleWorshipPersonDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
});

export type EligibleWorshipPersonDto = z.infer<typeof EligibleWorshipPersonDtoSchema>;

export const EligibleWorshipPeopleResponseSchema = z.object({
  data: z.array(EligibleWorshipPersonDtoSchema),
});

export type EligibleWorshipPeopleResponseDto = z.infer<typeof EligibleWorshipPeopleResponseSchema>;

export const WorshipRosterMemberSchema = z.object({
  teamMemberId: z.string().uuid(),
  personId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  role: WorshipTeamRoleSchema,
  skills: z.array(
    z.object({
      functionId: z.string().uuid(),
      functionName: z.string().min(1).max(80),
      category: WorshipFunctionCategorySchema,
      priority: WorshipSkillPrioritySchema,
    }),
  ),
  allowedCombinations: z.array(
    z.object({
      functionAId: z.string().uuid(),
      functionBId: z.string().uuid(),
    }),
  ),
});

export type WorshipRosterMember = z.infer<typeof WorshipRosterMemberSchema>;

export const WorshipMemberSkillInputSchema = z.object({
  functionId: z.string().uuid('Identificador de função inválido.'),
  priority: WorshipSkillPrioritySchema,
});

export type WorshipMemberSkillInput = z.infer<typeof WorshipMemberSkillInputSchema>;

export const WorshipAllowedCombinationInputSchema = z
  .object({
    functionAId: z.string().uuid('Identificador de função A inválido.'),
    functionBId: z.string().uuid('Identificador de função B inválido.'),
  })
  .refine((data) => data.functionAId !== data.functionBId, {
    message: 'Não é possível combinar uma função com ela mesma.',
  });

export type WorshipAllowedCombinationInput = z.infer<typeof WorshipAllowedCombinationInputSchema>;

export const CreateWorshipFunctionSchema = z.object({
  name: functionNameSchema,
  category: WorshipFunctionCategorySchema,
  displayOrder: z
    .number()
    .int('A ordem de exibição deve ser um número inteiro.')
    .min(0, 'A ordem de exibição deve ser maior ou igual a 0.')
    .max(9999, 'A ordem de exibição deve ser no máximo 9999.')
    .optional(),
});

export type CreateWorshipFunctionInput = z.infer<typeof CreateWorshipFunctionSchema>;

export const UpdateWorshipFunctionSchema = z
  .object({
    name: functionNameSchema.optional(),
    category: WorshipFunctionCategorySchema.optional(),
    displayOrder: z
      .number()
      .int('A ordem de exibição deve ser um número inteiro.')
      .min(0, 'A ordem de exibição deve ser maior ou igual a 0.')
      .max(9999, 'A ordem de exibição deve ser no máximo 9999.')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.category !== undefined ||
      data.displayOrder !== undefined ||
      data.isActive !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdateWorshipFunctionInput = z.infer<typeof UpdateWorshipFunctionSchema>;

export const ListWorshipFunctionsQuerySchema = z.object({
  isActive: optionalQueryBoolean(),
});

export type ListWorshipFunctionsQuery = z.infer<typeof ListWorshipFunctionsQuerySchema>;

function validateUniqueSkillIds(
  skills: WorshipMemberSkillInput[],
  ctx: z.RefinementCtx,
): Set<string> {
  const seen = new Set<string>();
  skills.forEach((skill, index) => {
    if (seen.has(skill.functionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['skills', index, 'functionId'],
        message: 'Não é permitido repetir a mesma função nas habilidades.',
      });
    } else {
      seen.add(skill.functionId);
    }
  });
  return seen;
}

function validateCombinationsInsideSkills(
  combinations: WorshipAllowedCombinationInput[],
  skillIds: Set<string>,
  ctx: z.RefinementCtx,
): void {
  combinations.forEach((combo, index) => {
    if (!skillIds.has(combo.functionAId) || !skillIds.has(combo.functionBId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['allowedCombinations', index],
        message:
          'Cada combinação simultânea deve usar apenas funções selecionadas nas habilidades do membro.',
      });
    }
  });
}

export const CreateWorshipTeamMemberSchema = z
  .object({
    personId: z.string().uuid('Selecione uma pessoa válida.'),
    role: WorshipTeamRoleSchema.default(WorshipTeamRole.MEMBER),
    notes: optionalNullableTrimmedString(
      1000,
      'As observações devem ter no máximo 1000 caracteres.',
    ),
    skills: z.array(WorshipMemberSkillInputSchema).default([]),
    allowedCombinations: z.array(WorshipAllowedCombinationInputSchema).default([]),
  })
  .superRefine((data, ctx) => {
    const skillIds = validateUniqueSkillIds(data.skills, ctx);
    validateCombinationsInsideSkills(data.allowedCombinations, skillIds, ctx);
  });

export type CreateWorshipTeamMemberInput = z.infer<typeof CreateWorshipTeamMemberSchema>;

export const UpdateWorshipTeamMemberSchema = z
  .object({
    role: WorshipTeamRoleSchema.optional(),
    isActive: z.boolean().optional(),
    notes: optionalNullableTrimmedString(
      1000,
      'As observações devem ter no máximo 1000 caracteres.',
    ),
    skills: z.array(WorshipMemberSkillInputSchema).optional(),
    allowedCombinations: z.array(WorshipAllowedCombinationInputSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.role === undefined &&
      data.isActive === undefined &&
      data.notes === undefined &&
      data.skills === undefined &&
      data.allowedCombinations === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Informe ao menos um campo para atualizar.',
      });
      return;
    }

    if (data.skills !== undefined) {
      const skillIds = validateUniqueSkillIds(data.skills, ctx);
      if (data.allowedCombinations !== undefined) {
        validateCombinationsInsideSkills(data.allowedCombinations, skillIds, ctx);
      }
    }
  });

export type UpdateWorshipTeamMemberInput = z.infer<typeof UpdateWorshipTeamMemberSchema>;

export const UpdateMyWorshipSkillsSchema = z
  .object({
    skills: z.array(WorshipMemberSkillInputSchema).optional(),
    allowedCombinations: z.array(WorshipAllowedCombinationInputSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.skills === undefined && data.allowedCombinations === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Informe ao menos habilidades ou combinações para atualizar.',
      });
      return;
    }

    if (data.skills !== undefined) {
      const skillIds = validateUniqueSkillIds(data.skills, ctx);
      if (data.allowedCombinations !== undefined) {
        validateCombinationsInsideSkills(data.allowedCombinations, skillIds, ctx);
      }
    }
  });

export type UpdateMyWorshipSkillsInput = z.infer<typeof UpdateMyWorshipSkillsSchema>;

export const ListWorshipTeamMembersQuerySchema = z.object({
  search: optionalQuerySearch(),
  role: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    WorshipTeamRoleSchema.optional(),
  ),
  functionId: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.string().uuid('Identificador de função inválido.').optional(),
  ),
  isActive: optionalQueryBoolean(),
});

export type ListWorshipTeamMembersQuery = z.infer<typeof ListWorshipTeamMembersQuerySchema>;

export const EligibleWorshipPeopleQuerySchema = z.object({
  search: optionalQuerySearch(),
});

export type EligibleWorshipPeopleQuery = z.infer<typeof EligibleWorshipPeopleQuerySchema>;
