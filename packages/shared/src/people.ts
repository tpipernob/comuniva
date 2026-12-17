import { z } from 'zod';
import { ChurchRoleSchema, normalizeEmail } from './identity';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './pagination';

export const PersonGender = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
} as const;

export type PersonGender = (typeof PersonGender)[keyof typeof PersonGender];

export const PersonGenderSchema = z.enum([PersonGender.MALE, PersonGender.FEMALE]);

export const UuidParamSchema = z.string().uuid('Identificador UUID inválido.');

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

function optionalNullableEmail() {
  return z.preprocess((value) => {
    const normalized = emptyToNull(value);
    return typeof normalized === 'string' ? normalizeEmail(normalized) : normalized;
  }, z.string().email('Informe um e-mail válido.').max(255, 'O e-mail deve ter no máximo 255 caracteres.').nullable().optional());
}

function optionalNullableGender() {
  return z.preprocess(
    (value) => (value === '' ? null : value),
    PersonGenderSchema.nullable().optional(),
  );
}

function optionalNullableUuid() {
  return z.preprocess(
    (value) => (value === '' ? null : value),
    z.string().uuid('Conta de usuário inválida.').nullable().optional(),
  );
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

const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome completo deve ter pelo menos 2 caracteres.')
  .max(120, 'O nome completo deve ter no máximo 120 caracteres.');

export const LinkedUserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1).max(120),
  avatarUrl: z.string().url().nullable(),
  isActive: z.boolean(),
});

export type LinkedUserSummaryDto = z.infer<typeof LinkedUserSummarySchema>;

export const PersonDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  email: z.string().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  notes: z.string().max(1000).nullable(),
  isActive: z.boolean(),
  linkedUser: LinkedUserSummarySchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type PersonDto = z.infer<typeof PersonDtoSchema>;

export const PaginatedPeopleResponseSchema = createPaginatedResponseSchema(PersonDtoSchema);

export type PaginatedPeopleResponse = z.infer<typeof PaginatedPeopleResponseSchema>;

export const MyPersonProfileDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  userId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  email: z.string().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  isActive: z.boolean(),
});

export type MyPersonProfileDto = z.infer<typeof MyPersonProfileDtoSchema>;

export const MyPersonResponseSchema = z.object({
  person: MyPersonProfileDtoSchema.nullable(),
});

export type MyPersonResponseDto = z.infer<typeof MyPersonResponseSchema>;

export const LinkableUserDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1).max(120),
  avatarUrl: z.string().url().nullable(),
  role: ChurchRoleSchema,
});

export type LinkableUserDto = z.infer<typeof LinkableUserDtoSchema>;

export const LinkableUsersResponseSchema = z.object({
  data: z.array(LinkableUserDtoSchema),
});

export type LinkableUsersResponseDto = z.infer<typeof LinkableUsersResponseSchema>;

export const PersonSummarySchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  email: z.string().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  isActive: z.boolean(),
});

export type PersonSummary = z.infer<typeof PersonSummarySchema>;

export const CreatePersonSchema = z.object({
  fullName: fullNameSchema,
  displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
  gender: optionalNullableGender(),
  email: optionalNullableEmail(),
  phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
  notes: optionalNullableTrimmedString(1000, 'As observações devem ter no máximo 1000 caracteres.'),
  userId: optionalNullableUuid(),
});

export type CreatePersonInput = z.infer<typeof CreatePersonSchema>;

export const UpdatePersonSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    gender: optionalNullableGender(),
    email: optionalNullableEmail(),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    notes: optionalNullableTrimmedString(
      1000,
      'As observações devem ter no máximo 1000 caracteres.',
    ),
    isActive: z.boolean().optional(),
    userId: optionalNullableUuid(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.displayName !== undefined ||
      data.gender !== undefined ||
      data.email !== undefined ||
      data.phone !== undefined ||
      data.notes !== undefined ||
      data.isActive !== undefined ||
      data.userId !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdatePersonInput = z.infer<typeof UpdatePersonSchema>;

export const CreateMyPersonProfileSchema = z.object({
  fullName: fullNameSchema,
  displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
  phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
  gender: optionalNullableGender(),
});

export type CreateMyPersonProfileInput = z.infer<typeof CreateMyPersonProfileSchema>;

export const UpdateMyPersonProfileSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    gender: optionalNullableGender(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.displayName !== undefined ||
      data.phone !== undefined ||
      data.gender !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdateMyPersonProfileInput = z.infer<typeof UpdateMyPersonProfileSchema>;

export const ListPeopleQuerySchema = PaginationQuerySchema.extend({
  search: optionalQuerySearch(),
  gender: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    PersonGenderSchema.optional(),
  ),
  isActive: optionalQueryBoolean(),
  hasUser: optionalQueryBoolean(),
});

export type ListPeopleQuery = z.infer<typeof ListPeopleQuerySchema>;

export const LinkableUsersQuerySchema = z.object({
  search: optionalQuerySearch(),
  includeUserId: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    z.string().uuid('Identificador de usuário inválido.').optional(),
  ),
});

export type LinkableUsersQuery = z.infer<typeof LinkableUsersQuerySchema>;
