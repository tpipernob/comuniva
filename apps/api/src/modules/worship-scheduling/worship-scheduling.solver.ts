import {
  PersonGender,
  SolverOptionKey,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipPairMode,
  WorshipSkillPriority,
  WorshipSlotGender,
  type SolverAssignmentInput,
  type WorshipConstraintViolationDiagnosticDto,
  type WorshipDiagnosticWarningDto,
  type WorshipMemberWorkloadDto,
  type WorshipRosterMember,
  type WorshipScheduleDiagnosticsDto,
  type WorshipSolverOptionDto,
  type WorshipUnfilledSlotDiagnosticDto,
} from '@comuniva/shared';

export interface SolverServiceSlotInput {
  functionId: string;
  functionName: string;
  functionCategory: WorshipFunctionCategory;
  functionDisplayOrder: number;
  vocalGender: WorshipSlotGender;
  requiredCount: number;
}

export interface SolverServiceInput {
  id: string;
  title: string;
  serviceDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  slots: SolverServiceSlotInput[];
}

export interface SolverFunctionInput {
  id: string;
  name: string;
  category: WorshipFunctionCategory;
  displayOrder: number;
}

export interface SolverConstraintInput {
  id: string;
  teamMemberId: string;
  type: WorshipConstraintType;
  severity: WorshipConstraintSeverity;
  serviceId: string | null;
  maxServices: number | null;
  targetTeamMemberId: string | null;
  pairMode: WorshipPairMode | null;
  reason: string | null;
}

export interface SolveWorshipScheduleInput {
  services: SolverServiceInput[];
  functions: SolverFunctionInput[];
  roster: WorshipRosterMember[];
  constraints: SolverConstraintInput[];
}

export interface EffectiveVocalQuotas {
  male: number;
  female: number;
  any: number;
}

interface AtomicSlotTask {
  serviceId: string;
  functionId: string;
  functionName: string;
  functionCategory: WorshipFunctionCategory;
  functionDisplayOrder: number;
  vocalGender: WorshipSlotGender;
}

interface MemberSkillLookup {
  priority: WorshipSkillPriority;
}

interface IndexedRosterMember {
  member: WorshipRosterMember;
  displayName: string;
  skillByFunctionId: Map<string, MemberSkillLookup>;
  allowedPairs: Set<string>;
}

interface IndexedConstraints {
  hardUnavailable: Map<string, Set<string>>; // memberId -> Set<serviceId>
  softUnavailable: Map<string, Set<string>>;
  hardMaxServices: Map<string, number>; // memberId -> min hard maxServices
  softMaxServices: Map<string, number>; // memberId -> min soft maxServices
  allConstraints: SolverConstraintInput[];
}

interface ServiceSearchResult {
  assignments: SolverAssignmentInput[];
  unfilledCount: number;
  softPenalty: number;
  secondaryCount: number;
  doubleDutyCount: number;
  overlapPenalty: number;
  participatingMembers: Set<string>;
  ministerMembers: Set<string>;
}

interface BeamState {
  assignments: SolverAssignmentInput[];
  memberServiceCounts: Map<string, number>;
  unfilledCount: number;
  softPenalty: number;
  secondaryCount: number;
  doubleDutyCount: number;
  overlapPenalty: number;
  signature: string;
}

interface ProfileWeights {
  optionKey: SolverOptionKey;
  label: string;
  description: string;
  workloadSpreadWeight: number;
  workloadVarianceWeight: number;
  secondaryWeight: number;
  doubleDutyWeight: number;
  overlapAssignmentWeight: number;
  overlapMinisterWeight: number;
}

const OPTION_PROFILES: Record<SolverOptionKey, ProfileWeights> = {
  [SolverOptionKey.A]: {
    optionKey: SolverOptionKey.A,
    label: 'Opção A — Equilibrada (Recomendada)',
    description:
      'Equilibra a carga mensal entre os membros disponíveis, respeitando preferências e titulares sem penalizar cultos seguidos.',
    workloadSpreadWeight: 500,
    workloadVarianceWeight: 60,
    secondaryWeight: 40,
    doubleDutyWeight: 30,
    overlapAssignmentWeight: 0,
    overlapMinisterWeight: 0,
  },
  [SolverOptionKey.B]: {
    optionKey: SolverOptionKey.B,
    label: 'Opção B — Titulares primeiro',
    description:
      'Prioriza ao máximo escalar cada membro em sua função principal e evitar acúmulo de funções no mesmo culto.',
    workloadSpreadWeight: 25,
    workloadVarianceWeight: 4,
    secondaryWeight: 1200,
    doubleDutyWeight: 500,
    overlapAssignmentWeight: 0,
    overlapMinisterWeight: 0,
  },
  [SolverOptionKey.C]: {
    optionKey: SolverOptionKey.C,
    label: 'Opção C — Alternativa / Rodízio',
    description:
      'Propõe uma formação alternativa variando ministros e combinações em relação às opções anteriores.',
    workloadSpreadWeight: 120,
    workloadVarianceWeight: 15,
    secondaryWeight: 60,
    doubleDutyWeight: 45,
    overlapAssignmentWeight: 900,
    overlapMinisterWeight: 700,
  },
};

function canonicalPairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function getMemberDisplayName(member: WorshipRosterMember): string {
  const display = member.displayName?.trim();
  return display && display.length > 0 ? display : member.fullName;
}

function assignmentKey(item: SolverAssignmentInput): string {
  return `${item.serviceId}:${item.functionId}:${item.teamMemberId}`;
}

export function buildCanonicalScheduleSignature(assignments: SolverAssignmentInput[]): string {
  return [...assignments]
    .map(assignmentKey)
    .sort((a, b) => a.localeCompare(b))
    .join('|');
}

/**
 * Deducts 1 compatible vocal slot (MALE, FEMALE, or fallback ANY) for each
 * member assigned to a MINISTER function in the same service.
 */
export function computeEffectiveVocalQuotas(
  vocalSlots: EffectiveVocalQuotas,
  assignedMinisters: Array<{ gender: PersonGender | null }>,
): EffectiveVocalQuotas {
  let male = vocalSlots.male;
  let female = vocalSlots.female;
  let any = vocalSlots.any;

  for (const minister of assignedMinisters) {
    if (minister.gender === PersonGender.MALE) {
      if (male > 0) {
        male -= 1;
      } else if (any > 0) {
        any -= 1;
      }
    } else if (minister.gender === PersonGender.FEMALE) {
      if (female > 0) {
        female -= 1;
      } else if (any > 0) {
        any -= 1;
      }
    } else if (any > 0) {
      any -= 1;
    }
  }

  return { male, female, any };
}

function canMinisterFitVocalQuota(
  gender: PersonGender | null,
  vocalConfigured: EffectiveVocalQuotas,
  remainingQuota: EffectiveVocalQuotas,
): boolean {
  const totalVocalConfigured = vocalConfigured.male + vocalConfigured.female + vocalConfigured.any;
  if (totalVocalConfigured === 0) {
    return true;
  }
  if (gender === PersonGender.MALE) {
    return remainingQuota.male > 0 || remainingQuota.any > 0;
  }
  if (gender === PersonGender.FEMALE) {
    return remainingQuota.female > 0 || remainingQuota.any > 0;
  }
  return remainingQuota.any > 0;
}

function indexRoster(roster: WorshipRosterMember[]): IndexedRosterMember[] {
  const sorted = [...roster].sort((a, b) => {
    const nameCmp = a.fullName.localeCompare(b.fullName, 'pt-BR');
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.teamMemberId.localeCompare(b.teamMemberId);
  });

  return sorted.map((member) => {
    const skillByFunctionId = new Map<string, MemberSkillLookup>();
    for (const skill of member.skills) {
      skillByFunctionId.set(skill.functionId, { priority: skill.priority });
    }
    const allowedPairs = new Set<string>();
    for (const combo of member.allowedCombinations) {
      allowedPairs.add(canonicalPairKey(combo.functionAId, combo.functionBId));
    }
    return {
      member,
      displayName: getMemberDisplayName(member),
      skillByFunctionId,
      allowedPairs,
    };
  });
}

function indexConstraints(constraints: SolverConstraintInput[]): IndexedConstraints {
  const hardUnavailable = new Map<string, Set<string>>();
  const softUnavailable = new Map<string, Set<string>>();
  const hardMaxServices = new Map<string, number>();
  const softMaxServices = new Map<string, number>();

  const sortedConstraints = [...constraints].sort((a, b) => a.id.localeCompare(b.id));

  for (const constraint of sortedConstraints) {
    if (constraint.type === WorshipConstraintType.UNAVAILABLE_SERVICE && constraint.serviceId) {
      const targetMap =
        constraint.severity === WorshipConstraintSeverity.HARD ? hardUnavailable : softUnavailable;
      const set = targetMap.get(constraint.teamMemberId) ?? new Set<string>();
      set.add(constraint.serviceId);
      targetMap.set(constraint.teamMemberId, set);
    } else if (
      constraint.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH &&
      constraint.maxServices !== null
    ) {
      const targetMap =
        constraint.severity === WorshipConstraintSeverity.HARD ? hardMaxServices : softMaxServices;
      const current = targetMap.get(constraint.teamMemberId);
      targetMap.set(
        constraint.teamMemberId,
        current === undefined ? constraint.maxServices : Math.min(current, constraint.maxServices),
      );
    }
  }

  return {
    hardUnavailable,
    softUnavailable,
    hardMaxServices,
    softMaxServices,
    allConstraints: sortedConstraints,
  };
}

function sortServicesDeterministically(services: SolverServiceInput[]): SolverServiceInput[] {
  return [...services].sort((a, b) => {
    const dateCmp = a.serviceDate.localeCompare(b.serviceDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) {
      return timeCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

function sortFunctionsDeterministically(functions: SolverFunctionInput[]): SolverFunctionInput[] {
  return [...functions].sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) {
      return a.displayOrder - b.displayOrder;
    }
    const nameCmp = a.name.localeCompare(b.name, 'pt-BR');
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

function canMemberTakeFunctionInService(
  indexedMember: IndexedRosterMember,
  functionId: string,
  functionCategory: WorshipFunctionCategory,
  currentMemberFunctions: Array<{ functionId: string; category: WorshipFunctionCategory }>,
): boolean {
  if (!indexedMember.skillByFunctionId.has(functionId)) {
    return false;
  }
  if (currentMemberFunctions.some((item) => item.functionId === functionId)) {
    return false;
  }
  if (currentMemberFunctions.length === 0) {
    return true;
  }
  if (currentMemberFunctions.length >= 2) {
    return false;
  }

  const existing = currentMemberFunctions[0]!;
  if (
    (existing.category === WorshipFunctionCategory.MINISTER &&
      functionCategory === WorshipFunctionCategory.VOCAL) ||
    (existing.category === WorshipFunctionCategory.VOCAL &&
      functionCategory === WorshipFunctionCategory.MINISTER)
  ) {
    return false;
  }

  return indexedMember.allowedPairs.has(canonicalPairKey(existing.functionId, functionId));
}

function doesVocalMemberMatchSlotGender(
  memberGender: PersonGender | null,
  slotGender: WorshipSlotGender,
): boolean {
  if (slotGender === WorshipSlotGender.ANY) {
    return true;
  }
  return memberGender === slotGender;
}

function aggregateServiceVocalSlots(service: SolverServiceInput): {
  primaryVocalFunction: SolverServiceSlotInput | null;
  quotas: EffectiveVocalQuotas;
  perFunctionVocal: Map<string, { slotMeta: SolverServiceSlotInput; quotas: EffectiveVocalQuotas }>;
} {
  let male = 0;
  let female = 0;
  let any = 0;
  let primaryVocalFunction: SolverServiceSlotInput | null = null;
  const perFunctionVocal = new Map<
    string,
    { slotMeta: SolverServiceSlotInput; quotas: EffectiveVocalQuotas }
  >();

  const sortedSlots = [...service.slots].sort((a, b) => {
    if (a.functionDisplayOrder !== b.functionDisplayOrder) {
      return a.functionDisplayOrder - b.functionDisplayOrder;
    }
    return a.functionId.localeCompare(b.functionId);
  });

  for (const slot of sortedSlots) {
    if (slot.functionCategory !== WorshipFunctionCategory.VOCAL) {
      continue;
    }
    if (!primaryVocalFunction) {
      primaryVocalFunction = slot;
    }
    const fnEntry = perFunctionVocal.get(slot.functionId) ?? {
      slotMeta: slot,
      quotas: { male: 0, female: 0, any: 0 },
    };

    if (slot.vocalGender === WorshipSlotGender.MALE) {
      male += slot.requiredCount;
      fnEntry.quotas.male += slot.requiredCount;
    } else if (slot.vocalGender === WorshipSlotGender.FEMALE) {
      female += slot.requiredCount;
      fnEntry.quotas.female += slot.requiredCount;
    } else {
      any += slot.requiredCount;
      fnEntry.quotas.any += slot.requiredCount;
    }

    perFunctionVocal.set(slot.functionId, fnEntry);
  }

  return {
    primaryVocalFunction,
    quotas: { male, female, any },
    perFunctionVocal,
  };
}

function computeRequiredPartnerIdsForService(
  seedMemberIds: Set<string>,
  hardPairs: SolverConstraintInput[],
): Set<string> {
  const required = new Set<string>(seedMemberIds);
  let changed = true;

  while (changed) {
    changed = false;
    for (const rule of hardPairs) {
      if (!rule.targetTeamMemberId || !rule.pairMode) {
        continue;
      }
      if (rule.pairMode === WorshipPairMode.SYMMETRIC) {
        if (required.has(rule.teamMemberId) && !required.has(rule.targetTeamMemberId)) {
          required.add(rule.targetTeamMemberId);
          changed = true;
        }
        if (required.has(rule.targetTeamMemberId) && !required.has(rule.teamMemberId)) {
          required.add(rule.teamMemberId);
          changed = true;
        }
      } else if (rule.pairMode === WorshipPairMode.DEPENDENCY) {
        if (required.has(rule.teamMemberId) && !required.has(rule.targetTeamMemberId)) {
          required.add(rule.targetTeamMemberId);
          changed = true;
        }
      }
    }
  }

  return required;
}

function checkServiceHardPairsSatisfied(
  participants: Set<string>,
  hardPairs: SolverConstraintInput[],
): boolean {
  for (const rule of hardPairs) {
    if (!rule.targetTeamMemberId || !rule.pairMode) {
      continue;
    }
    const ownerIn = participants.has(rule.teamMemberId);
    const targetIn = participants.has(rule.targetTeamMemberId);
    if (rule.pairMode === WorshipPairMode.SYMMETRIC && ownerIn !== targetIn) {
      return false;
    }
    if (rule.pairMode === WorshipPairMode.DEPENDENCY && ownerIn && !targetIn) {
      return false;
    }
  }
  return true;
}

function computeServiceSoftPairPenalty(
  participants: Set<string>,
  softPairs: SolverConstraintInput[],
): number {
  let penalty = 0;
  for (const rule of softPairs) {
    if (!rule.targetTeamMemberId || !rule.pairMode) {
      continue;
    }
    const ownerIn = participants.has(rule.teamMemberId);
    const targetIn = participants.has(rule.targetTeamMemberId);
    if (rule.pairMode === WorshipPairMode.SYMMETRIC && ownerIn !== targetIn) {
      penalty += 1;
    } else if (rule.pairMode === WorshipPairMode.DEPENDENCY && ownerIn && !targetIn) {
      penalty += 1;
    }
  }
  return penalty;
}

function findBestServiceLineups(
  service: SolverServiceInput,
  indexedRoster: IndexedRosterMember[],
  memberById: Map<string, IndexedRosterMember>,
  constraints: IndexedConstraints,
  currentMonthlyCounts: Map<string, number>,
  profile: ProfileWeights,
  avoidAssignments: Set<string>,
  avoidMinisterServices: Set<string>,
  maxResults: number,
): ServiceSearchResult[] {
  const hardPairs = constraints.allConstraints.filter(
    (c) =>
      c.type === WorshipConstraintType.PAIR_WITH_MEMBER &&
      c.severity === WorshipConstraintSeverity.HARD,
  );
  const softPairs = constraints.allConstraints.filter(
    (c) =>
      c.type === WorshipConstraintType.PAIR_WITH_MEMBER &&
      c.severity === WorshipConstraintSeverity.SOFT,
  );

  const sortedSlots = [...service.slots].sort((a, b) => {
    if (a.functionDisplayOrder !== b.functionDisplayOrder) {
      return a.functionDisplayOrder - b.functionDisplayOrder;
    }
    return a.functionId.localeCompare(b.functionId);
  });

  const ministerAtomicSlots: AtomicSlotTask[] = [];
  const otherAtomicSlots: AtomicSlotTask[] = [];

  for (const slot of sortedSlots) {
    if (slot.functionCategory === WorshipFunctionCategory.MINISTER) {
      for (let i = 0; i < slot.requiredCount; i += 1) {
        ministerAtomicSlots.push({
          serviceId: service.id,
          functionId: slot.functionId,
          functionName: slot.functionName,
          functionCategory: slot.functionCategory,
          functionDisplayOrder: slot.functionDisplayOrder,
          vocalGender: WorshipSlotGender.ANY,
        });
      }
    } else if (slot.functionCategory !== WorshipFunctionCategory.VOCAL) {
      for (let i = 0; i < slot.requiredCount; i += 1) {
        otherAtomicSlots.push({
          serviceId: service.id,
          functionId: slot.functionId,
          functionName: slot.functionName,
          functionCategory: slot.functionCategory,
          functionDisplayOrder: slot.functionDisplayOrder,
          vocalGender: WorshipSlotGender.ANY,
        });
      }
    }
  }

  const vocalInfo = aggregateServiceVocalSlots(service);

  const isMemberGloballyEligibleForService = (memberId: string): boolean => {
    if (constraints.hardUnavailable.get(memberId)?.has(service.id)) {
      return false;
    }
    const hardMax = constraints.hardMaxServices.get(memberId);
    if (hardMax !== undefined && (currentMonthlyCounts.get(memberId) ?? 0) + 1 > hardMax) {
      return false;
    }
    return true;
  };

  const canPairClosureParticipate = (memberId: string, alreadyInService: Set<string>): boolean => {
    const required = computeRequiredPartnerIdsForService(
      new Set([...alreadyInService, memberId]),
      hardPairs,
    );
    for (const reqId of required) {
      if (alreadyInService.has(reqId)) {
        continue;
      }
      const reqMember = memberById.get(reqId);
      if (!reqMember || !isMemberGloballyEligibleForService(reqId)) {
        return false;
      }
    }
    return true;
  };

  // Phase A of service solve: choose MINISTER assignments first (usually 0, 1, or 2 slots)
  const ministerConfigs: Array<{
    ministerAssignments: SolverAssignmentInput[];
    ministerUnfilled: number;
    effectiveVocalSlots: AtomicSlotTask[];
    vocalUnfilledFromExcessMinisters: number;
  }> = [];

  const seenMinisterSignatures = new Set<string>();

  function searchMinisters(
    idx: number,
    chosen: SolverAssignmentInput[],
    unfilled: number,
    remainingVocal: EffectiveVocalQuotas,
  ): void {
    if (idx === ministerAtomicSlots.length) {
      const sig = chosen
        .map((a) => `${a.functionId}:${a.teamMemberId}`)
        .sort()
        .join(',');
      if (seenMinisterSignatures.has(sig)) {
        return;
      }
      seenMinisterSignatures.add(sig);

      const effectiveVocalSlots: AtomicSlotTask[] = [];
      for (const [, entry] of vocalInfo.perFunctionVocal.entries()) {
        // Distribute deducted effective quotas proportionally from the primary/ordered vocal slots
        // Usually there is 1 VOCAL function in a church catalog, or multiple.
        void entry;
      }

      if (vocalInfo.primaryVocalFunction) {
        const pushVocalTasks = (gender: WorshipSlotGender, count: number) => {
          for (let i = 0; i < count; i += 1) {
            effectiveVocalSlots.push({
              serviceId: service.id,
              functionId: vocalInfo.primaryVocalFunction!.functionId,
              functionName: vocalInfo.primaryVocalFunction!.functionName,
              functionCategory: WorshipFunctionCategory.VOCAL,
              functionDisplayOrder: vocalInfo.primaryVocalFunction!.functionDisplayOrder,
              vocalGender: gender,
            });
          }
        };
        pushVocalTasks(WorshipSlotGender.MALE, remainingVocal.male);
        pushVocalTasks(WorshipSlotGender.FEMALE, remainingVocal.female);
        pushVocalTasks(WorshipSlotGender.ANY, remainingVocal.any);
      }

      ministerConfigs.push({
        ministerAssignments: [...chosen],
        ministerUnfilled: unfilled,
        effectiveVocalSlots,
        vocalUnfilledFromExcessMinisters: 0,
      });
      return;
    }

    const slot = ministerAtomicSlots[idx]!;
    const candidates = indexedRoster
      .filter((im) => {
        const memberId = im.member.teamMemberId;
        if (chosen.some((c) => c.teamMemberId === memberId && c.functionId === slot.functionId)) {
          return false;
        }
        const existingFns = chosen
          .filter((c) => c.teamMemberId === memberId)
          .map((c) => ({
            functionId: c.functionId,
            category: WorshipFunctionCategory.MINISTER,
          }));
        if (
          !canMemberTakeFunctionInService(
            im,
            slot.functionId,
            WorshipFunctionCategory.MINISTER,
            existingFns,
          )
        ) {
          return false;
        }
        if (!isMemberGloballyEligibleForService(memberId)) {
          return false;
        }
        if (!canMinisterFitVocalQuota(im.member.gender, vocalInfo.quotas, remainingVocal)) {
          return false;
        }
        const participants = new Set(chosen.map((c) => c.teamMemberId));
        return canPairClosureParticipate(memberId, participants);
      })
      .sort((a, b) => {
        const scoreCandidate = (im: IndexedRosterMember) => {
          const id = im.member.teamMemberId;
          const skill = im.skillByFunctionId.get(slot.functionId)!;
          const monthly = currentMonthlyCounts.get(id) ?? 0;
          const softUnavail = constraints.softUnavailable.get(id)?.has(service.id) ? 1 : 0;
          const softMax = constraints.softMaxServices.get(id);
          const softMaxOver = softMax !== undefined && monthly + 1 > softMax ? 1 : 0;
          const avoidMin = avoidMinisterServices.has(`${service.id}:${id}`) ? 1 : 0;
          const avoidAsgn = avoidAssignments.has(`${service.id}:${slot.functionId}:${id}`) ? 1 : 0;
          return (
            (softUnavail + softMaxOver) * 10000 +
            avoidMin * profile.overlapMinisterWeight +
            avoidAsgn * profile.overlapAssignmentWeight +
            (skill.priority === WorshipSkillPriority.SECONDARY ? profile.secondaryWeight : 0) +
            monthly * profile.workloadVarianceWeight
          );
        };
        const cmp = scoreCandidate(a) - scoreCandidate(b);
        if (cmp !== 0) {
          return cmp;
        }
        return a.member.teamMemberId.localeCompare(b.member.teamMemberId);
      });

    for (const candidate of candidates) {
      const nextRemaining = computeEffectiveVocalQuotas(remainingVocal, [
        { gender: candidate.member.gender },
      ]);
      searchMinisters(
        idx + 1,
        [
          ...chosen,
          {
            serviceId: service.id,
            functionId: slot.functionId,
            teamMemberId: candidate.member.teamMemberId,
          },
        ],
        unfilled,
        nextRemaining,
      );
    }

    // Also allow leaving minister slot unfilled if needed (e.g., all candidates blocked or pair lock)
    searchMinisters(idx + 1, chosen, unfilled + 1, remainingVocal);
  }

  searchMinisters(0, [], 0, { ...vocalInfo.quotas });

  // Order minister configs so best/most filled come first and cap to keep runtime bounded
  ministerConfigs.sort((a, b) => a.ministerUnfilled - b.ministerUnfilled);
  const topMinisterConfigs = ministerConfigs.slice(0, 12);

  const candidatesBySignature = new Map<string, ServiceSearchResult>();

  const getCandidatePenaltyScore = (
    im: IndexedRosterMember,
    slot: AtomicSlotTask,
    memberFnCountInService: number,
    alreadyInService: boolean,
  ): number => {
    const id = im.member.teamMemberId;
    const skill = im.skillByFunctionId.get(slot.functionId)!;
    const monthly = currentMonthlyCounts.get(id) ?? 0;
    const nextMonthly = alreadyInService ? monthly : monthly + 1;

    let score = 0;
    if (!alreadyInService && constraints.softUnavailable.get(id)?.has(service.id)) {
      score += 10_000;
    }
    const softMax = constraints.softMaxServices.get(id);
    if (!alreadyInService && softMax !== undefined && nextMonthly > softMax) {
      score += 10_000;
    }
    if (skill.priority === WorshipSkillPriority.SECONDARY) {
      score += profile.secondaryWeight;
    }
    if (memberFnCountInService >= 1) {
      score += profile.doubleDutyWeight;
    }
    if (avoidAssignments.has(`${service.id}:${slot.functionId}:${id}`)) {
      score += profile.overlapAssignmentWeight;
    }
    score += nextMonthly * profile.workloadVarianceWeight;
    return score;
  };

  for (const config of topMinisterConfigs) {
    const allRemainingSlots = [...config.effectiveVocalSlots, ...otherAtomicSlots];
    const initialMemberFns = new Map<
      string,
      Array<{ functionId: string; category: WorshipFunctionCategory }>
    >();
    for (const asgn of config.ministerAssignments) {
      const list = initialMemberFns.get(asgn.teamMemberId) ?? [];
      list.push({
        functionId: asgn.functionId,
        category: WorshipFunctionCategory.MINISTER,
      });
      initialMemberFns.set(asgn.teamMemberId, list);
    }

    let nodesVisited = 0;
    const MAX_NODES_PER_CONFIG = 450;

    function backtrackSlots(
      remainingSlots: AtomicSlotTask[],
      chosen: SolverAssignmentInput[],
      memberFns: Map<string, Array<{ functionId: string; category: WorshipFunctionCategory }>>,
      unfilled: number,
      bestUnfilledSoFar: { value: number },
    ): void {
      if (nodesVisited >= MAX_NODES_PER_CONFIG) {
        return;
      }
      nodesVisited += 1;

      if (unfilled > bestUnfilledSoFar.value + 1) {
        return;
      }

      if (remainingSlots.length === 0) {
        const participants = new Set(chosen.map((a) => a.teamMemberId));
        if (!checkServiceHardPairsSatisfied(participants, hardPairs)) {
          return;
        }

        if (unfilled < bestUnfilledSoFar.value) {
          bestUnfilledSoFar.value = unfilled;
        }

        let softPenalty = computeServiceSoftPairPenalty(participants, softPairs);
        let secondaryCount = 0;
        let doubleDutyCount = 0;
        let overlapPenalty = 0;
        const ministerMembers = new Set<string>();

        for (const memberId of participants) {
          if (constraints.softUnavailable.get(memberId)?.has(service.id)) {
            softPenalty += 1;
          }
          const softMax = constraints.softMaxServices.get(memberId);
          if (softMax !== undefined && (currentMonthlyCounts.get(memberId) ?? 0) + 1 > softMax) {
            softPenalty += 1;
          }
          const fnCount = memberFns.get(memberId)?.length ?? 0;
          if (fnCount > 1) {
            doubleDutyCount += fnCount - 1;
          }
        }

        for (const item of chosen) {
          const im = memberById.get(item.teamMemberId);
          if (!im) {
            continue;
          }
          const skill = im.skillByFunctionId.get(item.functionId);
          if (skill?.priority === WorshipSkillPriority.SECONDARY) {
            secondaryCount += 1;
          }
          if (avoidAssignments.has(assignmentKey(item))) {
            overlapPenalty += profile.overlapAssignmentWeight;
          }
          if (
            memberFns
              .get(item.teamMemberId)
              ?.some(
                (f) =>
                  f.functionId === item.functionId &&
                  f.category === WorshipFunctionCategory.MINISTER,
              )
          ) {
            ministerMembers.add(item.teamMemberId);
            if (avoidMinisterServices.has(`${service.id}:${item.teamMemberId}`)) {
              overlapPenalty += profile.overlapMinisterWeight;
            }
          }
        }

        const sig = chosen
          .map((a) => `${a.functionId}:${a.teamMemberId}`)
          .sort()
          .join('|');

        const existing = candidatesBySignature.get(sig);
        const totalUnfilled = config.ministerUnfilled + unfilled;
        if (!existing || totalUnfilled < existing.unfilledCount) {
          candidatesBySignature.set(sig, {
            assignments: [...chosen],
            unfilledCount: totalUnfilled,
            softPenalty,
            secondaryCount,
            doubleDutyCount,
            overlapPenalty,
            participatingMembers: participants,
            ministerMembers,
          });
        }
        return;
      }

      // Pick next slot by Minimum Remaining Values (fewest eligible candidates)
      let bestSlotIndex = 0;
      let bestCandidates: IndexedRosterMember[] = [];
      let minCount = Number.POSITIVE_INFINITY;
      const currentParticipants = new Set(chosen.map((a) => a.teamMemberId));

      for (let i = 0; i < remainingSlots.length; i += 1) {
        const slot = remainingSlots[i]!;
        const eligible = indexedRoster.filter((im) => {
          const id = im.member.teamMemberId;
          const existingFns = memberFns.get(id) ?? [];
          if (
            !canMemberTakeFunctionInService(im, slot.functionId, slot.functionCategory, existingFns)
          ) {
            return false;
          }
          if (
            slot.functionCategory === WorshipFunctionCategory.VOCAL &&
            !doesVocalMemberMatchSlotGender(im.member.gender, slot.vocalGender)
          ) {
            return false;
          }
          if (!isMemberGloballyEligibleForService(id)) {
            return false;
          }
          if (!currentParticipants.has(id) && !canPairClosureParticipate(id, currentParticipants)) {
            return false;
          }
          return true;
        });

        if (eligible.length < minCount) {
          minCount = eligible.length;
          bestSlotIndex = i;
          bestCandidates = eligible;
          if (minCount === 0) {
            break;
          }
        }
      }

      const chosenSlot = remainingSlots[bestSlotIndex]!;
      const nextRemaining = [
        ...remainingSlots.slice(0, bestSlotIndex),
        ...remainingSlots.slice(bestSlotIndex + 1),
      ];

      const sortedCandidates = [...bestCandidates].sort((a, b) => {
        const aIn = currentParticipants.has(a.member.teamMemberId);
        const bIn = currentParticipants.has(b.member.teamMemberId);
        const scoreA = getCandidatePenaltyScore(
          a,
          chosenSlot,
          memberFns.get(a.member.teamMemberId)?.length ?? 0,
          aIn,
        );
        const scoreB = getCandidatePenaltyScore(
          b,
          chosenSlot,
          memberFns.get(b.member.teamMemberId)?.length ?? 0,
          bIn,
        );
        if (scoreA !== scoreB) {
          return scoreA - scoreB;
        }
        return a.member.teamMemberId.localeCompare(b.member.teamMemberId);
      });

      const branchLimit = Math.min(sortedCandidates.length, 4);
      for (let cIdx = 0; cIdx < branchLimit; cIdx += 1) {
        const cand = sortedCandidates[cIdx]!;
        const id = cand.member.teamMemberId;
        const prevFns = memberFns.get(id) ?? [];
        const nextFnsMap = new Map(memberFns);
        nextFnsMap.set(id, [
          ...prevFns,
          { functionId: chosenSlot.functionId, category: chosenSlot.functionCategory },
        ]);

        backtrackSlots(
          nextRemaining,
          [
            ...chosen,
            {
              serviceId: service.id,
              functionId: chosenSlot.functionId,
              teamMemberId: id,
            },
          ],
          nextFnsMap,
          unfilled,
          bestUnfilledSoFar,
        );
      }

      // Allow leaving slot unfilled if zero candidates or when looking for pair-compatible fallback
      if (sortedCandidates.length === 0 || hardPairs.length > 0 || maxResults > 1) {
        backtrackSlots(nextRemaining, chosen, memberFns, unfilled + 1, bestUnfilledSoFar);
      }
    }

    backtrackSlots(allRemainingSlots, config.ministerAssignments, initialMemberFns, 0, {
      value: Number.POSITIVE_INFINITY,
    });
  }

  const allLineups = [...candidatesBySignature.values()].sort((a, b) => {
    const scoreLineup = (l: ServiceSearchResult) =>
      l.unfilledCount * 1_000_000 +
      l.softPenalty * 10_000 +
      l.overlapPenalty +
      l.secondaryCount * profile.secondaryWeight +
      l.doubleDutyCount * profile.doubleDutyWeight;
    const cmp = scoreLineup(a) - scoreLineup(b);
    if (cmp !== 0) {
      return cmp;
    }
    return buildCanonicalScheduleSignature(a.assignments).localeCompare(
      buildCanonicalScheduleSignature(b.assignments),
    );
  });

  if (allLineups.length === 0) {
    return [
      {
        assignments: [],
        unfilledCount:
          ministerAtomicSlots.length +
          otherAtomicSlots.length +
          vocalInfo.quotas.male +
          vocalInfo.quotas.female +
          vocalInfo.quotas.any,
        softPenalty: 0,
        secondaryCount: 0,
        doubleDutyCount: 0,
        overlapPenalty: 0,
        participatingMembers: new Set(),
        ministerMembers: new Set(),
      },
    ];
  }

  return allLineups.slice(0, maxResults);
}

function computeWorkloadMetrics(
  counts: Map<string, number>,
  eligibleMemberIds: string[],
): { spread: number; sumSquares: number } {
  if (eligibleMemberIds.length === 0) {
    return { spread: 0, sumSquares: 0 };
  }
  let min = Number.POSITIVE_INFINITY;
  let max = 0;
  let sumSquares = 0;

  for (const id of eligibleMemberIds) {
    const c = counts.get(id) ?? 0;
    if (c < min) {
      min = c;
    }
    if (c > max) {
      max = c;
    }
    sumSquares += c * c;
  }

  return {
    spread: min === Number.POSITIVE_INFINITY ? 0 : max - min,
    sumSquares,
  };
}

function scoreBeamState(
  state: BeamState,
  eligibleMemberIds: string[],
  profile: ProfileWeights,
): number {
  const { spread, sumSquares } = computeWorkloadMetrics(
    state.memberServiceCounts,
    eligibleMemberIds,
  );
  return (
    state.unfilledCount * 1_000_000 +
    state.softPenalty * 10_000 +
    state.overlapPenalty +
    spread * profile.workloadSpreadWeight +
    sumSquares * profile.workloadVarianceWeight +
    state.secondaryCount * profile.secondaryWeight +
    state.doubleDutyCount * profile.doubleDutyWeight
  );
}

function runBeamSearchForProfile(
  services: SolverServiceInput[],
  indexedRoster: IndexedRosterMember[],
  memberById: Map<string, IndexedRosterMember>,
  constraints: IndexedConstraints,
  profile: ProfileWeights,
  avoidAssignments: Set<string>,
  avoidMinisterServices: Set<string>,
): BeamState[] {
  const eligibleMemberIds = indexedRoster
    .filter((im) => im.member.skills.length > 0)
    .map((im) => im.member.teamMemberId);

  let beam: BeamState[] = [
    {
      assignments: [],
      memberServiceCounts: new Map<string, number>(),
      unfilledCount: 0,
      softPenalty: 0,
      secondaryCount: 0,
      doubleDutyCount: 0,
      overlapPenalty: 0,
      signature: '',
    },
  ];

  const BEAM_WIDTH = 8;
  const LINEUPS_PER_SERVICE = 5;

  for (const service of services) {
    const nextCandidates = new Map<string, BeamState>();

    for (const state of beam) {
      const lineups = findBestServiceLineups(
        service,
        indexedRoster,
        memberById,
        constraints,
        state.memberServiceCounts,
        profile,
        avoidAssignments,
        avoidMinisterServices,
        LINEUPS_PER_SERVICE,
      );

      for (const lineup of lineups) {
        const nextCounts = new Map(state.memberServiceCounts);
        for (const memberId of lineup.participatingMembers) {
          nextCounts.set(memberId, (nextCounts.get(memberId) ?? 0) + 1);
        }

        const nextAssignments = [...state.assignments, ...lineup.assignments];
        const nextSignature = buildCanonicalScheduleSignature(nextAssignments);

        const candidateState: BeamState = {
          assignments: nextAssignments,
          memberServiceCounts: nextCounts,
          unfilledCount: state.unfilledCount + lineup.unfilledCount,
          softPenalty: state.softPenalty + lineup.softPenalty,
          secondaryCount: state.secondaryCount + lineup.secondaryCount,
          doubleDutyCount: state.doubleDutyCount + lineup.doubleDutyCount,
          overlapPenalty: state.overlapPenalty + lineup.overlapPenalty,
          signature: nextSignature,
        };

        const existing = nextCandidates.get(nextSignature);
        if (
          !existing ||
          scoreBeamState(candidateState, eligibleMemberIds, profile) <
            scoreBeamState(existing, eligibleMemberIds, profile)
        ) {
          nextCandidates.set(nextSignature, candidateState);
        }
      }
    }

    beam = [...nextCandidates.values()]
      .sort((a, b) => {
        const cmp =
          scoreBeamState(a, eligibleMemberIds, profile) -
          scoreBeamState(b, eligibleMemberIds, profile);
        if (cmp !== 0) {
          return cmp;
        }
        return a.signature.localeCompare(b.signature);
      })
      .slice(0, BEAM_WIDTH);
  }

  return beam;
}

function explainUnfilledSlotReasons(
  service: SolverServiceInput,
  functionId: string,
  functionCategory: WorshipFunctionCategory,
  vocalGender: WorshipSlotGender,
  indexedRoster: IndexedRosterMember[],
  constraints: IndexedConstraints,
  distinctServicesByMember: Map<string, Set<string>>,
  assignedInServiceByMember: Map<
    string,
    Array<{ functionId: string; category: WorshipFunctionCategory }>
  >,
): string[] {
  const reasons = new Set<string>();
  const skilledMembers = indexedRoster.filter((im) => im.skillByFunctionId.has(functionId));

  if (skilledMembers.length === 0) {
    reasons.add('Nenhum membro ativo da equipe possui esta função cadastrada.');
    return [...reasons];
  }

  const genderCompatible =
    functionCategory === WorshipFunctionCategory.VOCAL
      ? skilledMembers.filter((im) => doesVocalMemberMatchSlotGender(im.member.gender, vocalGender))
      : skilledMembers;

  if (genderCompatible.length === 0) {
    if (
      skilledMembers.some((im) => im.member.gender === null) &&
      (vocalGender === WorshipSlotGender.MALE || vocalGender === WorshipSlotGender.FEMALE)
    ) {
      reasons.add('Há membros vocais sem gênero cadastrado no perfil em Pessoas.');
    } else {
      reasons.add('Nenhum membro habilitado corresponde ao gênero configurado para esta vaga.');
    }
    return [...reasons];
  }

  let blockedByUnavail = 0;
  let blockedByMax = 0;
  let blockedByPair = 0;
  let blockedByCombo = 0;

  const hardPairs = constraints.allConstraints.filter(
    (c) =>
      c.type === WorshipConstraintType.PAIR_WITH_MEMBER &&
      c.severity === WorshipConstraintSeverity.HARD,
  );

  for (const im of genderCompatible) {
    const id = im.member.teamMemberId;
    if (constraints.hardUnavailable.get(id)?.has(service.id)) {
      blockedByUnavail += 1;
      continue;
    }

    const memberServices = distinctServicesByMember.get(id) ?? new Set<string>();
    const hardMax = constraints.hardMaxServices.get(id);
    if (
      hardMax !== undefined &&
      !memberServices.has(service.id) &&
      memberServices.size >= hardMax
    ) {
      blockedByMax += 1;
      continue;
    }

    const currentFns = assignedInServiceByMember.get(id) ?? [];
    if (
      currentFns.length > 0 &&
      !canMemberTakeFunctionInService(im, functionId, functionCategory, currentFns)
    ) {
      blockedByCombo += 1;
      continue;
    }

    const hasHardPair = hardPairs.some(
      (p) =>
        (p.teamMemberId === id && p.pairMode === WorshipPairMode.DEPENDENCY) ||
        ((p.teamMemberId === id || p.targetTeamMemberId === id) &&
          p.pairMode === WorshipPairMode.SYMMETRIC),
    );
    if (hasHardPair) {
      blockedByPair += 1;
    }
  }

  if (blockedByUnavail > 0) {
    reasons.add('Membros habilitados marcaram indisponibilidade obrigatória neste culto.');
  }
  if (blockedByMax > 0) {
    reasons.add('Membros habilitados atingiram o limite mensal obrigatório de cultos.');
  }
  if (blockedByPair > 0) {
    reasons.add(
      'Vínculo obrigatório (Sempre juntos / Só vou se X for) impediu o encaixe neste culto.',
    );
  }
  if (blockedByCombo > 0) {
    reasons.add(
      'Membros disponíveis já estão em outra função sem combinação simultânea permitida.',
    );
  }
  if (reasons.size === 0) {
    reasons.add('Sem membro disponível compatível com todas as regras deste culto.');
  }

  return [...reasons];
}

/**
 * Evaluates full explainable diagnostics on any schedule assignment list
 * (solver candidates or leader manual edits). Pure and deterministic.
 */
export function evaluateScheduleDiagnostics(
  input: SolveWorshipScheduleInput,
  assignments: SolverAssignmentInput[],
): WorshipScheduleDiagnosticsDto {
  const services = sortServicesDeterministically(input.services);
  const functions = sortFunctionsDeterministically(input.functions);
  const functionById = new Map(functions.map((fn) => [fn.id, fn]));
  const indexedRoster = indexRoster(input.roster);
  const memberById = new Map(indexedRoster.map((im) => [im.member.teamMemberId, im]));
  const constraints = indexConstraints(input.constraints);

  const unfilledSlots: WorshipUnfilledSlotDiagnosticDto[] = [];
  const hardViolations: WorshipConstraintViolationDiagnosticDto[] = [];
  const softViolations: WorshipConstraintViolationDiagnosticDto[] = [];
  const warnings: WorshipDiagnosticWarningDto[] = [];
  const suggestions = new Set<string>();

  const distinctServicesByMember = new Map<string, Set<string>>();
  const assignmentCountByMember = new Map<string, number>();
  const primaryCountByMember = new Map<string, number>();
  const secondaryCountByMember = new Map<string, number>();

  for (const item of assignments) {
    const svcSet = distinctServicesByMember.get(item.teamMemberId) ?? new Set<string>();
    svcSet.add(item.serviceId);
    distinctServicesByMember.set(item.teamMemberId, svcSet);
    assignmentCountByMember.set(
      item.teamMemberId,
      (assignmentCountByMember.get(item.teamMemberId) ?? 0) + 1,
    );

    const im = memberById.get(item.teamMemberId);
    const skill = im?.skillByFunctionId.get(item.functionId);
    if (skill?.priority === WorshipSkillPriority.PRIMARY) {
      primaryCountByMember.set(
        item.teamMemberId,
        (primaryCountByMember.get(item.teamMemberId) ?? 0) + 1,
      );
    } else if (skill?.priority === WorshipSkillPriority.SECONDARY) {
      secondaryCountByMember.set(
        item.teamMemberId,
        (secondaryCountByMember.get(item.teamMemberId) ?? 0) + 1,
      );
    }
  }

  // Warn once per vocal-skilled member missing gender if any service has M/F vocal slots
  const hasGenderedVocalSlots = services.some((s) =>
    s.slots.some(
      (sl) =>
        sl.functionCategory === WorshipFunctionCategory.VOCAL &&
        (sl.vocalGender === WorshipSlotGender.MALE ||
          sl.vocalGender === WorshipSlotGender.FEMALE) &&
        sl.requiredCount > 0,
    ),
  );
  if (hasGenderedVocalSlots) {
    for (const im of indexedRoster) {
      const hasVocalSkill = im.member.skills.some(
        (sk) => sk.category === WorshipFunctionCategory.VOCAL,
      );
      if (hasVocalSkill && im.member.gender === null) {
        warnings.push({
          code: 'VOCALIST_MISSING_GENDER',
          teamMemberId: im.member.teamMemberId,
          message: `${im.displayName} possui função Vocal, mas está sem gênero definido em Pessoas (só pode ocupar vaga Indiferente).`,
        });
        suggestions.add(
          `Preencha o gênero de ${im.displayName} no diretório de Pessoas para liberá-lo(a) nas cotas vocais M/F.`,
        );
      }
    }
  }

  const assignmentsByService = new Map<string, SolverAssignmentInput[]>();
  for (const item of assignments) {
    const list = assignmentsByService.get(item.serviceId) ?? [];
    list.push(item);
    assignmentsByService.set(item.serviceId, list);
  }

  for (const service of services) {
    const svcAssignments = [...(assignmentsByService.get(service.id) ?? [])].sort((a, b) =>
      assignmentKey(a).localeCompare(assignmentKey(b)),
    );
    const assignedInServiceByMember = new Map<
      string,
      Array<{ functionId: string; category: WorshipFunctionCategory; functionName: string }>
    >();

    const assignedMinisters: Array<{ gender: PersonGender | null; teamMemberId: string }> = [];

    for (const item of svcAssignments) {
      const im = memberById.get(item.teamMemberId);
      const fn = functionById.get(item.functionId);
      const fnCategory = fn?.category ?? WorshipFunctionCategory.INSTRUMENT;
      const fnName = fn?.name ?? 'Função';
      const memberLabel = im?.displayName ?? 'Membro';

      if (im && !im.skillByFunctionId.has(item.functionId)) {
        warnings.push({
          code: 'MISSING_SKILL',
          serviceId: service.id,
          teamMemberId: item.teamMemberId,
          functionId: item.functionId,
          message: `${memberLabel} foi escalado(a) em ${fnName} (${service.title}) sem ter essa habilidade cadastrada.`,
        });
      }

      if (fnCategory === WorshipFunctionCategory.MINISTER) {
        assignedMinisters.push({
          gender: im?.member.gender ?? null,
          teamMemberId: item.teamMemberId,
        });
      }

      const list = assignedInServiceByMember.get(item.teamMemberId) ?? [];
      list.push({ functionId: item.functionId, category: fnCategory, functionName: fnName });
      assignedInServiceByMember.set(item.teamMemberId, list);
    }

    // Check simultaneous combinations / redundant Minister+Vocal
    for (const [memberId, fns] of assignedInServiceByMember.entries()) {
      const im = memberById.get(memberId);
      const memberLabel = im?.displayName ?? 'Membro';
      const hasMinister = fns.some((f) => f.category === WorshipFunctionCategory.MINISTER);
      const hasVocal = fns.some((f) => f.category === WorshipFunctionCategory.VOCAL);

      if (hasMinister && hasVocal) {
        warnings.push({
          code: 'REDUNDANT_MINISTER_VOCAL',
          serviceId: service.id,
          teamMemberId: memberId,
          message: `${memberLabel} está simultaneamente como Ministro e Vocal em ${service.title} (o Ministro já conta na cota vocal).`,
        });
      }

      if (fns.length > 2) {
        warnings.push({
          code: 'UNALLOWED_COMBINATION',
          serviceId: service.id,
          teamMemberId: memberId,
          message: `${memberLabel} está acumulando ${fns.length} funções em ${service.title}.`,
        });
      } else if (fns.length === 2 && !(hasMinister && hasVocal)) {
        const pair = canonicalPairKey(fns[0]!.functionId, fns[1]!.functionId);
        if (!im?.allowedPairs.has(pair)) {
          warnings.push({
            code: 'UNALLOWED_COMBINATION',
            serviceId: service.id,
            teamMemberId: memberId,
            message: `${memberLabel} está acumulando ${fns[0]!.functionName} + ${fns[1]!.functionName} em ${service.title} sem combinação simultânea cadastrada.`,
          });
        }
      }
    }

    // Non-VOCAL slots check
    const sortedSlots = [...service.slots].sort((a, b) => {
      if (a.functionDisplayOrder !== b.functionDisplayOrder) {
        return a.functionDisplayOrder - b.functionDisplayOrder;
      }
      if (a.functionId !== b.functionId) {
        return a.functionId.localeCompare(b.functionId);
      }
      return a.vocalGender.localeCompare(b.vocalGender);
    });

    for (const slot of sortedSlots) {
      if (slot.functionCategory === WorshipFunctionCategory.VOCAL) {
        continue;
      }
      const assignedCount = svcAssignments.filter((a) => a.functionId === slot.functionId).length;
      if (assignedCount < slot.requiredCount) {
        const missingCount = slot.requiredCount - assignedCount;
        const reasons = explainUnfilledSlotReasons(
          service,
          slot.functionId,
          slot.functionCategory,
          slot.vocalGender,
          indexedRoster,
          constraints,
          distinctServicesByMember,
          assignedInServiceByMember,
        );
        unfilledSlots.push({
          serviceId: service.id,
          serviceTitle: service.title,
          serviceDate: service.serviceDate,
          startTime: service.startTime,
          functionId: slot.functionId,
          functionName: slot.functionName,
          vocalGender: slot.vocalGender,
          requiredCount: slot.requiredCount,
          effectiveRequiredCount: slot.requiredCount,
          assignedCount,
          missingCount,
          reasons,
        });
      }
    }

    // VOCAL slots check with Minister -> Vocal gender deduction
    const vocalInfo = aggregateServiceVocalSlots(service);
    if (vocalInfo.primaryVocalFunction) {
      const configuredTotal =
        vocalInfo.quotas.male + vocalInfo.quotas.female + vocalInfo.quotas.any;
      const effective = computeEffectiveVocalQuotas(vocalInfo.quotas, assignedMinisters);

      const vocalAssignments = svcAssignments.filter((a) => {
        const fn = functionById.get(a.functionId);
        return fn?.category === WorshipFunctionCategory.VOCAL;
      });

      let remMale = effective.male;
      let remFemale = effective.female;
      let remAny = effective.any;

      let assignedMaleCount = 0;
      let assignedFemaleCount = 0;
      let assignedAnyCount = 0;
      let overflowCount = 0;

      for (const va of vocalAssignments) {
        const im = memberById.get(va.teamMemberId);
        const gender = im?.member.gender ?? null;
        if (gender === PersonGender.MALE) {
          if (remMale > 0) {
            remMale -= 1;
            assignedMaleCount += 1;
          } else if (remAny > 0) {
            remAny -= 1;
            assignedAnyCount += 1;
          } else {
            overflowCount += 1;
          }
        } else if (gender === PersonGender.FEMALE) {
          if (remFemale > 0) {
            remFemale -= 1;
            assignedFemaleCount += 1;
          } else if (remAny > 0) {
            remAny -= 1;
            assignedAnyCount += 1;
          } else {
            overflowCount += 1;
          }
        } else if (remAny > 0) {
          remAny -= 1;
          assignedAnyCount += 1;
        } else {
          overflowCount += 1;
        }
      }

      if (
        overflowCount > 0 ||
        (configuredTotal > 0 && assignedMinisters.length > configuredTotal)
      ) {
        warnings.push({
          code: 'VOCAL_QUOTA_EXCEEDED',
          serviceId: service.id,
          functionId: vocalInfo.primaryVocalFunction.functionId,
          message: `A cota vocal configurada para ${service.title} foi excedida (considerando o abatimento automático do Ministro de Louvor).`,
        });
      }

      const pushVocalUnfilled = (
        gender: WorshipSlotGender,
        configuredReq: number,
        effectiveReq: number,
        assignedCnt: number,
        missingCnt: number,
      ) => {
        if (missingCnt <= 0) {
          return;
        }
        unfilledSlots.push({
          serviceId: service.id,
          serviceTitle: service.title,
          serviceDate: service.serviceDate,
          startTime: service.startTime,
          functionId: vocalInfo.primaryVocalFunction!.functionId,
          functionName: vocalInfo.primaryVocalFunction!.functionName,
          vocalGender: gender,
          requiredCount: configuredReq,
          effectiveRequiredCount: effectiveReq,
          assignedCount: assignedCnt,
          missingCount: missingCnt,
          reasons: explainUnfilledSlotReasons(
            service,
            vocalInfo.primaryVocalFunction!.functionId,
            WorshipFunctionCategory.VOCAL,
            gender,
            indexedRoster,
            constraints,
            distinctServicesByMember,
            assignedInServiceByMember,
          ),
        });
      };

      pushVocalUnfilled(
        WorshipSlotGender.MALE,
        vocalInfo.quotas.male,
        effective.male,
        assignedMaleCount,
        remMale,
      );
      pushVocalUnfilled(
        WorshipSlotGender.FEMALE,
        vocalInfo.quotas.female,
        effective.female,
        assignedFemaleCount,
        remFemale,
      );
      pushVocalUnfilled(
        WorshipSlotGender.ANY,
        vocalInfo.quotas.any,
        effective.any,
        assignedAnyCount,
        remAny,
      );
    }
  }

  // Evaluate constraints across services
  const serviceById = new Map(services.map((s) => [s.id, s]));
  for (const constraint of constraints.allConstraints) {
    const owner = memberById.get(constraint.teamMemberId);
    const ownerName = owner?.displayName ?? 'Membro';
    const memberServices =
      distinctServicesByMember.get(constraint.teamMemberId) ?? new Set<string>();
    const targetList =
      constraint.severity === WorshipConstraintSeverity.HARD ? hardViolations : softViolations;

    if (
      constraint.type === WorshipConstraintType.UNAVAILABLE_SERVICE &&
      constraint.serviceId &&
      memberServices.has(constraint.serviceId)
    ) {
      const svc = serviceById.get(constraint.serviceId);
      targetList.push({
        code:
          constraint.severity === WorshipConstraintSeverity.HARD
            ? 'UNAVAILABLE_HARD'
            : 'UNAVAILABLE_SOFT',
        serviceId: constraint.serviceId,
        teamMemberId: constraint.teamMemberId,
        constraintId: constraint.id,
        message: `${ownerName} foi escalado(a) em ${svc?.title ?? 'culto'} apesar da ${
          constraint.severity === WorshipConstraintSeverity.HARD
            ? 'indisponibilidade obrigatória'
            : 'preferência de evitar este culto'
        }.`,
      });
    } else if (
      constraint.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH &&
      constraint.maxServices !== null &&
      memberServices.size > constraint.maxServices
    ) {
      targetList.push({
        code:
          constraint.severity === WorshipConstraintSeverity.HARD
            ? 'MAX_SERVICES_HARD'
            : 'MAX_SERVICES_SOFT',
        teamMemberId: constraint.teamMemberId,
        constraintId: constraint.id,
        message: `${ownerName} foi escalado(a) em ${memberServices.size} cultos (limite de ${constraint.maxServices}).`,
      });
    } else if (
      constraint.type === WorshipConstraintType.PAIR_WITH_MEMBER &&
      constraint.targetTeamMemberId &&
      constraint.pairMode
    ) {
      const targetMember = memberById.get(constraint.targetTeamMemberId);
      const targetName = targetMember?.displayName ?? 'colega';
      const targetServices =
        distinctServicesByMember.get(constraint.targetTeamMemberId) ?? new Set<string>();

      for (const svc of services) {
        const ownerIn = memberServices.has(svc.id);
        const targetIn = targetServices.has(svc.id);
        const violated =
          constraint.pairMode === WorshipPairMode.SYMMETRIC
            ? ownerIn !== targetIn
            : ownerIn && !targetIn;

        if (violated) {
          targetList.push({
            code:
              constraint.severity === WorshipConstraintSeverity.HARD ? 'PAIR_HARD' : 'PAIR_SOFT',
            serviceId: svc.id,
            teamMemberId: constraint.teamMemberId,
            constraintId: constraint.id,
            message:
              constraint.pairMode === WorshipPairMode.SYMMETRIC
                ? `${ownerName} e ${targetName} tinham vínculo "Sempre juntos" em ${svc.title}.`
                : `${ownerName} tinha vínculo "Só vou se ${targetName} for" em ${svc.title}.`,
          });
        }
      }
    }
  }

  if (unfilledSlots.length > 0) {
    const hasHardUnavail = constraints.allConstraints.some(
      (c) =>
        c.type === WorshipConstraintType.UNAVAILABLE_SERVICE &&
        c.severity === WorshipConstraintSeverity.HARD,
    );
    const hasHardMax = constraints.allConstraints.some(
      (c) =>
        c.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH &&
        c.severity === WorshipConstraintSeverity.HARD,
    );
    const hasHardPair = constraints.allConstraints.some(
      (c) =>
        c.type === WorshipConstraintType.PAIR_WITH_MEMBER &&
        c.severity === WorshipConstraintSeverity.HARD,
    );

    if (hasHardMax) {
      suggestions.add(
        'Considere flexibilizar algum limite mensal obrigatório (HARD → SOFT) para reduzir vagas descobertas.',
      );
    }
    if (hasHardPair) {
      suggestions.add(
        'Revise os vínculos obrigatórios entre membros caso estejam bloqueando o encaixe em cultos com equipe reduzida.',
      );
    }
    if (hasHardUnavail) {
      suggestions.add(
        'Verifique se alguma indisponibilidade obrigatória pode virar preferência (SOFT) ou ajuste a quantidade de vagas do culto.',
      );
    }
    suggestions.add(
      'Você também pode cadastrar combinações simultâneas permitidas na Equipe de Louvor para ampliar as opções do motor.',
    );
  }

  const memberWorkloads: WorshipMemberWorkloadDto[] = indexedRoster.map((im) => ({
    teamMemberId: im.member.teamMemberId,
    memberName: im.displayName,
    serviceCount: distinctServicesByMember.get(im.member.teamMemberId)?.size ?? 0,
    assignmentCount: assignmentCountByMember.get(im.member.teamMemberId) ?? 0,
    primaryCount: primaryCountByMember.get(im.member.teamMemberId) ?? 0,
    secondaryCount: secondaryCountByMember.get(im.member.teamMemberId) ?? 0,
  }));

  return {
    unfilledSlots,
    hardViolations,
    softViolations,
    warnings,
    suggestions: [...suggestions],
    memberWorkloads,
  };
}

/**
 * Deterministic pure solver generating up to 3 canonically deduplicated
 * options (A: Balanced without consecutive-service penalty, B: PRIMARY-first,
 * C: Rotation/Alternative) with explainable diagnostics.
 */
export function solveWorshipSchedule(input: SolveWorshipScheduleInput): WorshipSolverOptionDto[] {
  const services = sortServicesDeterministically(input.services);
  const functions = sortFunctionsDeterministically(input.functions);
  const functionById = new Map(functions.map((fn) => [fn.id, fn]));
  const indexedRoster = indexRoster(input.roster);
  const memberById = new Map(indexedRoster.map((im) => [im.member.teamMemberId, im]));
  const constraints = indexConstraints(input.constraints);
  const eligibleMemberIds = indexedRoster
    .filter((im) => im.member.skills.length > 0)
    .map((im) => im.member.teamMemberId);

  const normalizedInput: SolveWorshipScheduleInput = {
    services,
    functions,
    roster: indexedRoster.map((im) => im.member),
    constraints: constraints.allConstraints,
  };

  const emittedSignatures = new Set<string>();
  const options: WorshipSolverOptionDto[] = [];

  const avoidAssignments = new Set<string>();
  const avoidMinisterServices = new Set<string>();

  const toOptionDto = (profile: ProfileWeights, state: BeamState): WorshipSolverOptionDto => {
    const diagnostics = evaluateScheduleDiagnostics(normalizedInput, state.assignments);
    const { spread } = computeWorkloadMetrics(state.memberServiceCounts, eligibleMemberIds);
    return {
      optionKey: profile.optionKey,
      label: profile.label,
      description: profile.description,
      assignments: state.assignments,
      diagnostics,
      scoreBreakdown: {
        unfilledCount: diagnostics.unfilledSlots.reduce((acc, s) => acc + s.missingCount, 0),
        hardViolationCount: diagnostics.hardViolations.length,
        softViolationCount: diagnostics.softViolations.length,
        secondaryCount: state.secondaryCount,
        doubleDutyCount: state.doubleDutyCount,
        maxWorkloadSpread: spread,
      },
    };
  };

  const recordAvoidanceFromState = (state: BeamState) => {
    for (const asgn of state.assignments) {
      avoidAssignments.add(assignmentKey(asgn));
      const fn = functionById.get(asgn.functionId);
      if (fn?.category === WorshipFunctionCategory.MINISTER) {
        avoidMinisterServices.add(`${asgn.serviceId}:${asgn.teamMemberId}`);
      }
    }
  };

  // Option A: Balanced (explicitly ZERO penalty for consecutive services)
  const beamA = runBeamSearchForProfile(
    services,
    indexedRoster,
    memberById,
    constraints,
    OPTION_PROFILES[SolverOptionKey.A],
    new Set(),
    new Set(),
  );
  const bestA = beamA[0];
  if (bestA) {
    emittedSignatures.add(bestA.signature);
    recordAvoidanceFromState(bestA);
    options.push(toOptionDto(OPTION_PROFILES[SolverOptionKey.A], bestA));
  }

  // Option B: PRIMARY-first (never degrade unfilledCount or softPenalty just to differ)
  const beamB = runBeamSearchForProfile(
    services,
    indexedRoster,
    memberById,
    constraints,
    OPTION_PROFILES[SolverOptionKey.B],
    new Set(),
    new Set(),
  );
  const bestBFloor = beamB[0];
  const distinctB = bestBFloor
    ? beamB.find(
        (candidate) =>
          !emittedSignatures.has(candidate.signature) &&
          candidate.unfilledCount === bestBFloor.unfilledCount &&
          candidate.softPenalty === bestBFloor.softPenalty,
      )
    : undefined;
  if (distinctB) {
    emittedSignatures.add(distinctB.signature);
    recordAvoidanceFromState(distinctB);
    options.push(toOptionDto(OPTION_PROFILES[SolverOptionKey.B], distinctB));
  }

  // Option C: Rotation / Alternative against A & B (never degrade unfilledCount)
  const beamC = runBeamSearchForProfile(
    services,
    indexedRoster,
    memberById,
    constraints,
    OPTION_PROFILES[SolverOptionKey.C],
    avoidAssignments,
    avoidMinisterServices,
  );
  const bestCFloor = beamC[0];
  const distinctC = bestCFloor
    ? beamC.find(
        (candidate) =>
          !emittedSignatures.has(candidate.signature) &&
          candidate.unfilledCount === bestCFloor.unfilledCount,
      )
    : undefined;
  if (distinctC) {
    emittedSignatures.add(distinctC.signature);
    options.push(toOptionDto(OPTION_PROFILES[SolverOptionKey.C], distinctC));
  }

  return options;
}
