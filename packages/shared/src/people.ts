import { z } from 'zod';
import { ChurchRoleSchema, normalizeEmail } from './identity';
import { createPaginatedResponseSchema, PaginationQuerySchema } from './pagination';

export const PersonGender = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
} as const;

export type PersonGender = (typeof PersonGender)[keyof typeof PersonGender];

export const PersonGenderSchema = z.enum([PersonGender.MALE, PersonGender.FEMALE]);

export const PersonAffiliation = {
  CHURCH: 'CHURCH',
  VISITOR: 'VISITOR',
} as const;

export type PersonAffiliation = (typeof PersonAffiliation)[keyof typeof PersonAffiliation];

export const PersonAffiliationSchema = z.enum([
  PersonAffiliation.CHURCH,
  PersonAffiliation.VISITOR,
]);

export const GuardianRelationship = {
  PARENT: 'PARENT',
  GRANDPARENT: 'GRANDPARENT',
  RELATIVE: 'RELATIVE',
  AUTHORIZED: 'AUTHORIZED',
  OTHER: 'OTHER',
} as const;

export type GuardianRelationship = (typeof GuardianRelationship)[keyof typeof GuardianRelationship];

export const GuardianRelationshipSchema = z.enum([
  GuardianRelationship.PARENT,
  GuardianRelationship.GRANDPARENT,
  GuardianRelationship.RELATIVE,
  GuardianRelationship.AUTHORIZED,
  GuardianRelationship.OTHER,
]);

export const UuidParamSchema = z.string().uuid('Identificador UUID inválido.');

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidBirthCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

export const BirthDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, 'Informe a data de nascimento no formato AAAA-MM-DD.')
  .refine(isValidBirthCalendarDate, 'A data de nascimento informada não existe no calendário.')
  .refine(
    (value) => Number(value.slice(0, 4)) >= 1900,
    'A data de nascimento deve ser a partir de 1900.',
  );

export function calculateAgeInYears(birthDate: string, referenceDate: string): number {
  const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number);
  const [refYear, refMonth, refDay] = referenceDate.split('-').map(Number);

  if (
    birthYear === undefined ||
    birthMonth === undefined ||
    birthDay === undefined ||
    refYear === undefined ||
    refMonth === undefined ||
    refDay === undefined
  ) {
    return 0;
  }

  let age = refYear - birthYear;
  if (refMonth < birthMonth || (refMonth === birthMonth && refDay < birthDay)) {
    age -= 1;
  }

  return Math.max(0, age);
}

export function isBirthDateNotInFuture(birthDate: string, referenceDate: string): boolean {
  if (!isValidBirthCalendarDate(birthDate) || !isValidBirthCalendarDate(referenceDate)) {
    return false;
  }
  return birthDate <= referenceDate;
}

export function normalizePersonNameForMatch(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function isLikelySamePersonName(nameA: string, nameB: string): boolean {
  const normalizedA = normalizePersonNameForMatch(nameA);
  const normalizedB = normalizePersonNameForMatch(nameB);

  if (normalizedA.length === 0 || normalizedB.length === 0) {
    return false;
  }

  if (normalizedA === normalizedB) {
    return true;
  }

  const tokensA = normalizedA.split(' ');
  const tokensB = normalizedB.split(' ');
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    return tokensA[0] === tokensB[0] && tokensA[tokensA.length - 1] === tokensB[tokensB.length - 1];
  }

  return false;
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

function optionalNullableBirthDate() {
  return z.preprocess(emptyToNull, BirthDateSchema.nullable().optional());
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
  birthDate: BirthDateSchema.nullable(),
  affiliation: PersonAffiliationSchema,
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
  birthDate: BirthDateSchema.nullable(),
  affiliation: PersonAffiliationSchema,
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
  birthDate: BirthDateSchema.nullable(),
  affiliation: PersonAffiliationSchema,
  email: z.string().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  isActive: z.boolean(),
});

export type PersonSummary = z.infer<typeof PersonSummarySchema>;

export const GuardianLinkPersonSummaryDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  birthDate: BirthDateSchema.nullable(),
  phone: z.string().max(30).nullable(),
  affiliation: PersonAffiliationSchema,
  isActive: z.boolean(),
});

export type GuardianLinkPersonSummaryDto = z.infer<typeof GuardianLinkPersonSummaryDtoSchema>;

export const PersonGuardianDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  dependentPersonId: z.string().uuid(),
  guardianPersonId: z.string().uuid(),
  relationship: GuardianRelationshipSchema,
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
  notes: z.string().max(240).nullable(),
  dependent: GuardianLinkPersonSummaryDtoSchema,
  guardian: GuardianLinkPersonSummaryDtoSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type PersonGuardianDto = z.infer<typeof PersonGuardianDtoSchema>;

export const PersonGuardiansResponseSchema = z.object({
  guardians: z.array(PersonGuardianDtoSchema),
  dependents: z.array(PersonGuardianDtoSchema),
});

export type PersonGuardiansResponseDto = z.infer<typeof PersonGuardiansResponseSchema>;

export const PersonGuardianSummarySchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  dependentPersonId: z.string().uuid(),
  guardianPersonId: z.string().uuid(),
  relationship: GuardianRelationshipSchema,
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
  dependent: GuardianLinkPersonSummaryDtoSchema,
  guardian: GuardianLinkPersonSummaryDtoSchema,
});

export type PersonGuardianSummary = z.infer<typeof PersonGuardianSummarySchema>;

export const MyDependentGuardianDtoSchema = z.object({
  linkId: z.string().uuid(),
  guardianPersonId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  phone: z.string().max(30).nullable(),
  relationship: GuardianRelationshipSchema,
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
});

export type MyDependentGuardianDto = z.infer<typeof MyDependentGuardianDtoSchema>;

export const MyDependentDtoSchema = z.object({
  linkId: z.string().uuid(),
  dependentPersonId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  birthDate: BirthDateSchema.nullable(),
  gender: PersonGenderSchema.nullable(),
  affiliation: PersonAffiliationSchema,
  isActive: z.boolean(),
  relationship: GuardianRelationshipSchema,
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
  coGuardians: z.array(MyDependentGuardianDtoSchema),
});

export type MyDependentDto = z.infer<typeof MyDependentDtoSchema>;

export const MyDependentsResponseSchema = z.object({
  data: z.array(MyDependentDtoSchema),
});

export type MyDependentsResponseDto = z.infer<typeof MyDependentsResponseSchema>;

export const CreatePersonSchema = z.object({
  fullName: fullNameSchema,
  displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
  gender: optionalNullableGender(),
  birthDate: optionalNullableBirthDate(),
  affiliation: PersonAffiliationSchema.optional(),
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
    birthDate: optionalNullableBirthDate(),
    affiliation: PersonAffiliationSchema.optional(),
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
      data.birthDate !== undefined ||
      data.affiliation !== undefined ||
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

export const UpdatePersonBasicSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    gender: optionalNullableGender(),
    birthDate: optionalNullableBirthDate(),
    email: optionalNullableEmail(),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    affiliation: PersonAffiliationSchema.optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.displayName !== undefined ||
      data.gender !== undefined ||
      data.birthDate !== undefined ||
      data.email !== undefined ||
      data.phone !== undefined ||
      data.affiliation !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdatePersonBasicInput = z.infer<typeof UpdatePersonBasicSchema>;

export const CreateMyPersonProfileSchema = z.object({
  fullName: fullNameSchema,
  displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
  phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
  gender: optionalNullableGender(),
  birthDate: optionalNullableBirthDate(),
});

export type CreateMyPersonProfileInput = z.infer<typeof CreateMyPersonProfileSchema>;

export const UpdateMyPersonProfileSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    gender: optionalNullableGender(),
    birthDate: optionalNullableBirthDate(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.displayName !== undefined ||
      data.phone !== undefined ||
      data.gender !== undefined ||
      data.birthDate !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdateMyPersonProfileInput = z.infer<typeof UpdateMyPersonProfileSchema>;

export const CreateMyDependentSchema = z.object({
  fullName: fullNameSchema,
  displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
  birthDate: BirthDateSchema,
  gender: optionalNullableGender(),
  relationship: GuardianRelationshipSchema.optional(),
  confirmNotDuplicate: z.boolean().optional(),
});

export type CreateMyDependentInput = z.infer<typeof CreateMyDependentSchema>;

export const UpdateMyDependentSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    birthDate: BirthDateSchema.optional(),
    gender: optionalNullableGender(),
    relationship: GuardianRelationshipSchema.optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.displayName !== undefined ||
      data.birthDate !== undefined ||
      data.gender !== undefined ||
      data.relationship !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdateMyDependentInput = z.infer<typeof UpdateMyDependentSchema>;

export const CreatePersonGuardianSchema = z.object({
  guardianPersonId: z.string().uuid('Responsável inválido.'),
  relationship: GuardianRelationshipSchema.optional(),
  isPrimary: z.boolean().optional(),
  canPickup: z.boolean().optional(),
  notes: optionalNullableTrimmedString(240, 'As observações devem ter no máximo 240 caracteres.'),
});

export type CreatePersonGuardianInput = z.infer<typeof CreatePersonGuardianSchema>;

export const UpdatePersonGuardianSchema = z
  .object({
    relationship: GuardianRelationshipSchema.optional(),
    isPrimary: z.boolean().optional(),
    canPickup: z.boolean().optional(),
    notes: optionalNullableTrimmedString(240, 'As observações devem ter no máximo 240 caracteres.'),
  })
  .refine(
    (data) =>
      data.relationship !== undefined ||
      data.isPrimary !== undefined ||
      data.canPickup !== undefined ||
      data.notes !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  );

export type UpdatePersonGuardianInput = z.infer<typeof UpdatePersonGuardianSchema>;

export const ListPeopleQuerySchema = PaginationQuerySchema.extend({
  search: optionalQuerySearch(),
  gender: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    PersonGenderSchema.optional(),
  ),
  affiliation: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    PersonAffiliationSchema.optional(),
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
