import { ChurchRole, PersonGender } from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const PERSON_GENDER_LABELS: Record<PersonGender, string> = {
  [PersonGender.MALE]: 'Masculino',
  [PersonGender.FEMALE]: 'Feminino',
};

export function formatGenderLabel(gender: PersonGender | null): string {
  return gender ? PERSON_GENDER_LABELS[gender] : 'Não informado';
}

export function canManagePeople(role: ChurchRole | null): boolean {
  return role === ChurchRole.ADMIN || role === ChurchRole.LEADER;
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
