import { describe, expect, it } from 'vitest';
import {
  CreateMyPersonProfileSchema,
  CreatePersonSchema,
  LinkableUsersQuerySchema,
  ListPeopleQuerySchema,
  MyPersonProfileDtoSchema,
  PersonDtoSchema,
  PersonGender,
  PersonSummarySchema,
  UpdateMyPersonProfileSchema,
  UpdatePersonSchema,
  UuidParamSchema,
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

    const myProfile = MyPersonProfileDtoSchema.parse({
      id: person.id,
      churchId: person.churchId,
      userId: person.userId,
      fullName: person.fullName,
      displayName: person.displayName,
      gender: person.gender,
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
      email: null,
      phone: null,
      isActive: true,
      notes: 'não deve vazar',
    });
    expect('notes' in summary).toBe(false);
  });
});
