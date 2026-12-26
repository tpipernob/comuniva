import {
  BRAZILIAN_STATES,
  ChurchRole,
  FamilyMemberRole,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
  PersonRelationshipPerspective,
  calculateAgeInYears,
  formatPersonRelationshipLabel,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export { BRAZILIAN_STATES, formatPersonRelationshipLabel };

export const PERSON_RELATIONSHIP_PERSPECTIVE_OPTIONS: ReadonlyArray<{
  value: PersonRelationshipPerspective;
  label: string;
}> = [
  { value: PersonRelationshipPerspective.PARENT, label: 'Pai / Mãe' },
  { value: PersonRelationshipPerspective.CHILD, label: 'Filho(a)' },
  { value: PersonRelationshipPerspective.SIBLING, label: 'Irmão(ã)' },
  { value: PersonRelationshipPerspective.GRANDPARENT, label: 'Avô / Avó' },
  { value: PersonRelationshipPerspective.GRANDCHILD, label: 'Neto(a)' },
  { value: PersonRelationshipPerspective.PARENT_IN_LAW, label: 'Sogro(a)' },
  { value: PersonRelationshipPerspective.CHILD_IN_LAW, label: 'Genro / Nora' },
  { value: PersonRelationshipPerspective.OTHER_RELATIVE, label: 'Outro parente' },
];

export const PERSON_GENDER_LABELS: Record<PersonGender, string> = {
  [PersonGender.MALE]: 'Masculino',
  [PersonGender.FEMALE]: 'Feminino',
};

export const PERSON_AFFILIATION_LABELS: Record<PersonAffiliation, string> = {
  [PersonAffiliation.CHURCH]: 'Da igreja',
  [PersonAffiliation.VISITOR]: 'Visitante',
};

export const PERSON_MEMBERSHIP_STATUS_LABELS: Record<PersonMembershipStatus, string> = {
  [PersonMembershipStatus.MEMBER]: 'Membro',
  [PersonMembershipStatus.ATTENDEE]: 'Congregado',
  [PersonMembershipStatus.VISITOR]: 'Visitante',
};

export const PERSON_MARITAL_STATUS_LABELS: Record<PersonMaritalStatus, string> = {
  [PersonMaritalStatus.SINGLE]: 'Solteiro(a)',
  [PersonMaritalStatus.MARRIED]: 'Casado(a)',
  [PersonMaritalStatus.WIDOWED]: 'Viúvo(a)',
  [PersonMaritalStatus.DIVORCED]: 'Divorciado(a)',
};

export const FAMILY_MEMBER_ROLE_LABELS: Record<FamilyMemberRole, string> = {
  [FamilyMemberRole.SPOUSE]: 'Cônjuge',
  [FamilyMemberRole.RESPONSIBLE]: 'Responsável',
  [FamilyMemberRole.CHILD]: 'Filho(a)',
  [FamilyMemberRole.OTHER]: 'Outro familiar',
};

export const MONTH_LABELS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
];

export const GUARDIAN_RELATIONSHIP_LABELS: Record<GuardianRelationship, string> = {
  [GuardianRelationship.PARENT]: 'Pai / Mãe',
  [GuardianRelationship.GRANDPARENT]: 'Avô / Avó',
  [GuardianRelationship.RELATIVE]: 'Familiar',
  [GuardianRelationship.AUTHORIZED]: 'Autorizado(a)',
  [GuardianRelationship.OTHER]: 'Outro',
};

export function formatGenderLabel(gender: PersonGender | null): string {
  return gender ? PERSON_GENDER_LABELS[gender] : 'Não informado';
}

export function formatAffiliationLabel(affiliation: PersonAffiliation): string {
  return PERSON_AFFILIATION_LABELS[affiliation];
}

export function formatMembershipStatusLabel(status: PersonMembershipStatus): string {
  return PERSON_MEMBERSHIP_STATUS_LABELS[status];
}

export function formatMaritalStatusLabel(status: PersonMaritalStatus | null): string {
  return status ? PERSON_MARITAL_STATUS_LABELS[status] : 'Não informado';
}

export function formatFamilyMemberRoleLabel(role: FamilyMemberRole): string {
  return FAMILY_MEMBER_ROLE_LABELS[role];
}

export function formatRelationshipLabel(relationship: GuardianRelationship): string {
  return GUARDIAN_RELATIONSHIP_LABELS[relationship];
}

export function formatBirthDatePtBr(birthDate: string): string {
  const [year, month, day] = birthDate.split('-');
  if (!year || !month || !day) {
    return birthDate;
  }
  return `${day}/${month}/${year}`;
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatAgeLabel(
  birthDate: string | null,
  referenceDate: string = getTodayIsoLocal(),
): string | null {
  if (!birthDate) {
    return null;
  }
  const age = calculateAgeInYears(birthDate, referenceDate);
  if (age === 0) {
    return '< 1 ano';
  }
  if (age === 1) {
    return '1 ano';
  }
  return `${age} anos`;
}

export function canManagePeople(role: ChurchRole | null): boolean {
  return role === ChurchRole.ADMIN || role === ChurchRole.LEADER;
}

export function getConflictReason(error: unknown): string | null {
  if (
    error instanceof ApiClientError &&
    error.details !== null &&
    typeof error.details === 'object' &&
    'reason' in error.details &&
    typeof (error.details as { reason?: unknown }).reason === 'string'
  ) {
    return (error.details as { reason: string }).reason;
  }
  return null;
}

export function getPeopleErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
