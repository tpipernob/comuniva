import {
  PersonGender,
  SolverOptionKey,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipPairMode,
  WorshipSkillPriority,
  WorshipSlotGender,
  WorshipTeamRole,
  type WorshipRosterMember,
} from '@comuniva/shared';
import {
  buildCanonicalScheduleSignature,
  computeEffectiveVocalQuotas,
  evaluateScheduleDiagnostics,
  solveWorshipSchedule,
  type SolveWorshipScheduleInput,
  type SolverFunctionInput,
  type SolverServiceInput,
} from './worship-scheduling.solver';

const FN_MINISTER = '00000000-0000-4000-8000-000000000001';
const FN_VOCAL = '00000000-0000-4000-8000-000000000002';
const FN_GUITAR = '00000000-0000-4000-8000-000000000003';
const FN_KEYS = '00000000-0000-4000-8000-000000000004';
const FN_DRUMS = '00000000-0000-4000-8000-000000000005';

const BASE_FUNCTIONS: SolverFunctionInput[] = [
  {
    id: FN_MINISTER,
    name: 'Ministro de Louvor',
    category: WorshipFunctionCategory.MINISTER,
    displayOrder: 10,
  },
  { id: FN_VOCAL, name: 'Vocal', category: WorshipFunctionCategory.VOCAL, displayOrder: 20 },
  { id: FN_GUITAR, name: 'Violão', category: WorshipFunctionCategory.INSTRUMENT, displayOrder: 30 },
  { id: FN_KEYS, name: 'Teclado', category: WorshipFunctionCategory.INSTRUMENT, displayOrder: 40 },
  { id: FN_DRUMS, name: 'Bateria', category: WorshipFunctionCategory.INSTRUMENT, displayOrder: 50 },
];

function makeService(
  id: string,
  serviceDate: string,
  slots: SolverServiceInput['slots'],
  title = 'Culto',
  startTime = '19:00',
): SolverServiceInput {
  return { id, title, serviceDate, startTime, slots };
}

function makeMember(
  id: string,
  name: string,
  gender: PersonGender | null,
  skills: Array<{ functionId: string; priority: WorshipSkillPriority }>,
  combos: Array<[string, string]> = [],
): WorshipRosterMember {
  const fnMap = new Map(BASE_FUNCTIONS.map((f) => [f.id, f]));
  return {
    teamMemberId: id,
    personId: `p-${id}`,
    fullName: name,
    displayName: name,
    gender,
    role: skills.some((s) => s.functionId === FN_MINISTER)
      ? WorshipTeamRole.MINISTER
      : WorshipTeamRole.MEMBER,
    skills: skills.map((s) => {
      const fn = fnMap.get(s.functionId)!;
      return {
        functionId: s.functionId,
        functionName: fn.name,
        category: fn.category,
        priority: s.priority,
      };
    }),
    allowedCombinations: combos.map(([a, b]) =>
      a < b ? { functionAId: a, functionBId: b } : { functionAId: b, functionBId: a },
    ),
  };
}

describe('computeEffectiveVocalQuotas', () => {
  it('deducts male, female, and fallback ANY vocal quotas for assigned ministers', () => {
    expect(
      computeEffectiveVocalQuotas({ male: 1, female: 2, any: 1 }, [{ gender: PersonGender.MALE }]),
    ).toEqual({ male: 0, female: 2, any: 1 });

    expect(
      computeEffectiveVocalQuotas({ male: 0, female: 1, any: 1 }, [
        { gender: PersonGender.MALE },
        { gender: PersonGender.FEMALE },
      ]),
    ).toEqual({ male: 0, female: 0, any: 0 });

    expect(computeEffectiveVocalQuotas({ male: 1, female: 1, any: 1 }, [{ gender: null }])).toEqual(
      { male: 1, female: 1, any: 0 },
    );
  });
});

describe('solveWorshipSchedule', () => {
  it('counts assigned MINISTER inside the vocal quota of their gender and prevents redundant MINISTER+VOCAL', () => {
    const svcId = 's-1';
    const mMinisterMale = makeMember('m-1', 'João', PersonGender.MALE, [
      { functionId: FN_MINISTER, priority: WorshipSkillPriority.PRIMARY },
      { functionId: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY },
    ]);
    const mVocalMale = makeMember('m-2', 'Lucas', PersonGender.MALE, [
      { functionId: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY },
    ]);
    const mVocalFemale = makeMember('m-3', 'Ana', PersonGender.FEMALE, [
      { functionId: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY },
    ]);

    const input: SolveWorshipScheduleInput = {
      functions: BASE_FUNCTIONS,
      services: [
        makeService(svcId, '2026-05-03', [
          {
            functionId: FN_MINISTER,
            functionName: 'Ministro de Louvor',
            functionCategory: WorshipFunctionCategory.MINISTER,
            functionDisplayOrder: 10,
            vocalGender: WorshipSlotGender.ANY,
            requiredCount: 1,
          },
          {
            functionId: FN_VOCAL,
            functionName: 'Vocal',
            functionCategory: WorshipFunctionCategory.VOCAL,
            functionDisplayOrder: 20,
            vocalGender: WorshipSlotGender.MALE,
            requiredCount: 1,
          },
          {
            functionId: FN_VOCAL,
            functionName: 'Vocal',
            functionCategory: WorshipFunctionCategory.VOCAL,
            functionDisplayOrder: 20,
            vocalGender: WorshipSlotGender.FEMALE,
            requiredCount: 1,
          },
        ]),
      ],
      roster: [mMinisterMale, mVocalMale, mVocalFemale],
      constraints: [],
    };

    const options = solveWorshipSchedule(input);
    expect(options.length).toBeGreaterThanOrEqual(1);
    const optA = options[0]!;
    expect(optA.scoreBreakdown.unfilledCount).toBe(0);
    // Minister João (MALE) took the 1 MALE vocal quota -> only Ana (FEMALE) is added as VOCAL
    expect(optA.assignments).toEqual(
      expect.arrayContaining([
        { serviceId: svcId, functionId: FN_MINISTER, teamMemberId: 'm-1' },
        { serviceId: svcId, functionId: FN_VOCAL, teamMemberId: 'm-3' },
      ]),
    );
    expect(optA.assignments).toHaveLength(2);
  });

  it('keeps vocalists with gender=null out of M/F slots and emits VOCALIST_MISSING_GENDER warning', () => {
    const svcId = 's-1';
    const mNoGender = makeMember('m-1', 'Cris', null, [
      { functionId: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY },
    ]);

    const options = solveWorshipSchedule({
      functions: BASE_FUNCTIONS,
      services: [
        makeService(svcId, '2026-05-03', [
          {
            functionId: FN_VOCAL,
            functionName: 'Vocal',
            functionCategory: WorshipFunctionCategory.VOCAL,
            functionDisplayOrder: 20,
            vocalGender: WorshipSlotGender.FEMALE,
            requiredCount: 1,
          },
        ]),
      ],
      roster: [mNoGender],
      constraints: [],
    });

    const opt = options[0]!;
    expect(opt.assignments).toHaveLength(0);
    expect(opt.diagnostics.unfilledSlots[0]?.reasons[0]).toContain('sem gênero');
    expect(opt.diagnostics.warnings.some((w) => w.code === 'VOCALIST_MISSING_GENDER')).toBe(true);
  });

  it('enforces PAIR_WITH_MEMBER HARD in SYMMETRIC (both or neither) and DEPENDENCY (owner needs target, target can go solo)', () => {
    const s1 = 's-1';
    const s2 = 's-2';
    const slotGuitar = {
      functionId: FN_GUITAR,
      functionName: 'Violão',
      functionCategory: WorshipFunctionCategory.INSTRUMENT,
      functionDisplayOrder: 30,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };
    const slotKeys = {
      functionId: FN_KEYS,
      functionName: 'Teclado',
      functionCategory: WorshipFunctionCategory.INSTRUMENT,
      functionDisplayOrder: 40,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };

    const mOwner = makeMember('m-owner', 'Pedro', PersonGender.MALE, [
      { functionId: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY },
    ]);
    const mTarget = makeMember('m-target', 'Sara', PersonGender.FEMALE, [
      { functionId: FN_KEYS, priority: WorshipSkillPriority.PRIMARY },
    ]);

    // Case 1: SYMMETRIC HARD + Target unavailable on s1 => neither enters s1, both enter s2
    const symOptions = solveWorshipSchedule({
      functions: BASE_FUNCTIONS,
      services: [
        makeService(s1, '2026-05-03', [slotGuitar, slotKeys]),
        makeService(s2, '2026-05-10', [slotGuitar, slotKeys]),
      ],
      roster: [mOwner, mTarget],
      constraints: [
        {
          id: 'c-unavail',
          teamMemberId: 'm-target',
          type: WorshipConstraintType.UNAVAILABLE_SERVICE,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: s1,
          maxServices: null,
          targetTeamMemberId: null,
          pairMode: null,
          reason: null,
        },
        {
          id: 'c-sym',
          teamMemberId: 'm-owner',
          type: WorshipConstraintType.PAIR_WITH_MEMBER,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: null,
          maxServices: null,
          targetTeamMemberId: 'm-target',
          pairMode: WorshipPairMode.SYMMETRIC,
          reason: 'Casal',
        },
      ],
    });

    const symA = symOptions[0]!;
    expect(symA.assignments.filter((a) => a.serviceId === s1)).toHaveLength(0);
    expect(symA.assignments.filter((a) => a.serviceId === s2)).toHaveLength(2);
    expect(symA.diagnostics.hardViolations).toHaveLength(0);

    // Case 2: DEPENDENCY HARD + Owner unavailable on s1 => Target CAN go solo on s1, both go on s2
    const depOptions = solveWorshipSchedule({
      functions: BASE_FUNCTIONS,
      services: [
        makeService(s1, '2026-05-03', [slotGuitar, slotKeys]),
        makeService(s2, '2026-05-10', [slotGuitar, slotKeys]),
      ],
      roster: [mOwner, mTarget],
      constraints: [
        {
          id: 'c-unavail-owner',
          teamMemberId: 'm-owner',
          type: WorshipConstraintType.UNAVAILABLE_SERVICE,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: s1,
          maxServices: null,
          targetTeamMemberId: null,
          pairMode: null,
          reason: null,
        },
        {
          id: 'c-dep',
          teamMemberId: 'm-owner',
          type: WorshipConstraintType.PAIR_WITH_MEMBER,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: null,
          maxServices: null,
          targetTeamMemberId: 'm-target',
          pairMode: WorshipPairMode.DEPENDENCY,
          reason: 'Carona',
        },
      ],
    });

    const depA = depOptions[0]!;
    expect(depA.assignments.filter((a) => a.serviceId === s1)).toEqual([
      { serviceId: s1, functionId: FN_KEYS, teamMemberId: 'm-target' },
    ]);
    expect(depA.assignments.filter((a) => a.serviceId === s2)).toHaveLength(2);
    expect(depA.diagnostics.hardViolations).toHaveLength(0);
  });

  it('counts MAX_SERVICES_PER_MONTH by distinct services even when a member holds 2 simultaneous functions', () => {
    const s1 = 's-1';
    const s2 = 's-2';
    const slotGuitar = {
      functionId: FN_GUITAR,
      functionName: 'Violão',
      functionCategory: WorshipFunctionCategory.INSTRUMENT,
      functionDisplayOrder: 30,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };
    const slotVocalAny = {
      functionId: FN_VOCAL,
      functionName: 'Vocal',
      functionCategory: WorshipFunctionCategory.VOCAL,
      functionDisplayOrder: 20,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };

    const mCombo = makeMember(
      'm-1',
      'Tiago',
      PersonGender.MALE,
      [
        { functionId: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY },
        { functionId: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY },
      ],
      [[FN_GUITAR, FN_VOCAL]],
    );

    const options = solveWorshipSchedule({
      functions: BASE_FUNCTIONS,
      services: [
        makeService(s1, '2026-05-03', [slotGuitar, slotVocalAny]),
        makeService(s2, '2026-05-10', [slotGuitar, slotVocalAny]),
      ],
      roster: [mCombo],
      constraints: [
        {
          id: 'c-max-1',
          teamMemberId: 'm-1',
          type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: null,
          maxServices: 1,
          targetTeamMemberId: null,
          pairMode: null,
          reason: null,
        },
      ],
    });

    const opt = options[0]!;
    expect(opt.diagnostics.hardViolations).toHaveLength(0);
    // Should fill BOTH functions on 1 distinct service (serviceCount = 1, assignmentCount = 2)
    expect(opt.assignments).toHaveLength(2);
    expect(new Set(opt.assignments.map((a) => a.serviceId)).size).toBe(1);
    expect(opt.diagnostics.memberWorkloads[0]?.serviceCount).toBe(1);
    expect(opt.diagnostics.memberWorkloads[0]?.assignmentCount).toBe(2);
  });

  it('Option A explicitly does NOT penalize consecutive services', () => {
    const slotDrums = {
      functionId: FN_DRUMS,
      functionName: 'Bateria',
      functionCategory: WorshipFunctionCategory.INSTRUMENT,
      functionDisplayOrder: 50,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };
    const d1 = makeMember('d-1', 'Baterista 1', PersonGender.MALE, [
      { functionId: FN_DRUMS, priority: WorshipSkillPriority.PRIMARY },
    ]);
    const d2 = makeMember('d-2', 'Baterista 2', PersonGender.MALE, [
      { functionId: FN_DRUMS, priority: WorshipSkillPriority.PRIMARY },
    ]);

    // 4 services; d2 can ONLY serve on s1 and s2 (so d1 must take s3 and s4 consecutively, or d2 takes s1+s2 consecutively)
    // With zero consecutive penalty, Option A balances 2 vs 2 cleanly with zero soft violations.
    const options = solveWorshipSchedule({
      functions: BASE_FUNCTIONS,
      services: [
        makeService('s-1', '2026-05-03', [slotDrums]),
        makeService('s-2', '2026-05-10', [slotDrums]),
        makeService('s-3', '2026-05-17', [slotDrums]),
        makeService('s-4', '2026-05-24', [slotDrums]),
      ],
      roster: [d1, d2],
      constraints: [
        {
          id: 'c-1',
          teamMemberId: 'd-2',
          type: WorshipConstraintType.UNAVAILABLE_SERVICE,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: 's-3',
          maxServices: null,
          targetTeamMemberId: null,
          pairMode: null,
          reason: null,
        },
        {
          id: 'c-2',
          teamMemberId: 'd-2',
          type: WorshipConstraintType.UNAVAILABLE_SERVICE,
          severity: WorshipConstraintSeverity.HARD,
          serviceId: 's-4',
          maxServices: null,
          targetTeamMemberId: null,
          pairMode: null,
          reason: null,
        },
      ],
    });

    const optA = options[0]!;
    expect(optA.optionKey).toBe(SolverOptionKey.A);
    expect(optA.scoreBreakdown.unfilledCount).toBe(0);
    expect(optA.scoreBreakdown.maxWorkloadSpread).toBe(0);
    expect(optA.scoreBreakdown.softViolationCount).toBe(0);
    // And verify directly via evaluateScheduleDiagnostics that consecutive vs alternating yields zero violation difference
    const consecutiveDiag = evaluateScheduleDiagnostics(
      {
        functions: BASE_FUNCTIONS,
        services: [
          makeService('s-1', '2026-05-03', [slotDrums]),
          makeService('s-2', '2026-05-10', [slotDrums]),
        ],
        roster: [d1],
        constraints: [],
      },
      [
        { serviceId: 's-1', functionId: FN_DRUMS, teamMemberId: 'd-1' },
        { serviceId: 's-2', functionId: FN_DRUMS, teamMemberId: 'd-1' },
      ],
    );
    expect(consecutiveDiag.softViolations).toHaveLength(0);
    expect(consecutiveDiag.warnings).toHaveLength(0);
  });

  it('generates distinct Options A (balanced), B (PRIMARY-first), and C (rotation) and deduplicates when space is small', () => {
    const slotGuitar = {
      functionId: FN_GUITAR,
      functionName: 'Violão',
      functionCategory: WorshipFunctionCategory.INSTRUMENT,
      functionDisplayOrder: 30,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };
    const slotKeys = {
      functionId: FN_KEYS,
      functionName: 'Teclado',
      functionCategory: WorshipFunctionCategory.INSTRUMENT,
      functionDisplayOrder: 40,
      vocalGender: WorshipSlotGender.ANY,
      requiredCount: 1,
    };

    const g1 = makeMember('m-1', 'Guitarrista 1', PersonGender.MALE, [
      { functionId: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY },
      { functionId: FN_KEYS, priority: WorshipSkillPriority.SECONDARY },
    ]);
    const g2 = makeMember('m-2', 'Guitarrista 2', PersonGender.MALE, [
      { functionId: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY },
      { functionId: FN_KEYS, priority: WorshipSkillPriority.PRIMARY },
    ]);
    const k1 = makeMember('m-3', 'Tecladista 1', PersonGender.FEMALE, [
      { functionId: FN_KEYS, priority: WorshipSkillPriority.PRIMARY },
      { functionId: FN_GUITAR, priority: WorshipSkillPriority.SECONDARY },
    ]);

    const input: SolveWorshipScheduleInput = {
      functions: BASE_FUNCTIONS,
      services: [
        makeService('s-1', '2026-05-03', [slotGuitar, slotKeys]),
        makeService('s-2', '2026-05-10', [slotGuitar, slotKeys]),
      ],
      roster: [g1, g2, k1],
      constraints: [],
    };

    const firstRun = solveWorshipSchedule(input);
    const secondRun = solveWorshipSchedule(input);

    // Strict bit-for-bit determinism
    expect(firstRun).toEqual(secondRun);
    expect(firstRun.length).toBeGreaterThanOrEqual(2);

    // Signatures must all be unique
    const signatures = firstRun.map((opt) => buildCanonicalScheduleSignature(opt.assignments));
    expect(new Set(signatures).size).toBe(signatures.length);

    // Deduplication check on tiny 1-solution problem
    const singleMemberOptions = solveWorshipSchedule({
      functions: BASE_FUNCTIONS,
      services: [makeService('s-1', '2026-05-03', [slotGuitar])],
      roster: [
        makeMember('m-only', 'Único', PersonGender.MALE, [
          { functionId: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY },
        ]),
      ],
      constraints: [],
    });
    expect(singleMemberOptions).toHaveLength(1);
    expect(singleMemberOptions[0]?.optionKey).toBe(SolverOptionKey.A);
  });

  it('evaluates manual edits freely and emits non-blocking violations, warnings, and suggestions', () => {
    const svcId = 's-1';
    const m1 = makeMember('m-1', 'Rafael', PersonGender.MALE, [
      { functionId: FN_MINISTER, priority: WorshipSkillPriority.PRIMARY },
      { functionId: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY },
    ]);
    const m2 = makeMember('m-2', 'Bia', PersonGender.FEMALE, [
      { functionId: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY },
    ]);

    const diag = evaluateScheduleDiagnostics(
      {
        functions: BASE_FUNCTIONS,
        services: [
          makeService(svcId, '2026-05-03', [
            {
              functionId: FN_MINISTER,
              functionName: 'Ministro de Louvor',
              functionCategory: WorshipFunctionCategory.MINISTER,
              functionDisplayOrder: 10,
              vocalGender: WorshipSlotGender.ANY,
              requiredCount: 1,
            },
            {
              functionId: FN_VOCAL,
              functionName: 'Vocal',
              functionCategory: WorshipFunctionCategory.VOCAL,
              functionDisplayOrder: 20,
              vocalGender: WorshipSlotGender.MALE,
              requiredCount: 1,
            },
            {
              functionId: FN_GUITAR,
              functionName: 'Violão',
              functionCategory: WorshipFunctionCategory.INSTRUMENT,
              functionDisplayOrder: 30,
              vocalGender: WorshipSlotGender.ANY,
              requiredCount: 1,
            },
          ]),
        ],
        roster: [m1, m2],
        constraints: [
          {
            id: 'c-unavail',
            teamMemberId: 'm-1',
            type: WorshipConstraintType.UNAVAILABLE_SERVICE,
            severity: WorshipConstraintSeverity.HARD,
            serviceId: svcId,
            maxServices: null,
            targetTeamMemberId: null,
            pairMode: null,
            reason: 'Viagem',
          },
        ],
      },
      [
        // Manual edit violating HARD unavailability, unallowed combo, redundant Minister+Vocal, missing skill, and vocal quota overflow
        { serviceId: svcId, functionId: FN_MINISTER, teamMemberId: 'm-1' },
        { serviceId: svcId, functionId: FN_VOCAL, teamMemberId: 'm-1' },
        { serviceId: svcId, functionId: FN_GUITAR, teamMemberId: 'm-1' },
        { serviceId: svcId, functionId: FN_VOCAL, teamMemberId: 'm-2' },
      ],
    );

    expect(diag.hardViolations.some((v) => v.code === 'UNAVAILABLE_HARD')).toBe(true);
    expect(diag.warnings.some((w) => w.code === 'REDUNDANT_MINISTER_VOCAL')).toBe(true);
    expect(diag.warnings.some((w) => w.code === 'UNALLOWED_COMBINATION')).toBe(true);
    expect(diag.warnings.some((w) => w.code === 'MISSING_SKILL')).toBe(true);
    expect(diag.warnings.some((w) => w.code === 'VOCAL_QUOTA_EXCEEDED')).toBe(true);
  });
});
