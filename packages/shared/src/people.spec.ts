import { describe, expect, it } from 'vitest';
import {
  ApproveMyDependentLinkRequestSchema,
  BirthDateSchema,
  BrazilianStateSchema,
  CalendarDateSchema,
  CreateFamilyInvitationSchema,
  CreateFamilySchema,
  CreateMyDependentLinkRequestSchema,
  CreateMyDependentSchema,
  CreateMyFamilySchema,
  CreateMyPersonProfileSchema,
  CreatePersonGuardianSchema,
  CreatePersonRelationshipSchema,
  CreatePersonSchema,
  FamilyDtoSchema,
  FamilyInvitationKind,
  FamilyMemberRole,
  GuardianRelationship,
  InviteCodeSchema,
  LinkableUsersQuerySchema,
  ListFamiliesQuerySchema,
  ListPeopleQuerySchema,
  MergePeopleInputSchema,
  MyDependentDtoSchema,
  MyDependentGuardianDtoSchema,
  MyPersonProfileDtoSchema,
  PeopleOverviewCountsDtoSchema,
  PersonAffiliation,
  PersonDtoSchema,
  PersonGender,
  PersonGuardianSummarySchema,
  PersonMaritalStatus,
  PersonMembershipStatus,
  PersonMergeNotesChoice,
  PersonMergePreviewQuerySchema,
  PersonMergeSide,
  PersonRelationshipPerspective,
  PersonRelationshipType,
  PersonSummarySchema,
  RelationshipCandidatesQuerySchema,
  UpdateFamilyMemberSchema,
  UpdateFamilySchema,
  UpdateMyDependentSchema,
  UpdateMyPersonProfileSchema,
  UpdatePersonGuardianSchema,
  UpdatePersonSchema,
  UuidParamSchema,
  ZipCodeSchema,
  buildDefaultFamilyName,
  calculateAgeInYears,
  extractBirthMonth,
  formatBrazilianZipCode,
  formatPersonRelationshipLabel,
  isBirthDateNotInFuture,
  isLikelySamePersonName,
  normalizeFamilyInviteCode,
  normalizePersonNameForMatch,
  normalizeRelationshipPair,
  resolveRelationshipPerspective,
} from './index';

describe('UuidParamSchema', () => {
  it('accepts valid UUID and rejects malformed ID', () => {
    expect(UuidParamSchema.parse('550e8400-e29b-41d4-a716-446655440000')).toBe(
      '550e8400-e29b-41d4-a716-446655440000',
    );
    expect(UuidParamSchema.safeParse('not-a-uuid').success).toBe(false);
  });
});

describe('CreatePersonSchema', () => {
  it('trims fullName, normalizes email, and converts blank optional strings to null', () => {
    const parsed = CreatePersonSchema.parse({
      fullName: '  João Pedro Silva  ',
      displayName: '   ',
      gender: '',
      email: '  JP.Silva@Gmail.COM  ',
      phone: '',
      notes: '  Observação interna  ',
      userId: '',
    });

    expect(parsed).toEqual({
      fullName: 'João Pedro Silva',
      displayName: null,
      gender: null,
      email: 'jp.silva@gmail.com',
      phone: null,
      notes: 'Observação interna',
      userId: null,
    });
  });

  it('preserves undefined optional fields when omitted', () => {
    const parsed = CreatePersonSchema.parse({
      fullName: 'Ana Paula',
    });

    expect(parsed).toEqual({
      fullName: 'Ana Paula',
    });
  });

  it('rejects short fullName or invalid email', () => {
    expect(CreatePersonSchema.safeParse({ fullName: 'A' }).success).toBe(false);
    expect(
      CreatePersonSchema.safeParse({
        fullName: 'Ana Paula',
        email: 'email-invalido',
      }).success,
    ).toBe(false);
  });
});

describe('UpdatePersonSchema', () => {
  it('accepts partial updates and clears optional fields via empty string or null', () => {
    const parsed = UpdatePersonSchema.parse({
      displayName: '',
      email: null,
      gender: PersonGender.FEMALE,
      isActive: false,
    });

    expect(parsed).toEqual({
      displayName: null,
      email: null,
      gender: PersonGender.FEMALE,
      isActive: false,
    });
  });

  it('rejects empty payload', () => {
    expect(UpdatePersonSchema.safeParse({}).success).toBe(false);
  });
});

describe('CreateMyPersonProfileSchema & UpdateMyPersonProfileSchema', () => {
  it('validates CreateMyPersonProfileSchema and strips unknown fields like notes', () => {
    const parsed = CreateMyPersonProfileSchema.parse({
      fullName: '  Lucas Oliveira  ',
      displayName: '  Lucão ',
      phone: '   ',
      gender: PersonGender.MALE,
      notes: 'tentativa de injetar notas',
    });

    expect(parsed).toEqual({
      fullName: 'Lucas Oliveira',
      displayName: 'Lucão',
      phone: null,
      gender: PersonGender.MALE,
    });
    expect('notes' in parsed).toBe(false);
  });

  it('validates partial UpdateMyPersonProfileSchema and rejects empty payload', () => {
    expect(UpdateMyPersonProfileSchema.safeParse({}).success).toBe(false);
    const parsed = UpdateMyPersonProfileSchema.parse({
      displayName: '  Lu ',
      phone: '',
    });
    expect(parsed).toEqual({
      displayName: 'Lu',
      phone: null,
    });
  });
});

describe('ListPeopleQuerySchema & LinkableUsersQuerySchema', () => {
  it('parses boolean query strings explicitly without z.coerce.boolean pitfall', () => {
    const parsed = ListPeopleQuerySchema.parse({
      page: '2',
      pageSize: '15',
      search: '  Maria  ',
      gender: 'FEMALE',
      isActive: 'false',
      hasUser: 'true',
    });

    expect(parsed).toEqual({
      page: 2,
      pageSize: 15,
      search: 'Maria',
      gender: PersonGender.FEMALE,
      isActive: false,
      hasUser: true,
    });
  });

  it('treats empty query params as undefined', () => {
    const parsed = ListPeopleQuerySchema.parse({
      search: '   ',
      gender: '',
      isActive: '',
      hasUser: '',
    });

    expect(parsed).toEqual({
      page: 1,
      pageSize: 20,
      search: undefined,
      gender: undefined,
      isActive: undefined,
      hasUser: undefined,
    });
  });

  it('rejects invalid boolean query strings', () => {
    expect(ListPeopleQuerySchema.safeParse({ isActive: 'invalid' }).success).toBe(false);
    expect(ListPeopleQuerySchema.safeParse({ hasUser: '1' }).success).toBe(false);
  });

  it('validates LinkableUsersQuerySchema', () => {
    const parsed = LinkableUsersQuerySchema.parse({
      search: '  joao ',
      includeUserId: '550e8400-e29b-41d4-a716-446655440001',
    });

    expect(parsed).toEqual({
      search: 'joao',
      includeUserId: '550e8400-e29b-41d4-a716-446655440001',
    });
    expect(LinkableUsersQuerySchema.safeParse({ includeUserId: 'bad' }).success).toBe(false);
  });
});

describe('Person DTO schemas', () => {
  it('validates PersonDtoSchema, MyPersonProfileDtoSchema and PersonSummarySchema without notes', () => {
    const person = PersonDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440010',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      userId: '550e8400-e29b-41d4-a716-446655440001',
      fullName: 'Maria Fernanda',
      displayName: 'Nanda',
      gender: PersonGender.FEMALE,
      birthDate: '1994-05-12',
      affiliation: PersonAffiliation.CHURCH,
      membershipStatus: PersonMembershipStatus.MEMBER,
      maritalStatus: PersonMaritalStatus.MARRIED,
      isBaptized: true,
      baptismDate: '2012-08-20',
      joinedChurchAt: '2015-01-10',
      addressZipCode: '01001-000',
      addressStreet: 'Praça da Sé',
      addressNumber: '100',
      addressComplement: 'Apto 2',
      addressNeighborhood: 'Sé',
      addressCity: 'São Paulo',
      addressState: 'SP',
      emergencyContactName: 'João Silva',
      emergencyContactPhone: '(11) 98888-7777',
      email: 'nanda@igreja.com',
      phone: '(11) 99999-0000',
      notes: 'Nota privada da liderança',
      isActive: true,
      linkedUser: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        email: 'nanda@igreja.com',
        name: 'Nanda',
        avatarUrl: null,
        isActive: true,
      },
      family: {
        id: '550e8400-e29b-41d4-a716-446655440050',
        name: 'Família Silva',
        role: FamilyMemberRole.SPOUSE,
      },
      createdAt: '2026-12-17T16:00:00.000Z',
      updatedAt: '2026-12-17T16:00:00.000Z',
    });
    expect(person.notes).toBe('Nota privada da liderança');
    expect(person.birthDate).toBe('1994-05-12');
    expect(person.affiliation).toBe(PersonAffiliation.CHURCH);
    expect(person.membershipStatus).toBe(PersonMembershipStatus.MEMBER);
    expect(person.family?.name).toBe('Família Silva');

    const myProfile = MyPersonProfileDtoSchema.parse({
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: person.gender,
      birthDate: person.birthDate,
      affiliation: person.affiliation,
      membershipStatus: person.membershipStatus,
      maritalStatus: person.maritalStatus,
      isBaptized: person.isBaptized,
      baptismDate: person.baptismDate,
      joinedChurchAt: person.joinedChurchAt,
      addressZipCode: person.addressZipCode,
      addressStreet: person.addressStreet,
      addressNumber: person.addressNumber,
      addressComplement: person.addressComplement,
      addressNeighborhood: person.addressNeighborhood,
      addressCity: person.addressCity,
      addressState: person.addressState,
      emergencyContactName: person.emergencyContactName,
      emergencyContactPhone: person.emergencyContactPhone,
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
      family: {
        id: '550e8400-e29b-41d4-a716-446655440050',
        name: 'Família Silva',
        myRole: FamilyMemberRole.SPOUSE,
        members: [
          {
            personId: person.id,
            fullName: person.fullName,
            displayName: person.displayName,
            role: FamilyMemberRole.SPOUSE,
          },
        ],
      },
      notes: 'não deve vazar',
    });
    expect('notes' in myProfile).toBe(false);

    const summary = PersonSummarySchema.parse({
      id: person.id,
      churchId: person.churchId,
      userId: null,
      fullName: person.fullName,
      displayName: null,
      gender: null,
      birthDate: null,
      affiliation: PersonAffiliation.VISITOR,
      email: null,
      phone: null,
      isActive: true,
      notes: 'não deve vazar',
    });
    expect('notes' in summary).toBe(false);
    expect(summary.affiliation).toBe(PersonAffiliation.VISITOR);
  });

  it('strips notes from MyDependentDtoSchema, MyDependentGuardianDtoSchema and PersonGuardianSummarySchema', () => {
    const basePerson = {
      id: '550e8400-e29b-41d4-a716-446655440010',
      fullName: 'Lucas Silva',
      displayName: 'Luquinhas',
      gender: PersonGender.MALE,
      birthDate: '2020-02-29',
      phone: null,
      affiliation: PersonAffiliation.CHURCH,
      isActive: true,
      notes: 'secreto',
    };

    const coGuardian = MyDependentGuardianDtoSchema.parse({
      linkId: '550e8400-e29b-41d4-a716-446655440030',
      guardianPersonId: '550e8400-e29b-41d4-a716-446655440040',
      fullName: 'Maria Silva',
      displayName: 'Mari',
      phone: '11999990000',
      relationship: GuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
      notes: 'nota interna',
    });
    expect('notes' in coGuardian).toBe(false);

    const dependent = MyDependentDtoSchema.parse({
      linkId: '550e8400-e29b-41d4-a716-446655440031',
      dependentPersonId: basePerson.id,
      fullName: basePerson.fullName,
      displayName: basePerson.displayName,
      birthDate: basePerson.birthDate,
      gender: basePerson.gender,
      affiliation: basePerson.affiliation,
      isActive: true,
      relationship: GuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
      coGuardians: [coGuardian],
      notes: 'nota interna',
    });
    expect('notes' in dependent).toBe(false);

    const linkSummary = PersonGuardianSummarySchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440032',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      dependentPersonId: basePerson.id,
      guardianPersonId: coGuardian.guardianPersonId,
      relationship: GuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
      dependent: basePerson,
      guardian: { ...basePerson, id: coGuardian.guardianPersonId, fullName: 'Maria Silva' },
      notes: 'nota interna',
    });
    expect('notes' in linkSummary).toBe(false);
    expect('notes' in linkSummary.dependent).toBe(false);
    expect('notes' in linkSummary.guardian).toBe(false);
  });
});

describe('people-family helpers and schemas', () => {
  it('validates BirthDateSchema including leap years and min year 1900', () => {
    expect(BirthDateSchema.parse(' 2024-02-29 ')).toBe('2024-02-29');
    expect(BirthDateSchema.parse('1900-01-01')).toBe('1900-01-01');
    expect(BirthDateSchema.safeParse('2026-02-29').success).toBe(false);
    expect(BirthDateSchema.safeParse('2026-04-31').success).toBe(false);
    expect(BirthDateSchema.safeParse('1899-12-31').success).toBe(false);
    expect(BirthDateSchema.safeParse('12/05/2020').success).toBe(false);
  });

  it('calculates age accurately without timezone drift including leap day', () => {
    expect(calculateAgeInYears('2020-05-10', '2026-05-09')).toBe(5);
    expect(calculateAgeInYears('2020-05-10', '2026-05-10')).toBe(6);
    expect(calculateAgeInYears('2020-05-10', '2026-05-11')).toBe(6);
    expect(calculateAgeInYears('2020-02-29', '2025-02-28')).toBe(4);
    expect(calculateAgeInYears('2020-02-29', '2025-03-01')).toBe(5);
    expect(calculateAgeInYears('2026-12-20', '2026-12-19')).toBe(0);
  });

  it('checks isBirthDateNotInFuture safely', () => {
    expect(isBirthDateNotInFuture('2026-12-20', '2026-12-20')).toBe(true);
    expect(isBirthDateNotInFuture('2026-12-19', '2026-12-20')).toBe(true);
    expect(isBirthDateNotInFuture('2026-12-21', '2026-12-20')).toBe(false);
    expect(isBirthDateNotInFuture('2026-02-29', '2026-12-20')).toBe(false);
  });

  it('normalizes and matches likely same person names', () => {
    expect(normalizePersonNameForMatch('  João   Pédro   Sílva  ')).toBe('joao pedro silva');
    expect(isLikelySamePersonName('João Pedro Silva', 'joao   silva')).toBe(true);
    expect(isLikelySamePersonName('João Silva', 'João Pedro Silva')).toBe(true);
    expect(isLikelySamePersonName('Maria', 'maria')).toBe(true);
    expect(isLikelySamePersonName('Maria Silva', 'Maria Souza')).toBe(false);
    expect(isLikelySamePersonName('Ana', 'Ana Silva')).toBe(false);
    expect(isLikelySamePersonName('   ', 'Ana')).toBe(false);
  });

  it('validates ListPeopleQuerySchema affiliation filter', () => {
    expect(ListPeopleQuerySchema.parse({ affiliation: 'VISITOR' }).affiliation).toBe(
      PersonAffiliation.VISITOR,
    );
    expect(ListPeopleQuerySchema.parse({ affiliation: '' }).affiliation).toBeUndefined();
    expect(ListPeopleQuerySchema.safeParse({ affiliation: 'UNKNOWN' }).success).toBe(false);
  });

  it('validates CreateMyDependentSchema, UpdateMyDependentSchema and guardian schemas', () => {
    const dep = CreateMyDependentSchema.parse({
      fullName: '  Pedro Henrique Silva ',
      displayName: '   ',
      birthDate: '2020-03-15',
      gender: '',
      relationship: GuardianRelationship.PARENT,
      confirmNotDuplicate: true,
    });
    expect(dep).toEqual({
      fullName: 'Pedro Henrique Silva',
      displayName: null,
      birthDate: '2020-03-15',
      gender: null,
      relationship: GuardianRelationship.PARENT,
      confirmNotDuplicate: true,
    });
    expect(CreateMyDependentSchema.safeParse({ fullName: 'Pedro' }).success).toBe(false);

    expect(UpdateMyDependentSchema.safeParse({}).success).toBe(false);
    expect(UpdateMyDependentSchema.parse({ displayName: 'Pedrinho' })).toEqual({
      displayName: 'Pedrinho',
    });

    const guardian = CreatePersonGuardianSchema.parse({
      guardianPersonId: '550e8400-e29b-41d4-a716-446655440040',
      relationship: GuardianRelationship.GRANDPARENT,
      isPrimary: false,
      canPickup: true,
      notes: '  Busca aos domingos  ',
    });
    expect(guardian.notes).toBe('Busca aos domingos');
    expect(CreatePersonGuardianSchema.safeParse({ guardianPersonId: 'invalid-uuid' }).success).toBe(
      false,
    );

    expect(UpdatePersonGuardianSchema.safeParse({}).success).toBe(false);
    expect(UpdatePersonGuardianSchema.parse({ canPickup: false, notes: '' })).toEqual({
      canPickup: false,
      notes: null,
    });
  });

  it('validates birthDate and affiliation in CreatePersonSchema and UpdatePersonSchema', () => {
    const created = CreatePersonSchema.parse({
      fullName: 'Visitante Teste',
      birthDate: '',
      affiliation: PersonAffiliation.VISITOR,
    });
    expect(created.birthDate).toBeNull();
    expect(created.affiliation).toBe(PersonAffiliation.VISITOR);

    const updated = UpdatePersonSchema.parse({
      affiliation: PersonAffiliation.CHURCH,
    });
    expect(updated).toEqual({ affiliation: PersonAffiliation.CHURCH });
  });
});

describe('people-members (V3) helpers and schemas', () => {
  it('validates CalendarDateSchema, BrazilianStateSchema, ZipCodeSchema and extractBirthMonth', () => {
    expect(CalendarDateSchema.parse(' 2015-03-10 ')).toBe('2015-03-10');
    expect(CalendarDateSchema.safeParse('1899-12-31').success).toBe(false);
    expect(CalendarDateSchema.safeParse('2026-02-30').success).toBe(false);

    expect(BrazilianStateSchema.parse(' sp ')).toBe('SP');
    expect(BrazilianStateSchema.safeParse('XX').success).toBe(false);

    expect(formatBrazilianZipCode('01001000')).toBe('01001-000');
    expect(ZipCodeSchema.parse('01001000')).toBe('01001-000');
    expect(ZipCodeSchema.parse(' 01001-000 ')).toBe('01001-000');

    expect(extractBirthMonth('1994-05-12')).toBe(5);
    expect(extractBirthMonth('2000-12-01')).toBe(12);
    expect(extractBirthMonth(null)).toBeNull();
    expect(extractBirthMonth('invalid')).toBeNull();
  });

  it('enforces baptism and affiliation/membershipStatus consistency rules', () => {
    expect(
      CreatePersonSchema.safeParse({
        fullName: 'Pessoa Teste',
        isBaptized: false,
        baptismDate: '2020-01-01',
      }).success,
    ).toBe(false);

    expect(
      CreatePersonSchema.safeParse({
        fullName: 'Pessoa Teste',
        affiliation: PersonAffiliation.VISITOR,
        membershipStatus: PersonMembershipStatus.MEMBER,
      }).success,
    ).toBe(false);

    expect(
      UpdatePersonSchema.safeParse({
        affiliation: PersonAffiliation.CHURCH,
        membershipStatus: PersonMembershipStatus.VISITOR,
      }).success,
    ).toBe(false);

    expect(
      CreatePersonSchema.parse({
        fullName: 'Pessoa Membro',
        affiliation: PersonAffiliation.CHURCH,
        membershipStatus: PersonMembershipStatus.MEMBER,
        addressZipCode: '01001000',
        addressState: 'rj',
      }),
    ).toMatchObject({
      affiliation: PersonAffiliation.CHURCH,
      membershipStatus: PersonMembershipStatus.MEMBER,
      addressZipCode: '01001-000',
      addressState: 'RJ',
    });

    expect(
      UpdateMyPersonProfileSchema.safeParse({
        isBaptized: false,
        baptismDate: '2020-01-01',
      }).success,
    ).toBe(false);
  });

  it('validates CreateMyPersonProfileSchema strips forbidden administrative fields', () => {
    const parsed = CreateMyPersonProfileSchema.parse({
      fullName: 'Membro Teste',
      maritalStatus: PersonMaritalStatus.SINGLE,
      isBaptized: true,
      baptismDate: '2018-10-12',
      addressCity: 'Campinas',
      addressState: 'sp',
      membershipStatus: PersonMembershipStatus.MEMBER,
      affiliation: PersonAffiliation.VISITOR,
      joinedChurchAt: '2010-01-01',
      notes: 'interno',
    });
    expect('membershipStatus' in parsed).toBe(false);
    expect('affiliation' in parsed).toBe(false);
    expect('joinedChurchAt' in parsed).toBe(false);
    expect('notes' in parsed).toBe(false);
    expect(parsed.addressState).toBe('SP');
  });

  it('validates family schemas and ListPeopleQuerySchema V3 filters', () => {
    const family = CreateFamilySchema.parse({
      name: '  Família Oliveira  ',
      notes: '  ',
      members: [
        {
          personId: '550e8400-e29b-41d4-a716-446655440010',
          role: FamilyMemberRole.SPOUSE,
        },
      ],
    });
    expect(family.name).toBe('Família Oliveira');
    expect(family.notes).toBeNull();
    expect(UpdateFamilySchema.safeParse({}).success).toBe(false);
    expect(UpdateFamilyMemberSchema.parse({ role: FamilyMemberRole.CHILD })).toEqual({
      role: FamilyMemberRole.CHILD,
    });
    expect(ListFamiliesQuerySchema.parse({ search: ' Oliveira ' }).search).toBe('Oliveira');

    const query = ListPeopleQuerySchema.parse({
      membershipStatus: 'MEMBER',
      maritalStatus: 'MARRIED',
      isBaptized: 'true',
      birthMonth: '12',
      hasFamily: 'false',
    });
    expect(query).toMatchObject({
      membershipStatus: PersonMembershipStatus.MEMBER,
      maritalStatus: PersonMaritalStatus.MARRIED,
      isBaptized: true,
      birthMonth: 12,
      hasFamily: false,
    });
    expect(ListPeopleQuerySchema.safeParse({ birthMonth: '13' }).success).toBe(false);
    expect(ListPeopleQuerySchema.safeParse({ birthMonth: '0' }).success).toBe(false);

    expect(
      FamilyDtoSchema.safeParse({
        id: '550e8400-e29b-41d4-a716-446655440050',
        churchId: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Família Oliveira',
        notes: null,
        members: [],
        createdAt: '2026-12-25T16:00:00.000Z',
        updatedAt: '2026-12-25T16:00:00.000Z',
      }).success,
    ).toBe(true);

    expect(
      PeopleOverviewCountsDtoSchema.parse({
        totalActive: 40,
        members: 25,
        attendees: 10,
        visitors: 5,
        baptized: 22,
        familiesWithActiveMembers: 12,
        birthdaysThisMonth: 4,
      }).birthdaysThisMonth,
    ).toBe(4);
  });

  it('normalizes kinship pairs, resolves inverse perspectives, and formats gendered labels', () => {
    const SON = '550e8400-e29b-41d4-a716-446655440011';
    const MOM = '550e8400-e29b-41d4-a716-446655440022';

    const parentPair = normalizeRelationshipPair(SON, MOM, PersonRelationshipPerspective.PARENT);
    expect(parentPair).toEqual({
      sourcePersonId: MOM,
      targetPersonId: SON,
      type: PersonRelationshipType.PARENT,
    });
    expect(resolveRelationshipPerspective(SON, parentPair)).toBe(
      PersonRelationshipPerspective.PARENT,
    );
    expect(resolveRelationshipPerspective(MOM, parentPair)).toBe(
      PersonRelationshipPerspective.CHILD,
    );

    const childPair = normalizeRelationshipPair(MOM, SON, PersonRelationshipPerspective.CHILD);
    expect(childPair).toEqual(parentPair);

    const grandPair = normalizeRelationshipPair(
      SON,
      MOM,
      PersonRelationshipPerspective.GRANDPARENT,
    );
    expect(resolveRelationshipPerspective(MOM, grandPair)).toBe(
      PersonRelationshipPerspective.GRANDCHILD,
    );
    expect(normalizeRelationshipPair(MOM, SON, PersonRelationshipPerspective.GRANDCHILD)).toEqual(
      grandPair,
    );

    const inLawPair = normalizeRelationshipPair(
      SON,
      MOM,
      PersonRelationshipPerspective.PARENT_IN_LAW,
    );
    expect(resolveRelationshipPerspective(MOM, inLawPair)).toBe(
      PersonRelationshipPerspective.CHILD_IN_LAW,
    );
    expect(normalizeRelationshipPair(MOM, SON, PersonRelationshipPerspective.CHILD_IN_LAW)).toEqual(
      inLawPair,
    );

    const siblingAB = normalizeRelationshipPair(SON, MOM, PersonRelationshipPerspective.SIBLING);
    const siblingBA = normalizeRelationshipPair(MOM, SON, PersonRelationshipPerspective.SIBLING);
    expect(siblingAB).toEqual(siblingBA);
    expect(resolveRelationshipPerspective(SON, siblingAB)).toBe(
      PersonRelationshipPerspective.SIBLING,
    );

    const otherAB = normalizeRelationshipPair(
      SON,
      MOM,
      PersonRelationshipPerspective.OTHER_RELATIVE,
    );
    const otherBA = normalizeRelationshipPair(
      MOM,
      SON,
      PersonRelationshipPerspective.OTHER_RELATIVE,
    );
    expect(otherAB).toEqual(otherBA);
    expect(resolveRelationshipPerspective(MOM, otherAB)).toBe(
      PersonRelationshipPerspective.OTHER_RELATIVE,
    );

    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.PARENT, PersonGender.FEMALE),
    ).toBe('Mãe');
    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.PARENT, PersonGender.MALE),
    ).toBe('Pai');
    expect(formatPersonRelationshipLabel(PersonRelationshipPerspective.PARENT, null)).toBe(
      'Pai / Mãe',
    );
    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.CHILD, PersonGender.FEMALE),
    ).toBe('Filha');
    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.CHILD, PersonGender.MALE),
    ).toBe('Filho');
    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.SIBLING, PersonGender.FEMALE),
    ).toBe('Irmã');
    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.GRANDPARENT, PersonGender.FEMALE),
    ).toBe('Avó');
    expect(
      formatPersonRelationshipLabel(PersonRelationshipPerspective.GRANDCHILD, PersonGender.MALE),
    ).toBe('Neto');
    expect(
      formatPersonRelationshipLabel(
        PersonRelationshipPerspective.PARENT_IN_LAW,
        PersonGender.FEMALE,
      ),
    ).toBe('Sogra');
    expect(
      formatPersonRelationshipLabel(
        PersonRelationshipPerspective.CHILD_IN_LAW,
        PersonGender.FEMALE,
      ),
    ).toBe('Nora');
    expect(
      formatPersonRelationshipLabel(
        PersonRelationshipPerspective.OTHER_RELATIVE,
        PersonGender.MALE,
      ),
    ).toBe('Outro parente');

    expect(RelationshipCandidatesQuerySchema.safeParse({ search: 'ab' }).success).toBe(false);
    expect(RelationshipCandidatesQuerySchema.parse({ search: '  mar  ' })).toEqual({
      search: 'mar',
    });
    expect(
      CreatePersonRelationshipSchema.safeParse({
        relatedPersonId: MOM,
        relation: PersonRelationshipPerspective.PARENT,
      }).success,
    ).toBe(true);
  });
});

describe('Family self-service schemas and helpers (BL-014)', () => {
  const PERSON_A = '550e8400-e29b-41d4-a716-446655440010';
  const CHILD_A = '550e8400-e29b-41d4-a716-446655440020';

  it('normalizes invite codes and builds default family names', () => {
    expect(normalizeFamilyInviteCode(' ab12-cd34 ')).toBe('AB12CD34');
    expect(InviteCodeSchema.parse('ab12-cd34')).toBe('AB12CD34');
    expect(InviteCodeSchema.safeParse('ab1').success).toBe(false);
    expect(InviteCodeSchema.safeParse('ab12!@34').success).toBe(false);

    expect(buildDefaultFamilyName('  João   Pedro   Silva  ')).toBe('Família Silva');
    expect(buildDefaultFamilyName('Maria')).toBe('Família de Maria');
    expect(buildDefaultFamilyName('   ')).toBe('Minha Família');
  });

  it('validates CreateMyFamilySchema and rejects CHILD role', () => {
    expect(CreateMyFamilySchema.parse({})).toEqual({});
    expect(
      CreateMyFamilySchema.parse({ name: '  Família Teste  ', role: FamilyMemberRole.SPOUSE }),
    ).toEqual({ name: 'Família Teste', role: FamilyMemberRole.SPOUSE });
    expect(CreateMyFamilySchema.safeParse({ role: FamilyMemberRole.CHILD }).success).toBe(false);
  });

  it('enforces XOR channel validation on CreateFamilyInvitationSchema', () => {
    expect(
      CreateFamilyInvitationSchema.safeParse({
        kind: FamilyInvitationKind.FAMILY_MEMBER,
        familyRole: FamilyMemberRole.SPOUSE,
        inviteePersonId: PERSON_A,
      }).success,
    ).toBe(true);

    expect(
      CreateFamilyInvitationSchema.safeParse({
        kind: FamilyInvitationKind.FAMILY_MEMBER,
        familyRole: FamilyMemberRole.RESPONSIBLE,
        generateCode: true,
      }).success,
    ).toBe(true);

    expect(
      CreateFamilyInvitationSchema.safeParse({
        kind: FamilyInvitationKind.FAMILY_MEMBER,
        familyRole: FamilyMemberRole.SPOUSE,
      }).success,
    ).toBe(false);

    expect(
      CreateFamilyInvitationSchema.safeParse({
        kind: FamilyInvitationKind.FAMILY_MEMBER,
        familyRole: FamilyMemberRole.SPOUSE,
        inviteePersonId: PERSON_A,
        generateCode: true,
      }).success,
    ).toBe(false);

    expect(
      CreateFamilyInvitationSchema.safeParse({
        kind: FamilyInvitationKind.EXTERNAL_GUARDIAN,
        dependentPersonId: CHILD_A,
        guardianRelationship: GuardianRelationship.GRANDPARENT,
        generateCode: true,
      }).success,
    ).toBe(true);

    expect(
      CreateFamilyInvitationSchema.safeParse({
        kind: FamilyInvitationKind.EXTERNAL_GUARDIAN,
        dependentPersonId: CHILD_A,
        guardianRelationship: GuardianRelationship.GRANDPARENT,
        inviteePersonId: PERSON_A,
        generateCode: true,
      }).success,
    ).toBe(false);
  });

  it('validates dependent link request schemas', () => {
    expect(
      CreateMyDependentLinkRequestSchema.parse({
        fullName: '  Pedro Silva  ',
        birthDate: '2020-05-10',
      }),
    ).toEqual({
      fullName: 'Pedro Silva',
      birthDate: '2020-05-10',
    });
    expect(
      CreateMyDependentLinkRequestSchema.safeParse({
        fullName: 'A',
        birthDate: '2020-05-10',
      }).success,
    ).toBe(false);
    expect(ApproveMyDependentLinkRequestSchema.parse({ alsoAddToMyFamily: true })).toEqual({
      alsoAddToMyFamily: true,
    });
  });

  it('validates people merge preview and execution schemas', () => {
    const ID_1 = '550e8400-e29b-41d4-a716-446655440101';
    const ID_2 = '550e8400-e29b-41d4-a716-446655440102';

    expect(
      PersonMergePreviewQuerySchema.safeParse({
        targetPersonId: ID_1,
        sourcePersonId: ID_1,
      }).success,
    ).toBe(false);

    expect(
      PersonMergePreviewQuerySchema.parse({
        targetPersonId: ID_1,
        sourcePersonId: ID_2,
      }),
    ).toEqual({
      targetPersonId: ID_1,
      sourcePersonId: ID_2,
    });

    expect(
      MergePeopleInputSchema.safeParse({
        targetPersonId: ID_1,
        sourcePersonId: ID_1,
      }).success,
    ).toBe(false);

    expect(
      MergePeopleInputSchema.parse({
        targetPersonId: ID_1,
        sourcePersonId: ID_2,
        fieldChoices: {
          fullName: PersonMergeSide.SOURCE,
          notes: PersonMergeNotesChoice.COMBINE,
        },
        accountChoice: PersonMergeSide.TARGET,
        familyChoice: PersonMergeSide.SOURCE,
      }),
    ).toEqual({
      targetPersonId: ID_1,
      sourcePersonId: ID_2,
      fieldChoices: {
        fullName: PersonMergeSide.SOURCE,
        notes: PersonMergeNotesChoice.COMBINE,
      },
      accountChoice: PersonMergeSide.TARGET,
      familyChoice: PersonMergeSide.SOURCE,
    });
  });
});
