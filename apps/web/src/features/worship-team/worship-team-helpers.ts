import {
  ErrorCode,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipTeamRole,
  canonicalizeFunctionPair,
  type WorshipFunctionDto,
  type WorshipMemberSkillInput,
} from '@comuniva/shared';
import { ApiClientError } from '@/lib/api-client';

export const WORSHIP_ROLE_LABELS: Record<WorshipTeamRole, string> = {
  [WorshipTeamRole.LEADER]: 'Líder',
  [WorshipTeamRole.MINISTER]: 'Ministro',
  [WorshipTeamRole.MEMBER]: 'Participante',
};

export const WORSHIP_CATEGORY_LABELS: Record<WorshipFunctionCategory, string> = {
  [WorshipFunctionCategory.MINISTER]: 'Ministração',
  [WorshipFunctionCategory.VOCAL]: 'Vocal',
  [WorshipFunctionCategory.INSTRUMENT]: 'Instrumento',
  [WorshipFunctionCategory.SUPPORT]: 'Apoio',
};

export const WORSHIP_PRIORITY_LABELS: Record<WorshipSkillPriority, string> = {
  [WorshipSkillPriority.PRIMARY]: 'Principal',
  [WorshipSkillPriority.SECONDARY]: 'Reserva',
};

export interface PossibleCombinationPair {
  key: string;
  functionAId: string;
  functionBId: string;
  label: string;
  isSuggested: boolean;
}

export function isSuggestedCombination(
  categoryA: WorshipFunctionCategory,
  categoryB: WorshipFunctionCategory,
): boolean {
  const pair = [categoryA, categoryB].sort().join(':');
  return (
    pair ===
      [WorshipFunctionCategory.INSTRUMENT, WorshipFunctionCategory.MINISTER].sort().join(':') ||
    pair === [WorshipFunctionCategory.MINISTER, WorshipFunctionCategory.VOCAL].sort().join(':') ||
    pair === [WorshipFunctionCategory.INSTRUMENT, WorshipFunctionCategory.VOCAL].sort().join(':')
  );
}

export function pairKey(a: string, b: string): string {
  const canonical = canonicalizeFunctionPair(a, b);
  return `${canonical.functionAId}:${canonical.functionBId}`;
}

export function buildPossibleCombinationPairs(
  selectedSkills: WorshipMemberSkillInput[],
  functionsById: Map<string, WorshipFunctionDto>,
): PossibleCombinationPair[] {
  const selectedFunctions = selectedSkills
    .map((skill) => functionsById.get(skill.functionId))
    .filter((fn): fn is WorshipFunctionDto => fn !== undefined)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  const pairs: PossibleCombinationPair[] = [];
  for (let i = 0; i < selectedFunctions.length; i += 1) {
    for (let j = i + 1; j < selectedFunctions.length; j += 1) {
      const fnA = selectedFunctions[i]!;
      const fnB = selectedFunctions[j]!;
      const canonical = canonicalizeFunctionPair(fnA.id, fnB.id);
      const first = canonical.functionAId === fnA.id ? fnA : fnB;
      const second = canonical.functionBId === fnB.id ? fnB : fnA;

      pairs.push({
        key: `${canonical.functionAId}:${canonical.functionBId}`,
        functionAId: canonical.functionAId,
        functionBId: canonical.functionBId,
        label: `${first.name} + ${second.name}`,
        isSuggested: isSuggestedCombination(first.category, second.category),
      });
    }
  }

  return pairs.sort((a, b) => {
    if (a.isSuggested !== b.isSuggested) {
      return a.isSuggested ? -1 : 1;
    }
    return a.label.localeCompare(b.label);
  });
}

export function getWorshipTeamErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.message.trim().length > 0) {
      return error.message;
    }
    if (error.code === ErrorCode.CONFLICT) {
      return 'Registro já existente nesta igreja.';
    }
    if (error.code === ErrorCode.VALIDATION_ERROR) {
      return 'Verifique os dados informados.';
    }
    if (error.code === ErrorCode.FORBIDDEN) {
      return 'Você não possui permissão para realizar esta ação.';
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
