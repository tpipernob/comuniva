import {
  PersonGender,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipSlotGender,
  type WorshipConstraintDto,
  type WorshipFunctionDto,
  type WorshipScheduleServiceDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';

export type MemberPickerGroup = 'primary' | 'secondary' | 'exception';

export interface MemberPickerOtherFunction {
  name: string;
  allowed: boolean;
}

export interface MemberPickerConstraintBadge {
  label: string;
  tone: 'danger' | 'warning';
  title?: string;
}

export interface MemberPickerCandidate {
  member: WorshipTeamMemberPublicDto;
  displayName: string;
  fullName: string;
  group: MemberPickerGroup;
  exceptionReason: 'Sem habilidade' | 'Outro gênero' | 'Sem gênero' | null;
  monthlyServiceCount: number;
  otherFunctionsInService: MemberPickerOtherFunction[];
  sameFunctionInService: boolean;
  isCurrentAssignee: boolean;
  disabled: boolean;
  constraintBadges: MemberPickerConstraintBadge[];
  matchedFullNameOnly: boolean;
}

export interface MemberPickerData {
  primary: MemberPickerCandidate[];
  secondary: MemberPickerCandidate[];
  exceptions: MemberPickerCandidate[];
  totalExceptionsCount: number;
  matchingExceptionsCount: number;
  totalQualifiedCount: number;
}

export interface BuildMemberPickerDataParams {
  teamMembers: WorshipTeamMemberPublicDto[];
  allServices: WorshipScheduleServiceDto[];
  service: WorshipScheduleServiceDto;
  constraints: WorshipConstraintDto[];
  targetFunction: WorshipFunctionDto | null;
  vocalGender: WorshipSlotGender;
  searchQuery: string;
  currentAssignmentId?: string | null;
  currentAssigneeMemberId?: string | null;
}

export function getMemberDisplayName(member: WorshipTeamMemberPublicDto): string {
  const display = member.person.displayName?.trim();
  return display && display.length > 0 ? display : member.person.fullName;
}

export function sortMembersByDisplayName(
  members: WorshipTeamMemberPublicDto[],
): WorshipTeamMemberPublicDto[] {
  return [...members].sort((a, b) => {
    const byDisplay = getMemberDisplayName(a).localeCompare(getMemberDisplayName(b), 'pt-BR', {
      sensitivity: 'base',
    });
    if (byDisplay !== 0) {
      return byDisplay;
    }
    const byFull = a.person.fullName.localeCompare(b.person.fullName, 'pt-BR', {
      sensitivity: 'base',
    });
    if (byFull !== 0) {
      return byFull;
    }
    return a.id.localeCompare(b.id);
  });
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatWorkloadLabel(count: number): string {
  return `${count} ${count === 1 ? 'culto' : 'cultos'}`;
}

function isPairAllowed(
  member: WorshipTeamMemberPublicDto,
  fnAId: string,
  fnACategory: WorshipFunctionCategory,
  fnBId: string,
  fnBCategory: WorshipFunctionCategory,
): boolean {
  if (fnAId === fnBId) {
    return false;
  }
  const isMinisterVocal =
    (fnACategory === WorshipFunctionCategory.MINISTER &&
      fnBCategory === WorshipFunctionCategory.VOCAL) ||
    (fnACategory === WorshipFunctionCategory.VOCAL &&
      fnBCategory === WorshipFunctionCategory.MINISTER);
  if (isMinisterVocal) {
    return false;
  }
  return member.allowedCombinations.some(
    (combo) =>
      (combo.functionAId === fnAId && combo.functionBId === fnBId) ||
      (combo.functionAId === fnBId && combo.functionBId === fnAId),
  );
}

function matchesVocalGender(
  memberGender: PersonGender | null,
  targetGender: WorshipSlotGender,
): { matches: boolean; reason: 'Outro gênero' | 'Sem gênero' | null } {
  if (targetGender === WorshipSlotGender.ANY) {
    return { matches: true, reason: null };
  }
  if (!memberGender) {
    return { matches: false, reason: 'Sem gênero' };
  }
  if (
    (targetGender === WorshipSlotGender.MALE && memberGender === PersonGender.MALE) ||
    (targetGender === WorshipSlotGender.FEMALE && memberGender === PersonGender.FEMALE)
  ) {
    return { matches: true, reason: null };
  }
  return { matches: false, reason: 'Outro gênero' };
}

export function buildMemberPickerData({
  teamMembers,
  allServices,
  service,
  constraints,
  targetFunction,
  vocalGender,
  searchQuery,
  currentAssignmentId = null,
  currentAssigneeMemberId = null,
}: BuildMemberPickerDataParams): MemberPickerData {
  const normalizedQuery = normalizeSearchText(searchQuery);
  const sortedMembers = sortMembersByDisplayName(teamMembers);

  const monthlyServicesByMember = new Map<string, Set<string>>();
  for (const svc of allServices) {
    for (const assignment of svc.assignments) {
      let set = monthlyServicesByMember.get(assignment.teamMemberId);
      if (!set) {
        set = new Set<string>();
        monthlyServicesByMember.set(assignment.teamMemberId, set);
      }
      set.add(svc.id);
    }
  }

  const constraintsByMember = new Map<string, WorshipConstraintDto[]>();
  for (const constraint of constraints) {
    const list = constraintsByMember.get(constraint.teamMemberId);
    if (list) {
      list.push(constraint);
    } else {
      constraintsByMember.set(constraint.teamMemberId, [constraint]);
    }
  }

  const primary: MemberPickerCandidate[] = [];
  const secondary: MemberPickerCandidate[] = [];
  const exceptions: MemberPickerCandidate[] = [];
  let totalExceptionsCount = 0;
  let totalQualifiedCount = 0;

  const isVocalFilterActive =
    targetFunction?.category === WorshipFunctionCategory.VOCAL &&
    vocalGender !== WorshipSlotGender.ANY;

  for (const member of sortedMembers) {
    const displayName = getMemberDisplayName(member);
    const fullName = member.person.fullName;

    const skill = targetFunction
      ? member.skills.find((s) => s.functionId === targetFunction.id)
      : undefined;

    let group: MemberPickerGroup;
    let exceptionReason: MemberPickerCandidate['exceptionReason'] = null;

    if (!targetFunction) {
      group = 'exception';
      exceptionReason = 'Sem habilidade';
    } else if (!skill) {
      group = 'exception';
      exceptionReason = 'Sem habilidade';
    } else if (isVocalFilterActive) {
      const genderCheck = matchesVocalGender(member.person.gender, vocalGender);
      if (!genderCheck.matches) {
        group = 'exception';
        exceptionReason = genderCheck.reason;
      } else {
        group = skill.priority === WorshipSkillPriority.PRIMARY ? 'primary' : 'secondary';
      }
    } else {
      group = skill.priority === WorshipSkillPriority.PRIMARY ? 'primary' : 'secondary';
    }

    if (group === 'exception') {
      totalExceptionsCount += 1;
    } else {
      totalQualifiedCount += 1;
    }

    let matchedFullNameOnly = false;
    if (normalizedQuery.length > 0) {
      const normalizedDisplay = normalizeSearchText(displayName);
      const normalizedFull = normalizeSearchText(fullName);
      const matchesDisplay = normalizedDisplay.includes(normalizedQuery);
      const matchesFull = normalizedFull.includes(normalizedQuery);
      if (!matchesDisplay && !matchesFull) {
        continue;
      }
      matchedFullNameOnly = !matchesDisplay && matchesFull;
    }

    const monthlyServices = monthlyServicesByMember.get(member.id);
    const monthlyServiceCount = monthlyServices?.size ?? 0;
    const isAlreadyInService = service.assignments.some(
      (assignment) => assignment.teamMemberId === member.id,
    );

    const otherFunctionsInService: MemberPickerOtherFunction[] = [];
    let sameFunctionInService = false;

    for (const assignment of service.assignments) {
      if (assignment.teamMemberId !== member.id) {
        continue;
      }
      if (currentAssignmentId && assignment.id === currentAssignmentId) {
        continue;
      }
      if (targetFunction && assignment.functionId === targetFunction.id) {
        sameFunctionInService = true;
        continue;
      }
      const allowed = targetFunction
        ? isPairAllowed(
            member,
            targetFunction.id,
            targetFunction.category,
            assignment.functionId,
            assignment.functionCategory,
          )
        : true;
      otherFunctionsInService.push({
        name: assignment.functionName,
        allowed,
      });
    }

    const isCurrentAssignee = Boolean(
      currentAssigneeMemberId && member.id === currentAssigneeMemberId,
    );
    const disabled = isCurrentAssignee || sameFunctionInService;

    const constraintBadges: MemberPickerConstraintBadge[] = [];
    const memberConstraints = constraintsByMember.get(member.id) ?? [];

    for (const constraint of memberConstraints) {
      if (
        constraint.type === WorshipConstraintType.UNAVAILABLE_SERVICE &&
        constraint.serviceId === service.id
      ) {
        if (constraint.severity === WorshipConstraintSeverity.HARD) {
          constraintBadges.push({
            label: 'Indisponível',
            tone: 'danger',
            title: constraint.reason ?? 'Indisponibilidade obrigatória para este culto',
          });
        } else {
          constraintBadges.push({
            label: 'Prefere evitar',
            tone: 'warning',
            title: constraint.reason ?? 'Preferência por evitar este culto',
          });
        }
      } else if (
        constraint.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH &&
        constraint.maxServices !== null &&
        !isAlreadyInService &&
        monthlyServiceCount >= constraint.maxServices
      ) {
        if (constraint.severity === WorshipConstraintSeverity.HARD) {
          constraintBadges.push({
            label: `Limite (${monthlyServiceCount}/${constraint.maxServices})`,
            tone: 'danger',
            title: constraint.reason ?? 'Atingiu o limite máximo obrigatório de cultos no mês',
          });
        } else {
          constraintBadges.push({
            label: `Pref. máx. (${monthlyServiceCount}/${constraint.maxServices})`,
            tone: 'warning',
            title: constraint.reason ?? 'Atingiu a preferência máxima de cultos no mês',
          });
        }
      }
    }

    const candidate: MemberPickerCandidate = {
      member,
      displayName,
      fullName,
      group,
      exceptionReason,
      monthlyServiceCount,
      otherFunctionsInService,
      sameFunctionInService,
      isCurrentAssignee,
      disabled,
      constraintBadges,
      matchedFullNameOnly,
    };

    if (group === 'primary') {
      primary.push(candidate);
    } else if (group === 'secondary') {
      secondary.push(candidate);
    } else {
      exceptions.push(candidate);
    }
  }

  return {
    primary,
    secondary,
    exceptions,
    totalExceptionsCount,
    matchingExceptionsCount: exceptions.length,
    totalQualifiedCount,
  };
}
