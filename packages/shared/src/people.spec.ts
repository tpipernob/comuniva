import { describe, expect, it } from 'vitest';
import {
  BirthDateSchema,
  CreateMyDependentSchema,
  CreateMyPersonProfileSchema,
  CreatePersonGuardianSchema,
  CreatePersonSchema,
  GuardianRelationship,
  LinkableUsersQuerySchema,
  ListPeopleQuerySchema,
  MyDependentDtoSchema,
  MyDependentGuardianDtoSchema,
  MyPersonProfileDtoSchema,
  PersonAffiliation,
  PersonDtoSchema,
  PersonGender,
  PersonGuardianSummarySchema,
  PersonSummarySchema,
  UpdateMyDependentSchema,
  UpdateMyPersonProfileSchema,
  UpdatePersonGuardianSchema,
  UpdatePersonSchema,
  UuidParamSchema,
  calculateAgeInYears,
  isBirthDateNotInFuture,
  isLikelySamePersonName,
  normalizePersonNameForMatch,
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
      createdAt: '2026-12-17T16:00:00.000Z',
      updatedAt: '2026-12-17T16:00:00.000Z',
    });
    expect(person.notes).toBe('Nota privada da liderança');
    expect(person.birthDate).toBe('1994-05-12');
    expect(person.affiliation).toBe(PersonAffiliation.CHURCH);

    const myProfile = MyPersonProfileDtoSchema.parse({
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: person.gender,
      birthDate: person.birthDate,
      affiliation: person.affiliation,
      email: person.email,
      phone: person.phone,
      isActive: person.isActive,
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
