import { describe, expect, it } from 'vitest';
import {
  CreateWorshipFunctionSchema,
  CreateWorshipTeamMemberSchema,
  EligibleWorshipPersonDtoSchema,
  ListWorshipFunctionsQuerySchema,
  ListWorshipTeamMembersQuerySchema,
  MyWorshipTeamResponseSchema,
  PersonGender,
  UpdateMyWorshipSkillsSchema,
  UpdateWorshipFunctionSchema,
  UpdateWorshipTeamMemberSchema,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipTeamMemberDtoSchema,
  WorshipTeamMemberPublicDtoSchema,
  WorshipTeamRole,
  canonicalizeFunctionPair,
  slugifyWorshipFunctionName,
} from './index';

const FUNC_A_ID = '550e8400-e29b-41d4-a716-446655440001';
const FUNC_B_ID = '550e8400-e29b-41d4-a716-446655440002';
const FUNC_C_ID = '550e8400-e29b-41d4-a716-446655440003';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440010';
const MEMBER_ID = '550e8400-e29b-41d4-a716-446655440020';
const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440030';

describe('slugifyWorshipFunctionName', () => {
  it('normalizes pt-BR accents and punctuation into URL-safe slugs', () => {
    expect(slugifyWorshipFunctionName('Violão')).toBe('violao');
    expect(slugifyWorshipFunctionName('Mesa de Som')).toBe('mesa-de-som');
    expect(slugifyWorshipFunctionName('  Ministro de Louvor  ')).toBe('ministro-de-louvor');
    expect(slugifyWorshipFunctionName('Cajón / Percussão')).toBe('cajon-percussao');
    expect(slugifyWorshipFunctionName('---!!!---')).toBe('');
  });
});

describe('canonicalizeFunctionPair', () => {
  it('orders function IDs deterministically regardless of argument order', () => {
    expect(canonicalizeFunctionPair(FUNC_A_ID, FUNC_B_ID)).toEqual({
      functionAId: FUNC_A_ID,
      functionBId: FUNC_B_ID,
    });
    expect(canonicalizeFunctionPair(FUNC_B_ID, FUNC_A_ID)).toEqual({
      functionAId: FUNC_A_ID,
      functionBId: FUNC_B_ID,
    });
  });
});

describe('WorshipFunction schemas', () => {
  it('accepts valid create input and rejects empty slug names', () => {
    const parsed = CreateWorshipFunctionSchema.parse({
      name: '  Violão  ',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 30,
    });
    expect(parsed).toEqual({
      name: 'Violão',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 30,
    });

    expect(
      CreateWorshipFunctionSchema.safeParse({
        name: '---',
        category: WorshipFunctionCategory.SUPPORT,
      }).success,
    ).toBe(false);
  });

  it('requires at least one field in UpdateWorshipFunctionSchema', () => {
    expect(UpdateWorshipFunctionSchema.safeParse({}).success).toBe(false);
    expect(UpdateWorshipFunctionSchema.parse({ isActive: false })).toEqual({ isActive: false });
  });
});

describe('WorshipTeamMember schemas', () => {
  it('parses valid member with skills and allowed combinations, normalizing blank notes', () => {
    const parsed = CreateWorshipTeamMemberSchema.parse({
      personId: PERSON_ID,
      role: WorshipTeamRole.MINISTER,
      notes: '   ',
      skills: [
        { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
        { functionId: FUNC_B_ID, priority: WorshipSkillPriority.SECONDARY },
      ],
      allowedCombinations: [{ functionAId: FUNC_B_ID, functionBId: FUNC_A_ID }],
    });

    expect(parsed.notes).toBeNull();
    expect(parsed.skills).toHaveLength(2);
    expect(parsed.allowedCombinations).toHaveLength(1);
  });

  it('rejects duplicate skills, self-combinations, and combinations outside skills', () => {
    expect(
      CreateWorshipTeamMemberSchema.safeParse({
        personId: PERSON_ID,
        skills: [
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.SECONDARY },
        ],
      }).success,
    ).toBe(false);

    expect(
      CreateWorshipTeamMemberSchema.safeParse({
        personId: PERSON_ID,
        skills: [{ functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY }],
        allowedCombinations: [{ functionAId: FUNC_A_ID, functionBId: FUNC_A_ID }],
      }).success,
    ).toBe(false);

    expect(
      CreateWorshipTeamMemberSchema.safeParse({
        personId: PERSON_ID,
        skills: [
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
          { functionId: FUNC_B_ID, priority: WorshipSkillPriority.SECONDARY },
        ],
        allowedCombinations: [{ functionAId: FUNC_A_ID, functionBId: FUNC_C_ID }],
      }).success,
    ).toBe(false);
  });

  it('requires at least one field on UpdateWorshipTeamMemberSchema and validates combinations against skills', () => {
    expect(UpdateWorshipTeamMemberSchema.safeParse({}).success).toBe(false);

    expect(
      UpdateWorshipTeamMemberSchema.safeParse({
        skills: [{ functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY }],
        allowedCombinations: [{ functionAId: FUNC_A_ID, functionBId: FUNC_B_ID }],
      }).success,
    ).toBe(false);

    expect(
      UpdateWorshipTeamMemberSchema.parse({
        isActive: false,
      }),
    ).toEqual({ isActive: false });
  });

  it('validates UpdateMyWorshipSkillsSchema and strips administrative fields', () => {
    expect(UpdateMyWorshipSkillsSchema.safeParse({}).success).toBe(false);

    expect(
      UpdateMyWorshipSkillsSchema.safeParse({
        skills: [
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
          { functionId: FUNC_A_ID, priority: WorshipSkillPriority.SECONDARY },
        ],
      }).success,
    ).toBe(false);

    expect(
      UpdateMyWorshipSkillsSchema.safeParse({
        skills: [{ functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY }],
        allowedCombinations: [{ functionAId: FUNC_A_ID, functionBId: FUNC_B_ID }],
      }).success,
    ).toBe(false);

    const parsed = UpdateMyWorshipSkillsSchema.parse({
      role: WorshipTeamRole.LEADER,
      notes: 'Tentativa',
      isActive: false,
      skills: [
        { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
        { functionId: FUNC_B_ID, priority: WorshipSkillPriority.SECONDARY },
      ],
      allowedCombinations: [{ functionAId: FUNC_B_ID, functionBId: FUNC_A_ID }],
    });

    expect(parsed).toEqual({
      skills: [
        { functionId: FUNC_A_ID, priority: WorshipSkillPriority.PRIMARY },
        { functionId: FUNC_B_ID, priority: WorshipSkillPriority.SECONDARY },
      ],
      allowedCombinations: [{ functionAId: FUNC_B_ID, functionBId: FUNC_A_ID }],
    });
  });
});

describe('Query schemas & DTO privacy contracts', () => {
  it('parses boolean query strings explicitly without z.coerce.boolean traps', () => {
    expect(ListWorshipFunctionsQuerySchema.parse({ isActive: 'false' })).toEqual({
      isActive: false,
    });
    expect(ListWorshipFunctionsQuerySchema.parse({ isActive: 'true' })).toEqual({
      isActive: true,
    });
    expect(ListWorshipFunctionsQuerySchema.parse({ isActive: '' })).toEqual({
      isActive: undefined,
    });
    expect(ListWorshipFunctionsQuerySchema.safeParse({ isActive: 'yes' }).success).toBe(false);

    expect(
      ListWorshipTeamMembersQuerySchema.parse({
        search: '  João ',
        role: '',
        functionId: '',
        isActive: 'false',
      }),
    ).toEqual({
      search: 'João',
      role: undefined,
      functionId: undefined,
      isActive: false,
    });
  });

  it('omits notes from WorshipTeamMemberPublicDtoSchema and PII from EligibleWorshipPersonDtoSchema', () => {
    const member = {
      id: MEMBER_ID,
      churchId: CHURCH_ID,
      personId: PERSON_ID,
      person: {
        id: PERSON_ID,
        fullName: 'João Pedro',
        displayName: 'JP',
        gender: PersonGender.MALE,
        isActive: true,
        hasLinkedUser: true,
      },
      role: WorshipTeamRole.MINISTER,
      isActive: true,
      notes: 'Nota administrativa restrita',
      skills: [],
      allowedCombinations: [],
      createdAt: '2026-12-17T16:00:00.000Z',
      updatedAt: '2026-12-17T16:00:00.000Z',
    };

    expect(WorshipTeamMemberDtoSchema.parse(member).notes).toBe('Nota administrativa restrita');
    const publicParsed = WorshipTeamMemberPublicDtoSchema.parse(member);
    expect('notes' in publicParsed).toBe(false);

    const myResponse = MyWorshipTeamResponseSchema.parse({
      membership: member,
      canManage: false,
    });
    expect(myResponse.membership && 'notes' in myResponse.membership).toBe(false);

    const eligibleParsed = EligibleWorshipPersonDtoSchema.parse({
      id: PERSON_ID,
      fullName: 'João Pedro',
      displayName: 'JP',
      gender: PersonGender.MALE,
      email: 'jp@igreja.com',
      phone: '11999999999',
    });
    expect(eligibleParsed).toEqual({
      id: PERSON_ID,
      fullName: 'João Pedro',
      displayName: 'JP',
      gender: PersonGender.MALE,
    });
  });
});
