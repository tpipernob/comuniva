import {
  ChurchRole,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  calculateAgeInYears,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const PERSON_GENDER_LABELS: Record<PersonGender, string> = {
  [PersonGender.MALE]: 'Masculino',
  [PersonGender.FEMALE]: 'Feminino',
};

export const PERSON_AFFILIATION_LABELS: Record<PersonAffiliation, string> = {
  [PersonAffiliation.CHURCH]: 'Da igreja',
  [PersonAffiliation.VISITOR]: 'Visitante',
};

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
