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

export const PersonMembershipStatus = {
  VISITOR: 'VISITOR',
  ATTENDEE: 'ATTENDEE',
  MEMBER: 'MEMBER',
} as const;

export type PersonMembershipStatus =
  (typeof PersonMembershipStatus)[keyof typeof PersonMembershipStatus];

export const PersonMembershipStatusSchema = z.enum([
  PersonMembershipStatus.VISITOR,
  PersonMembershipStatus.ATTENDEE,
  PersonMembershipStatus.MEMBER,
]);

export const PersonMaritalStatus = {
  SINGLE: 'SINGLE',
  MARRIED: 'MARRIED',
  WIDOWED: 'WIDOWED',
  DIVORCED: 'DIVORCED',
} as const;

export type PersonMaritalStatus = (typeof PersonMaritalStatus)[keyof typeof PersonMaritalStatus];

export const PersonMaritalStatusSchema = z.enum([
  PersonMaritalStatus.SINGLE,
  PersonMaritalStatus.MARRIED,
  PersonMaritalStatus.WIDOWED,
  PersonMaritalStatus.DIVORCED,
]);

export const FamilyMemberRole = {
  SPOUSE: 'SPOUSE',
  RESPONSIBLE: 'RESPONSIBLE',
  CHILD: 'CHILD',
  OTHER: 'OTHER',
} as const;

export type FamilyMemberRole = (typeof FamilyMemberRole)[keyof typeof FamilyMemberRole];

export const FamilyMemberRoleSchema = z.enum([
  FamilyMemberRole.SPOUSE,
  FamilyMemberRole.RESPONSIBLE,
  FamilyMemberRole.CHILD,
  FamilyMemberRole.OTHER,
]);

export const PersonRelationshipType = {
  PARENT: 'PARENT',
  SIBLING: 'SIBLING',
  GRANDPARENT: 'GRANDPARENT',
  PARENT_IN_LAW: 'PARENT_IN_LAW',
  OTHER_RELATIVE: 'OTHER_RELATIVE',
} as const;

export type PersonRelationshipType =
  (typeof PersonRelationshipType)[keyof typeof PersonRelationshipType];

export const PersonRelationshipTypeSchema = z.enum([
  PersonRelationshipType.PARENT,
  PersonRelationshipType.SIBLING,
  PersonRelationshipType.GRANDPARENT,
  PersonRelationshipType.PARENT_IN_LAW,
  PersonRelationshipType.OTHER_RELATIVE,
]);

export const PersonRelationshipPerspective = {
  PARENT: 'PARENT',
  CHILD: 'CHILD',
  SIBLING: 'SIBLING',
  GRANDPARENT: 'GRANDPARENT',
  GRANDCHILD: 'GRANDCHILD',
  PARENT_IN_LAW: 'PARENT_IN_LAW',
  CHILD_IN_LAW: 'CHILD_IN_LAW',
  OTHER_RELATIVE: 'OTHER_RELATIVE',
} as const;

export type PersonRelationshipPerspective =
  (typeof PersonRelationshipPerspective)[keyof typeof PersonRelationshipPerspective];

export const PersonRelationshipPerspectiveSchema = z.enum([
  PersonRelationshipPerspective.PARENT,
  PersonRelationshipPerspective.CHILD,
  PersonRelationshipPerspective.SIBLING,
  PersonRelationshipPerspective.GRANDPARENT,
  PersonRelationshipPerspective.GRANDCHILD,
  PersonRelationshipPerspective.PARENT_IN_LAW,
  PersonRelationshipPerspective.CHILD_IN_LAW,
  PersonRelationshipPerspective.OTHER_RELATIVE,
]);

export function formatPersonRelationshipLabel(
  relation: PersonRelationshipPerspective,
  gender: PersonGender | null,
): string {
  switch (relation) {
    case PersonRelationshipPerspective.PARENT:
      if (gender === PersonGender.FEMALE) return 'Mãe';
      if (gender === PersonGender.MALE) return 'Pai';
      return 'Pai / Mãe';
    case PersonRelationshipPerspective.CHILD:
      if (gender === PersonGender.FEMALE) return 'Filha';
      if (gender === PersonGender.MALE) return 'Filho';
      return 'Filho(a)';
    case PersonRelationshipPerspective.SIBLING:
      if (gender === PersonGender.FEMALE) return 'Irmã';
      if (gender === PersonGender.MALE) return 'Irmão';
      return 'Irmão(ã)';
    case PersonRelationshipPerspective.GRANDPARENT:
      if (gender === PersonGender.FEMALE) return 'Avó';
      if (gender === PersonGender.MALE) return 'Avô';
      return 'Avô / Avó';
    case PersonRelationshipPerspective.GRANDCHILD:
      if (gender === PersonGender.FEMALE) return 'Neta';
      if (gender === PersonGender.MALE) return 'Neto';
      return 'Neto(a)';
    case PersonRelationshipPerspective.PARENT_IN_LAW:
      if (gender === PersonGender.FEMALE) return 'Sogra';
      if (gender === PersonGender.MALE) return 'Sogro';
      return 'Sogro(a)';
    case PersonRelationshipPerspective.CHILD_IN_LAW:
      if (gender === PersonGender.FEMALE) return 'Nora';
      if (gender === PersonGender.MALE) return 'Genro';
      return 'Genro / Nora';
    case PersonRelationshipPerspective.OTHER_RELATIVE:
      return 'Outro parente';
  }
}

export function normalizeRelationshipPair(
  actorPersonId: string,
  relatedPersonId: string,
  relation: PersonRelationshipPerspective,
): { sourcePersonId: string; targetPersonId: string; type: PersonRelationshipType } {
  switch (relation) {
    case PersonRelationshipPerspective.PARENT:
      return {
        sourcePersonId: relatedPersonId,
        targetPersonId: actorPersonId,
        type: PersonRelationshipType.PARENT,
      };
    case PersonRelationshipPerspective.CHILD:
      return {
        sourcePersonId: actorPersonId,
        targetPersonId: relatedPersonId,
        type: PersonRelationshipType.PARENT,
      };
    case PersonRelationshipPerspective.GRANDPARENT:
      return {
        sourcePersonId: relatedPersonId,
        targetPersonId: actorPersonId,
        type: PersonRelationshipType.GRANDPARENT,
      };
    case PersonRelationshipPerspective.GRANDCHILD:
      return {
        sourcePersonId: actorPersonId,
        targetPersonId: relatedPersonId,
        type: PersonRelationshipType.GRANDPARENT,
      };
    case PersonRelationshipPerspective.PARENT_IN_LAW:
      return {
        sourcePersonId: relatedPersonId,
        targetPersonId: actorPersonId,
        type: PersonRelationshipType.PARENT_IN_LAW,
      };
    case PersonRelationshipPerspective.CHILD_IN_LAW:
      return {
        sourcePersonId: actorPersonId,
        targetPersonId: relatedPersonId,
        type: PersonRelationshipType.PARENT_IN_LAW,
      };
    case PersonRelationshipPerspective.SIBLING: {
      const [first, second] =
        actorPersonId < relatedPersonId
          ? [actorPersonId, relatedPersonId]
          : [relatedPersonId, actorPersonId];
      return {
        sourcePersonId: first,
        targetPersonId: second,
        type: PersonRelationshipType.SIBLING,
      };
    }
    case PersonRelationshipPerspective.OTHER_RELATIVE: {
      const [first, second] =
        actorPersonId < relatedPersonId
          ? [actorPersonId, relatedPersonId]
          : [relatedPersonId, actorPersonId];
      return {
        sourcePersonId: first,
        targetPersonId: second,
        type: PersonRelationshipType.OTHER_RELATIVE,
      };
    }
  }
}

export function resolveRelationshipPerspective(
  viewerPersonId: string,
  row: { sourcePersonId: string; targetPersonId: string; type: PersonRelationshipType },
): PersonRelationshipPerspective {
  const viewerIsSource = row.sourcePersonId === viewerPersonId;
  switch (row.type) {
    case PersonRelationshipType.PARENT:
      return viewerIsSource
        ? PersonRelationshipPerspective.CHILD
        : PersonRelationshipPerspective.PARENT;
    case PersonRelationshipType.GRANDPARENT:
      return viewerIsSource
        ? PersonRelationshipPerspective.GRANDCHILD
        : PersonRelationshipPerspective.GRANDPARENT;
    case PersonRelationshipType.PARENT_IN_LAW:
      return viewerIsSource
        ? PersonRelationshipPerspective.CHILD_IN_LAW
        : PersonRelationshipPerspective.PARENT_IN_LAW;
    case PersonRelationshipType.SIBLING:
      return PersonRelationshipPerspective.SIBLING;
    case PersonRelationshipType.OTHER_RELATIVE:
      return PersonRelationshipPerspective.OTHER_RELATIVE;
  }
}

export const BRAZILIAN_STATES = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

export type BrazilianState = (typeof BRAZILIAN_STATES)[number];

export const BrazilianStateSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toUpperCase() : value),
  z.enum(BRAZILIAN_STATES, { message: 'Informe uma UF brasileira válida.' }),
);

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

export const CalendarDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, 'Informe a data no formato AAAA-MM-DD.')
  .refine(isValidBirthCalendarDate, 'A data informada não existe no calendário.')
  .refine((value) => Number(value.slice(0, 4)) >= 1900, 'A data deve ser a partir de 1900.');

export const BirthDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, 'Informe a data de nascimento no formato AAAA-MM-DD.')
  .refine(isValidBirthCalendarDate, 'A data de nascimento informada não existe no calendário.')
  .refine(
    (value) => Number(value.slice(0, 4)) >= 1900,
    'A data de nascimento deve ser a partir de 1900.',
  );

export function formatBrazilianZipCode(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return value.trim();
}

export const ZipCodeSchema = z.preprocess(
  (value) => (typeof value === 'string' ? formatBrazilianZipCode(value) : value),
  z.string().max(12, 'O CEP deve ter no máximo 12 caracteres.'),
);

export function extractBirthMonth(birthDate: string | null): number | null {
  if (!birthDate || !isValidBirthCalendarDate(birthDate)) {
    return null;
  }
  const month = Number(birthDate.slice(5, 7));
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
}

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

function optionalNullableCalendarDate() {
  return z.preprocess(emptyToNull, CalendarDateSchema.nullable().optional());
}

function optionalNullableMaritalStatus() {
  return z.preprocess(
    (value) => (value === '' ? null : value),
    PersonMaritalStatusSchema.nullable().optional(),
  );
}

function optionalNullableZipCode() {
  return z.preprocess(emptyToNull, ZipCodeSchema.nullable().optional());
}

function optionalNullableBrazilianState() {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? null : value),
    BrazilianStateSchema.nullable().optional(),
  );
}

function validateBaptismConsistency(
  data: { isBaptized?: boolean | null; baptismDate?: string | null },
  ctx: z.RefinementCtx,
): void {
  if (data.isBaptized === false && data.baptismDate !== undefined && data.baptismDate !== null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['baptismDate'],
      message: 'A data de batismo deve estar vazia quando a pessoa não é batizada.',
    });
  }
}

function validateAffiliationMembershipConsistency(
  data: { affiliation?: PersonAffiliation; membershipStatus?: PersonMembershipStatus },
  ctx: z.RefinementCtx,
): void {
  if (data.affiliation === undefined || data.membershipStatus === undefined) {
    return;
  }
  const isConsistent =
    (data.affiliation === PersonAffiliation.VISITOR &&
      data.membershipStatus === PersonMembershipStatus.VISITOR) ||
    (data.affiliation === PersonAffiliation.CHURCH &&
      data.membershipStatus !== PersonMembershipStatus.VISITOR);
  if (!isConsistent) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['membershipStatus'],
      message: 'Situação na igreja incompatível com o vínculo informado.',
    });
  }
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

export const PersonAddressSchema = z.object({
  addressZipCode: z.string().max(12).nullable(),
  addressStreet: z.string().max(150).nullable(),
  addressNumber: z.string().max(20).nullable(),
  addressComplement: z.string().max(80).nullable(),
  addressNeighborhood: z.string().max(80).nullable(),
  addressCity: z.string().max(80).nullable(),
  addressState: BrazilianStateSchema.nullable(),
});

export type PersonAddressDto = z.infer<typeof PersonAddressSchema>;

export const PersonFamilySummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  role: FamilyMemberRoleSchema,
});

export type PersonFamilySummaryDto = z.infer<typeof PersonFamilySummarySchema>;

export const MyFamilyMemberSummarySchema = z.object({
  personId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  role: FamilyMemberRoleSchema,
});

export type MyFamilyMemberSummaryDto = z.infer<typeof MyFamilyMemberSummarySchema>;

export const MyFamilySummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
  myRole: FamilyMemberRoleSchema,
  members: z.array(MyFamilyMemberSummarySchema),
});

export type MyFamilySummaryDto = z.infer<typeof MyFamilySummarySchema>;

export const PersonDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  birthDate: BirthDateSchema.nullable(),
  affiliation: PersonAffiliationSchema,
  membershipStatus: PersonMembershipStatusSchema,
  maritalStatus: PersonMaritalStatusSchema.nullable(),
  isBaptized: z.boolean().nullable(),
  baptismDate: CalendarDateSchema.nullable(),
  joinedChurchAt: CalendarDateSchema.nullable(),
  addressZipCode: z.string().max(12).nullable(),
  addressStreet: z.string().max(150).nullable(),
  addressNumber: z.string().max(20).nullable(),
  addressComplement: z.string().max(80).nullable(),
  addressNeighborhood: z.string().max(80).nullable(),
  addressCity: z.string().max(80).nullable(),
  addressState: BrazilianStateSchema.nullable(),
  emergencyContactName: z.string().max(120).nullable(),
  emergencyContactPhone: z.string().max(30).nullable(),
  email: z.string().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  notes: z.string().max(1000).nullable(),
  isActive: z.boolean(),
  linkedUser: LinkedUserSummarySchema.nullable(),
  family: PersonFamilySummarySchema.nullable(),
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
  membershipStatus: PersonMembershipStatusSchema,
  maritalStatus: PersonMaritalStatusSchema.nullable(),
  isBaptized: z.boolean().nullable(),
  baptismDate: CalendarDateSchema.nullable(),
  joinedChurchAt: CalendarDateSchema.nullable(),
  addressZipCode: z.string().max(12).nullable(),
  addressStreet: z.string().max(150).nullable(),
  addressNumber: z.string().max(20).nullable(),
  addressComplement: z.string().max(80).nullable(),
  addressNeighborhood: z.string().max(80).nullable(),
  addressCity: z.string().max(80).nullable(),
  addressState: BrazilianStateSchema.nullable(),
  emergencyContactName: z.string().max(120).nullable(),
  emergencyContactPhone: z.string().max(30).nullable(),
  email: z.string().email().max(255).nullable(),
  phone: z.string().max(30).nullable(),
  isActive: z.boolean(),
  family: MyFamilySummarySchema.nullable(),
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

export const FamilyMemberDtoSchema = z.object({
  id: z.string().uuid(),
  familyId: z.string().uuid(),
  personId: z.string().uuid(),
  role: FamilyMemberRoleSchema,
  person: GuardianLinkPersonSummaryDtoSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type FamilyMemberDto = z.infer<typeof FamilyMemberDtoSchema>;

export const FamilyDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  name: z.string().min(1).max(120),
  notes: z.string().max(500).nullable(),
  members: z.array(FamilyMemberDtoSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type FamilyDto = z.infer<typeof FamilyDtoSchema>;

export const PaginatedFamiliesResponseSchema = createPaginatedResponseSchema(FamilyDtoSchema);

export type PaginatedFamiliesResponse = z.infer<typeof PaginatedFamiliesResponseSchema>;

export const RelationshipRelatedPersonSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
  gender: PersonGenderSchema.nullable(),
  isActive: z.boolean(),
});

export type RelationshipRelatedPersonDto = z.infer<typeof RelationshipRelatedPersonSchema>;

export const PersonRelationshipDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  relatedPerson: RelationshipRelatedPersonSchema,
  relation: PersonRelationshipPerspectiveSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type PersonRelationshipDto = z.infer<typeof PersonRelationshipDtoSchema>;

export const PersonRelationshipsResponseSchema = z.object({
  data: z.array(PersonRelationshipDtoSchema),
});

export type PersonRelationshipsResponseDto = z.infer<typeof PersonRelationshipsResponseSchema>;

export const RelationshipCandidateDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  displayName: z.string().max(60).nullable(),
});

export type RelationshipCandidateDto = z.infer<typeof RelationshipCandidateDtoSchema>;

export const RelationshipCandidatesResponseSchema = z.object({
  data: z.array(RelationshipCandidateDtoSchema),
});

export type RelationshipCandidatesResponseDto = z.infer<
  typeof RelationshipCandidatesResponseSchema
>;

export const RelationshipCandidatesQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .min(3, 'Digite pelo menos 3 caracteres para buscar.')
    .max(80, 'O termo de busca deve ter no máximo 80 caracteres.'),
});

export type RelationshipCandidatesQuery = z.infer<typeof RelationshipCandidatesQuerySchema>;

export const CreatePersonRelationshipSchema = z.object({
  relatedPersonId: z.string().uuid('Pessoa inválida.'),
  relation: PersonRelationshipPerspectiveSchema,
});

export type CreatePersonRelationshipInput = z.infer<typeof CreatePersonRelationshipSchema>;

export const PersonFamilyDetailResponseSchema = z.object({
  family: FamilyDtoSchema.nullable(),
  guardians: z.array(PersonGuardianDtoSchema),
  dependents: z.array(PersonGuardianDtoSchema),
  relationships: z.array(PersonRelationshipDtoSchema).default([]),
});

export type PersonFamilyDetailResponseDto = z.infer<typeof PersonFamilyDetailResponseSchema>;

export const PeopleOverviewCountsDtoSchema = z.object({
  totalActive: z.number().int().nonnegative(),
  members: z.number().int().nonnegative(),
  attendees: z.number().int().nonnegative(),
  visitors: z.number().int().nonnegative(),
  baptized: z.number().int().nonnegative(),
  familiesWithActiveMembers: z.number().int().nonnegative(),
  birthdaysThisMonth: z.number().int().nonnegative(),
});

export type PeopleOverviewCountsDto = z.infer<typeof PeopleOverviewCountsDtoSchema>;

export const CreatePersonSchema = z
  .object({
    fullName: fullNameSchema,
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    gender: optionalNullableGender(),
    birthDate: optionalNullableBirthDate(),
    affiliation: PersonAffiliationSchema.optional(),
    membershipStatus: PersonMembershipStatusSchema.optional(),
    maritalStatus: optionalNullableMaritalStatus(),
    isBaptized: z.boolean().nullable().optional(),
    baptismDate: optionalNullableCalendarDate(),
    joinedChurchAt: optionalNullableCalendarDate(),
    addressZipCode: optionalNullableZipCode(),
    addressStreet: optionalNullableTrimmedString(
      150,
      'O logradouro deve ter no máximo 150 caracteres.',
    ),
    addressNumber: optionalNullableTrimmedString(20, 'O número deve ter no máximo 20 caracteres.'),
    addressComplement: optionalNullableTrimmedString(
      80,
      'O complemento deve ter no máximo 80 caracteres.',
    ),
    addressNeighborhood: optionalNullableTrimmedString(
      80,
      'O bairro deve ter no máximo 80 caracteres.',
    ),
    addressCity: optionalNullableTrimmedString(80, 'A cidade deve ter no máximo 80 caracteres.'),
    addressState: optionalNullableBrazilianState(),
    emergencyContactName: optionalNullableTrimmedString(
      120,
      'O nome do contato de emergência deve ter no máximo 120 caracteres.',
    ),
    emergencyContactPhone: optionalNullableTrimmedString(
      30,
      'O telefone de emergência deve ter no máximo 30 caracteres.',
    ),
    email: optionalNullableEmail(),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    notes: optionalNullableTrimmedString(
      1000,
      'As observações devem ter no máximo 1000 caracteres.',
    ),
    userId: optionalNullableUuid(),
  })
  .superRefine((data, ctx) => {
    validateBaptismConsistency(data, ctx);
    validateAffiliationMembershipConsistency(data, ctx);
  });

export type CreatePersonInput = z.infer<typeof CreatePersonSchema>;

export const UpdatePersonSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    gender: optionalNullableGender(),
    birthDate: optionalNullableBirthDate(),
    affiliation: PersonAffiliationSchema.optional(),
    membershipStatus: PersonMembershipStatusSchema.optional(),
    maritalStatus: optionalNullableMaritalStatus(),
    isBaptized: z.boolean().nullable().optional(),
    baptismDate: optionalNullableCalendarDate(),
    joinedChurchAt: optionalNullableCalendarDate(),
    addressZipCode: optionalNullableZipCode(),
    addressStreet: optionalNullableTrimmedString(
      150,
      'O logradouro deve ter no máximo 150 caracteres.',
    ),
    addressNumber: optionalNullableTrimmedString(20, 'O número deve ter no máximo 20 caracteres.'),
    addressComplement: optionalNullableTrimmedString(
      80,
      'O complemento deve ter no máximo 80 caracteres.',
    ),
    addressNeighborhood: optionalNullableTrimmedString(
      80,
      'O bairro deve ter no máximo 80 caracteres.',
    ),
    addressCity: optionalNullableTrimmedString(80, 'A cidade deve ter no máximo 80 caracteres.'),
    addressState: optionalNullableBrazilianState(),
    emergencyContactName: optionalNullableTrimmedString(
      120,
      'O nome do contato de emergência deve ter no máximo 120 caracteres.',
    ),
    emergencyContactPhone: optionalNullableTrimmedString(
      30,
      'O telefone de emergência deve ter no máximo 30 caracteres.',
    ),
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
      data.membershipStatus !== undefined ||
      data.maritalStatus !== undefined ||
      data.isBaptized !== undefined ||
      data.baptismDate !== undefined ||
      data.joinedChurchAt !== undefined ||
      data.addressZipCode !== undefined ||
      data.addressStreet !== undefined ||
      data.addressNumber !== undefined ||
      data.addressComplement !== undefined ||
      data.addressNeighborhood !== undefined ||
      data.addressCity !== undefined ||
      data.addressState !== undefined ||
      data.emergencyContactName !== undefined ||
      data.emergencyContactPhone !== undefined ||
      data.email !== undefined ||
      data.phone !== undefined ||
      data.notes !== undefined ||
      data.isActive !== undefined ||
      data.userId !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  )
  .superRefine((data, ctx) => {
    validateBaptismConsistency(data, ctx);
    validateAffiliationMembershipConsistency(data, ctx);
  });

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

export const CreateMyPersonProfileSchema = z
  .object({
    fullName: fullNameSchema,
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    gender: optionalNullableGender(),
    birthDate: optionalNullableBirthDate(),
    maritalStatus: optionalNullableMaritalStatus(),
    isBaptized: z.boolean().nullable().optional(),
    baptismDate: optionalNullableCalendarDate(),
    addressZipCode: optionalNullableZipCode(),
    addressStreet: optionalNullableTrimmedString(
      150,
      'O logradouro deve ter no máximo 150 caracteres.',
    ),
    addressNumber: optionalNullableTrimmedString(20, 'O número deve ter no máximo 20 caracteres.'),
    addressComplement: optionalNullableTrimmedString(
      80,
      'O complemento deve ter no máximo 80 caracteres.',
    ),
    addressNeighborhood: optionalNullableTrimmedString(
      80,
      'O bairro deve ter no máximo 80 caracteres.',
    ),
    addressCity: optionalNullableTrimmedString(80, 'A cidade deve ter no máximo 80 caracteres.'),
    addressState: optionalNullableBrazilianState(),
    emergencyContactName: optionalNullableTrimmedString(
      120,
      'O nome do contato de emergência deve ter no máximo 120 caracteres.',
    ),
    emergencyContactPhone: optionalNullableTrimmedString(
      30,
      'O telefone de emergência deve ter no máximo 30 caracteres.',
    ),
  })
  .superRefine(validateBaptismConsistency);

export type CreateMyPersonProfileInput = z.infer<typeof CreateMyPersonProfileSchema>;

export const UpdateMyPersonProfileSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    displayName: optionalNullableTrimmedString(60, 'O apelido deve ter no máximo 60 caracteres.'),
    phone: optionalNullableTrimmedString(30, 'O telefone deve ter no máximo 30 caracteres.'),
    gender: optionalNullableGender(),
    birthDate: optionalNullableBirthDate(),
    maritalStatus: optionalNullableMaritalStatus(),
    isBaptized: z.boolean().nullable().optional(),
    baptismDate: optionalNullableCalendarDate(),
    addressZipCode: optionalNullableZipCode(),
    addressStreet: optionalNullableTrimmedString(
      150,
      'O logradouro deve ter no máximo 150 caracteres.',
    ),
    addressNumber: optionalNullableTrimmedString(20, 'O número deve ter no máximo 20 caracteres.'),
    addressComplement: optionalNullableTrimmedString(
      80,
      'O complemento deve ter no máximo 80 caracteres.',
    ),
    addressNeighborhood: optionalNullableTrimmedString(
      80,
      'O bairro deve ter no máximo 80 caracteres.',
    ),
    addressCity: optionalNullableTrimmedString(80, 'A cidade deve ter no máximo 80 caracteres.'),
    addressState: optionalNullableBrazilianState(),
    emergencyContactName: optionalNullableTrimmedString(
      120,
      'O nome do contato de emergência deve ter no máximo 120 caracteres.',
    ),
    emergencyContactPhone: optionalNullableTrimmedString(
      30,
      'O telefone de emergência deve ter no máximo 30 caracteres.',
    ),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.displayName !== undefined ||
      data.phone !== undefined ||
      data.gender !== undefined ||
      data.birthDate !== undefined ||
      data.maritalStatus !== undefined ||
      data.isBaptized !== undefined ||
      data.baptismDate !== undefined ||
      data.addressZipCode !== undefined ||
      data.addressStreet !== undefined ||
      data.addressNumber !== undefined ||
      data.addressComplement !== undefined ||
      data.addressNeighborhood !== undefined ||
      data.addressCity !== undefined ||
      data.addressState !== undefined ||
      data.emergencyContactName !== undefined ||
      data.emergencyContactPhone !== undefined,
    {
      message: 'Informe ao menos um campo para atualizar.',
    },
  )
  .superRefine(validateBaptismConsistency);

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

const familyNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome da família deve ter pelo menos 2 caracteres.')
  .max(120, 'O nome da família deve ter no máximo 120 caracteres.');

export const AddFamilyMemberSchema = z.object({
  personId: z.string().uuid('Pessoa inválida.'),
  role: FamilyMemberRoleSchema.optional(),
});

export type AddFamilyMemberInput = z.infer<typeof AddFamilyMemberSchema>;

export const UpdateFamilyMemberSchema = z.object({
  role: FamilyMemberRoleSchema,
});

export type UpdateFamilyMemberInput = z.infer<typeof UpdateFamilyMemberSchema>;

export const CreateFamilySchema = z.object({
  name: familyNameSchema,
  notes: optionalNullableTrimmedString(500, 'As observações devem ter no máximo 500 caracteres.'),
  members: z.array(AddFamilyMemberSchema).max(30).optional(),
});

export type CreateFamilyInput = z.infer<typeof CreateFamilySchema>;

export const UpdateFamilySchema = z
  .object({
    name: familyNameSchema.optional(),
    notes: optionalNullableTrimmedString(500, 'As observações devem ter no máximo 500 caracteres.'),
  })
  .refine((data) => data.name !== undefined || data.notes !== undefined, {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type UpdateFamilyInput = z.infer<typeof UpdateFamilySchema>;

export const ListFamiliesQuerySchema = PaginationQuerySchema.extend({
  search: optionalQuerySearch(),
});

export type ListFamiliesQuery = z.infer<typeof ListFamiliesQuerySchema>;

function optionalQueryBirthMonth() {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string' && /^\d{1,2}$/.test(value.trim())) {
      return Number(value.trim());
    }
    return value;
  }, z.number().int().min(1, 'Informe um mês entre 1 e 12.').max(12, 'Informe um mês entre 1 e 12.').optional());
}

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
  membershipStatus: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    PersonMembershipStatusSchema.optional(),
  ),
  maritalStatus: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    PersonMaritalStatusSchema.optional(),
  ),
  isBaptized: optionalQueryBoolean(),
  birthMonth: optionalQueryBirthMonth(),
  hasFamily: optionalQueryBoolean(),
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

// --- Family Self-Service, Invitations & Dependent Link Requests (BL-014) ---

export const FamilyInvitationKind = {
  FAMILY_MEMBER: 'FAMILY_MEMBER',
  EXTERNAL_GUARDIAN: 'EXTERNAL_GUARDIAN',
} as const;

export type FamilyInvitationKind = (typeof FamilyInvitationKind)[keyof typeof FamilyInvitationKind];

export const FamilyInvitationKindSchema = z.enum([
  FamilyInvitationKind.FAMILY_MEMBER,
  FamilyInvitationKind.EXTERNAL_GUARDIAN,
]);

export const FamilyInvitationStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
} as const;

export type FamilyInvitationStatus =
  (typeof FamilyInvitationStatus)[keyof typeof FamilyInvitationStatus];

export const FamilyInvitationStatusSchema = z.enum([
  FamilyInvitationStatus.PENDING,
  FamilyInvitationStatus.ACCEPTED,
  FamilyInvitationStatus.DECLINED,
  FamilyInvitationStatus.CANCELLED,
  FamilyInvitationStatus.EXPIRED,
]);

export const DependentLinkRequestStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;

export type DependentLinkRequestStatus =
  (typeof DependentLinkRequestStatus)[keyof typeof DependentLinkRequestStatus];

export const DependentLinkRequestStatusSchema = z.enum([
  DependentLinkRequestStatus.PENDING,
  DependentLinkRequestStatus.APPROVED,
  DependentLinkRequestStatus.REJECTED,
  DependentLinkRequestStatus.CANCELLED,
]);

export const InvitableFamilyMemberRoleSchema = z.enum([
  FamilyMemberRole.SPOUSE,
  FamilyMemberRole.RESPONSIBLE,
  FamilyMemberRole.OTHER,
]);

export type InvitableFamilyMemberRole = z.infer<typeof InvitableFamilyMemberRoleSchema>;

export const SelfCreateFamilyRoleSchema = z.enum([
  FamilyMemberRole.SPOUSE,
  FamilyMemberRole.RESPONSIBLE,
]);

export type SelfCreateFamilyRole = z.infer<typeof SelfCreateFamilyRoleSchema>;

export function normalizeFamilyInviteCode(raw: string): string {
  return raw
    .replace(/[\s-]+/g, '')
    .trim()
    .toUpperCase();
}

export const InviteCodeSchema = z
  .string()
  .transform(normalizeFamilyInviteCode)
  .pipe(
    z
      .string()
      .min(6, 'Informe um código de convite com pelo menos 6 caracteres.')
      .max(16, 'O código de convite deve ter no máximo 16 caracteres.')
      .regex(/^[A-Z0-9]+$/, 'O código de convite deve conter apenas letras e números.'),
  );

export function buildDefaultFamilyName(fullName: string): string {
  const tokens = fullName.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  if (tokens.length === 0) {
    return 'Minha Família';
  }
  const candidate =
    tokens.length >= 2 ? `Família ${tokens[tokens.length - 1]}` : `Família de ${tokens[0]}`;
  return candidate.slice(0, 120);
}

export const CreateMyFamilySchema = z.object({
  name: familyNameSchema.optional(),
  role: SelfCreateFamilyRoleSchema.optional(),
});

export type CreateMyFamilyInput = z.infer<typeof CreateMyFamilySchema>;

export const UpdateMyFamilySchema = z.object({
  name: familyNameSchema,
});

export type UpdateMyFamilyInput = z.infer<typeof UpdateMyFamilySchema>;

export const FamilyInviteCandidatesQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .min(3, 'Digite pelo menos 3 letras para buscar.')
    .max(120, 'O termo de busca deve ter no máximo 120 caracteres.'),
  scope: z.enum(['family', 'guardian']).optional(),
});

export type FamilyInviteCandidatesQuery = z.infer<typeof FamilyInviteCandidatesQuerySchema>;

export const FamilyInviteCandidateDtoSchema = RelationshipCandidateDtoSchema;
export type FamilyInviteCandidateDto = RelationshipCandidateDto;

const CreateFamilyMemberInvitationSchema = z.object({
  kind: z.literal(FamilyInvitationKind.FAMILY_MEMBER),
  familyRole: InvitableFamilyMemberRoleSchema,
  inviteePersonId: z.string().uuid('Pessoa inválida.').optional(),
  generateCode: z.boolean().optional(),
});

const CreateExternalGuardianInvitationSchema = z.object({
  kind: z.literal(FamilyInvitationKind.EXTERNAL_GUARDIAN),
  dependentPersonId: z.string().uuid('Dependente inválido.'),
  guardianRelationship: GuardianRelationshipSchema,
  canPickup: z.boolean().optional(),
  inviteePersonId: z.string().uuid('Pessoa inválida.').optional(),
  generateCode: z.boolean().optional(),
});

export const CreateFamilyInvitationSchema = z
  .discriminatedUnion('kind', [
    CreateFamilyMemberInvitationSchema,
    CreateExternalGuardianInvitationSchema,
  ])
  .refine((data) => Boolean(data.inviteePersonId) !== Boolean(data.generateCode), {
    message: 'Escolha uma pessoa para convidar ou gere um código compartilhável.',
  });

export type CreateFamilyInvitationInput = z.infer<typeof CreateFamilyInvitationSchema>;

export const CreateMyDependentLinkRequestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'O nome completo deve ter pelo menos 2 caracteres.')
    .max(120, 'O nome completo deve ter no máximo 120 caracteres.'),
  birthDate: BirthDateSchema,
  relationship: GuardianRelationshipSchema.optional(),
});

export type CreateMyDependentLinkRequestInput = z.infer<typeof CreateMyDependentLinkRequestSchema>;

export const ApproveMyDependentLinkRequestSchema = z.object({
  alsoAddToMyFamily: z.boolean().optional(),
  familyRole: InvitableFamilyMemberRoleSchema.optional(),
});

export type ApproveMyDependentLinkRequestInput = z.infer<
  typeof ApproveMyDependentLinkRequestSchema
>;

export const FamilyInvitationDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  kind: FamilyInvitationKindSchema,
  status: FamilyInvitationStatusSchema,
  familyId: z.string().uuid().nullable(),
  familyName: z.string().max(120).nullable(),
  familyRole: FamilyMemberRoleSchema.nullable(),
  dependentPersonId: z.string().uuid().nullable(),
  dependentName: z.string().max(120).nullable(),
  guardianRelationship: GuardianRelationshipSchema.nullable(),
  canPickup: z.boolean(),
  code: z.string().max(16).nullable(),
  inviter: RelationshipCandidateDtoSchema,
  invitee: RelationshipCandidateDtoSchema.nullable(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});

export type FamilyInvitationDto = z.infer<typeof FamilyInvitationDtoSchema>;

export const FamilyInvitationCodePreviewDtoSchema = z.object({
  id: z.string().uuid(),
  kind: FamilyInvitationKindSchema,
  familyName: z.string().max(120).nullable(),
  familyRole: FamilyMemberRoleSchema.nullable(),
  dependentName: z.string().max(120).nullable(),
  guardianRelationship: GuardianRelationshipSchema.nullable(),
  canPickup: z.boolean(),
  inviterName: z.string().min(2).max(120),
  expiresAt: z.string().datetime(),
  willMergeSoloFamily: z.boolean(),
  soloFamilyChildrenCount: z.number().int().min(0),
  blockedByExistingFamilyWithOtherAdult: z.boolean(),
});

export type FamilyInvitationCodePreviewDto = z.infer<typeof FamilyInvitationCodePreviewDtoSchema>;

export const AcceptFamilyInvitationResponseDtoSchema = z.object({
  invitation: FamilyInvitationDtoSchema,
  family: MyFamilySummarySchema.nullable(),
  mergedFromPreviousFamily: z.boolean(),
});

export type AcceptFamilyInvitationResponseDto = z.infer<
  typeof AcceptFamilyInvitationResponseDtoSchema
>;

export const DependentLinkRequestDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  dependentPersonId: z.string().uuid(),
  dependentFullName: z.string().min(2).max(120),
  dependentDisplayName: z.string().max(60).nullable(),
  dependentBirthDate: BirthDateSchema.nullable(),
  requesterPersonId: z.string().uuid(),
  requesterFullName: z.string().min(2).max(120),
  requesterDisplayName: z.string().max(60).nullable(),
  relationship: GuardianRelationshipSchema,
  status: DependentLinkRequestStatusSchema,
  hasAccountGuardian: z.boolean(),
  createdAt: z.string().datetime(),
});

export type DependentLinkRequestDto = z.infer<typeof DependentLinkRequestDtoSchema>;

export const MySentDependentLinkRequestDtoSchema = z.object({
  id: z.string().uuid(),
  requestedChildName: z.string().min(2).max(120),
  relationship: GuardianRelationshipSchema,
  status: DependentLinkRequestStatusSchema,
  createdAt: z.string().datetime(),
});

export type MySentDependentLinkRequestDto = z.infer<typeof MySentDependentLinkRequestDtoSchema>;

export const CreateDependentLinkRequestResponseDtoSchema = z.object({
  createdCount: z.number().int().min(0),
  message: z.string(),
});

export type CreateDependentLinkRequestResponseDto = z.infer<
  typeof CreateDependentLinkRequestResponseDtoSchema
>;

export const ApproveDependentLinkRequestResponseDtoSchema = z.object({
  request: DependentLinkRequestDtoSchema,
  guardianLink: PersonGuardianDtoSchema,
  addedToFamily: z.boolean(),
  familyMergeSkippedReason: z.string().nullable(),
});

export type ApproveDependentLinkRequestResponseDto = z.infer<
  typeof ApproveDependentLinkRequestResponseDtoSchema
>;

export const MyFamilyWithRoleSchema = MyFamilySummarySchema.extend({
  myRole: FamilyMemberRoleSchema,
});

export type MyFamilyWithRoleDto = z.infer<typeof MyFamilyWithRoleSchema>;

export const MyFamilyHubResponseDtoSchema = z.object({
  family: MyFamilyWithRoleSchema.nullable(),
  pendingInvitationsReceived: z.array(FamilyInvitationDtoSchema),
  pendingInvitationsSent: z.array(FamilyInvitationDtoSchema),
  pendingLinkRequestsReceived: z.array(DependentLinkRequestDtoSchema),
  pendingLinkRequestsSent: z.array(MySentDependentLinkRequestDtoSchema),
});

export type MyFamilyHubResponseDto = z.infer<typeof MyFamilyHubResponseDtoSchema>;

export const PendingDependentLinkRequestsResponseDtoSchema = z.object({
  data: z.array(DependentLinkRequestDtoSchema),
});

export type PendingDependentLinkRequestsResponseDto = z.infer<
  typeof PendingDependentLinkRequestsResponseDtoSchema
>;

// --- People Merge ---

export const PersonMergeSide = {
  TARGET: 'TARGET',
  SOURCE: 'SOURCE',
} as const;

export type PersonMergeSide = (typeof PersonMergeSide)[keyof typeof PersonMergeSide];

export const PersonMergeSideSchema = z.enum([PersonMergeSide.TARGET, PersonMergeSide.SOURCE]);

export const PersonMergeNotesChoice = {
  TARGET: 'TARGET',
  SOURCE: 'SOURCE',
  COMBINE: 'COMBINE',
} as const;

export type PersonMergeNotesChoice =
  (typeof PersonMergeNotesChoice)[keyof typeof PersonMergeNotesChoice];

export const PersonMergeNotesChoiceSchema = z.enum([
  PersonMergeNotesChoice.TARGET,
  PersonMergeNotesChoice.SOURCE,
  PersonMergeNotesChoice.COMBINE,
]);

export const PersonMergeConflictField = {
  FULL_NAME: 'fullName',
  DISPLAY_NAME: 'displayName',
  GENDER: 'gender',
  BIRTH_DATE: 'birthDate',
  MEMBERSHIP_STATUS: 'membershipStatus',
  MARITAL_STATUS: 'maritalStatus',
  BAPTISM: 'baptism',
  JOINED_CHURCH_AT: 'joinedChurchAt',
  ADDRESS: 'address',
  EMERGENCY_CONTACT: 'emergencyContact',
  EMAIL: 'email',
  PHONE: 'phone',
  NOTES: 'notes',
  IS_ACTIVE: 'isActive',
} as const;

export type PersonMergeConflictField =
  (typeof PersonMergeConflictField)[keyof typeof PersonMergeConflictField];

export const PersonMergeConflictFieldSchema = z.enum([
  PersonMergeConflictField.FULL_NAME,
  PersonMergeConflictField.DISPLAY_NAME,
  PersonMergeConflictField.GENDER,
  PersonMergeConflictField.BIRTH_DATE,
  PersonMergeConflictField.MEMBERSHIP_STATUS,
  PersonMergeConflictField.MARITAL_STATUS,
  PersonMergeConflictField.BAPTISM,
  PersonMergeConflictField.JOINED_CHURCH_AT,
  PersonMergeConflictField.ADDRESS,
  PersonMergeConflictField.EMERGENCY_CONTACT,
  PersonMergeConflictField.EMAIL,
  PersonMergeConflictField.PHONE,
  PersonMergeConflictField.NOTES,
  PersonMergeConflictField.IS_ACTIVE,
]);

export const PersonMergePreviewQuerySchema = z
  .object({
    targetPersonId: z.string().uuid('Identificador do cadastro mantido inválido.'),
    sourcePersonId: z.string().uuid('Identificador do cadastro duplicado inválido.'),
  })
  .refine((data) => data.targetPersonId !== data.sourcePersonId, {
    message: 'Selecione duas pessoas diferentes para mesclar.',
    path: ['sourcePersonId'],
  });

export type PersonMergePreviewQuery = z.infer<typeof PersonMergePreviewQuerySchema>;

export const PersonMergeFieldConflictDtoSchema = z.object({
  field: PersonMergeConflictFieldSchema,
  label: z.string(),
  targetValue: z.string(),
  sourceValue: z.string(),
  defaultChoice: PersonMergeNotesChoiceSchema,
  supportsCombine: z.boolean(),
});

export type PersonMergeFieldConflictDto = z.infer<typeof PersonMergeFieldConflictDtoSchema>;

export const PersonMergeAutoFillDtoSchema = z.object({
  field: PersonMergeConflictFieldSchema,
  label: z.string(),
  value: z.string(),
});

export type PersonMergeAutoFillDto = z.infer<typeof PersonMergeAutoFillDtoSchema>;

export const PersonMergeAccountSummaryDtoSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  role: ChurchRoleSchema,
  isActive: z.boolean(),
  hasLoggedIn: z.boolean(),
  isPreRegistration: z.boolean(),
  canDiscard: z.boolean(),
  discardBlockedReason: z.string().nullable(),
});

export type PersonMergeAccountSummaryDto = z.infer<typeof PersonMergeAccountSummaryDtoSchema>;

export const PersonMergeAccountConflictDtoSchema = z.object({
  requiresChoice: z.boolean(),
  targetAccount: PersonMergeAccountSummaryDtoSchema.nullable(),
  sourceAccount: PersonMergeAccountSummaryDtoSchema.nullable(),
  defaultKeep: PersonMergeSideSchema.nullable(),
});

export type PersonMergeAccountConflictDto = z.infer<typeof PersonMergeAccountConflictDtoSchema>;

export const PersonMergeFamilyMemberSummaryDtoSchema = z.object({
  personId: z.string().uuid(),
  fullName: z.string(),
  role: FamilyMemberRoleSchema,
});

export type PersonMergeFamilyMemberSummaryDto = z.infer<
  typeof PersonMergeFamilyMemberSummaryDtoSchema
>;

export const PersonMergeFamilySummaryDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  role: FamilyMemberRoleSchema,
  members: z.array(PersonMergeFamilyMemberSummaryDtoSchema),
});

export type PersonMergeFamilySummaryDto = z.infer<typeof PersonMergeFamilySummaryDtoSchema>;

export const PersonMergeFamilyConflictDtoSchema = z.object({
  requiresChoice: z.boolean(),
  sameFamily: z.boolean(),
  targetFamily: PersonMergeFamilySummaryDtoSchema.nullable(),
  sourceFamily: PersonMergeFamilySummaryDtoSchema.nullable(),
  defaultKeep: PersonMergeSideSchema.nullable(),
});

export type PersonMergeFamilyConflictDto = z.infer<typeof PersonMergeFamilyConflictDtoSchema>;

export const PersonMergeTransferSummaryDtoSchema = z.object({
  resultingWorshipRole: z.string().nullable(),
  worshipTransferredFromSource: z.boolean(),
  worshipMergedBoth: z.boolean(),
  worshipAssignmentsFromSource: z.number().int().min(0),
  worshipSkillsFromSource: z.number().int().min(0),
  resultingKidsRole: z.string().nullable(),
  kidsTransferredFromSource: z.boolean(),
  kidsMergedBoth: z.boolean(),
  kidsRotationFromSource: z.number().int().min(0),
  kidsCheckinsFromSource: z.number().int().min(0),
  hasKidsChildProfileFromSource: z.boolean(),
  guardianLinksFromSource: z.number().int().min(0),
  relationshipsFromSource: z.number().int().min(0),
});

export type PersonMergeTransferSummaryDto = z.infer<typeof PersonMergeTransferSummaryDtoSchema>;

export const PersonMergePreviewResponseDtoSchema = z.object({
  target: PersonDtoSchema,
  source: PersonDtoSchema,
  fieldConflicts: z.array(PersonMergeFieldConflictDtoSchema),
  autoFilledFields: z.array(PersonMergeAutoFillDtoSchema),
  accountConflict: PersonMergeAccountConflictDtoSchema,
  familyConflict: PersonMergeFamilyConflictDtoSchema,
  transferSummary: PersonMergeTransferSummaryDtoSchema,
});

export type PersonMergePreviewResponseDto = z.infer<typeof PersonMergePreviewResponseDtoSchema>;

export const MergePeopleFieldChoicesSchema = z.object({
  fullName: PersonMergeSideSchema.optional(),
  displayName: PersonMergeSideSchema.optional(),
  gender: PersonMergeSideSchema.optional(),
  birthDate: PersonMergeSideSchema.optional(),
  membershipStatus: PersonMergeSideSchema.optional(),
  maritalStatus: PersonMergeSideSchema.optional(),
  baptism: PersonMergeSideSchema.optional(),
  joinedChurchAt: PersonMergeSideSchema.optional(),
  address: PersonMergeSideSchema.optional(),
  emergencyContact: PersonMergeSideSchema.optional(),
  email: PersonMergeSideSchema.optional(),
  phone: PersonMergeSideSchema.optional(),
  notes: PersonMergeNotesChoiceSchema.optional(),
  isActive: PersonMergeSideSchema.optional(),
});

export type MergePeopleFieldChoices = z.infer<typeof MergePeopleFieldChoicesSchema>;

export const MergePeopleInputSchema = z
  .object({
    targetPersonId: z.string().uuid('Identificador do cadastro mantido inválido.'),
    sourcePersonId: z.string().uuid('Identificador do cadastro duplicado inválido.'),
    fieldChoices: MergePeopleFieldChoicesSchema.default({}),
    accountChoice: PersonMergeSideSchema.optional(),
    familyChoice: PersonMergeSideSchema.optional(),
  })
  .refine((data) => data.targetPersonId !== data.sourcePersonId, {
    message: 'Selecione duas pessoas diferentes para mesclar.',
    path: ['sourcePersonId'],
  });

export type MergePeopleInput = z.infer<typeof MergePeopleInputSchema>;

export const MergePeopleDiscardedAccountAction = {
  NONE: 'NONE',
  CANCELLED_PRE_REGISTRATION: 'CANCELLED_PRE_REGISTRATION',
  DEACTIVATED: 'DEACTIVATED',
} as const;

export type MergePeopleDiscardedAccountAction =
  (typeof MergePeopleDiscardedAccountAction)[keyof typeof MergePeopleDiscardedAccountAction];

export const MergePeopleDiscardedAccountActionSchema = z.enum([
  MergePeopleDiscardedAccountAction.NONE,
  MergePeopleDiscardedAccountAction.CANCELLED_PRE_REGISTRATION,
  MergePeopleDiscardedAccountAction.DEACTIVATED,
]);

export const MergePeopleResponseDtoSchema = z.object({
  person: PersonDtoSchema,
  mergedSourcePersonId: z.string().uuid(),
  mergedSourceFullName: z.string(),
  discardedAccountAction: MergePeopleDiscardedAccountActionSchema,
  discardedAccountEmail: z.string().email().nullable(),
});

export type MergePeopleResponseDto = z.infer<typeof MergePeopleResponseDtoSchema>;
