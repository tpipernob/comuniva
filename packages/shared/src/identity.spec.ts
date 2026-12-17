import { describe, expect, it } from 'vitest';
import {
  APIErrorSchema,
  AuthSessionDtoSchema,
  ChurchDtoSchema,
  ChurchRole,
  ErrorCode,
  HealthResponseSchema,
  UpdateChurchSchema,
  normalizeEmail,
} from './index';

describe('normalizeEmail', () => {
  it('trims surrounding whitespace and lowercases characters', () => {
    expect(normalizeEmail('  Leader.Name@Gmail.COM  ')).toBe('leader.name@gmail.com');
  });
});

describe('APIErrorSchema', () => {
  it('accepts standard APIError shape with optional details', () => {
    const parsed = APIErrorSchema.parse({
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Dados inválidos',
        details: { fieldErrors: { name: ['Obrigatório'] } },
      },
    });

    expect(parsed.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unknown error codes', () => {
    const result = APIErrorSchema.safeParse({
      error: { code: 'UNKNOWN_CODE', message: 'Erro' },
    });

    expect(result.success).toBe(false);
  });
});

describe('ChurchDtoSchema & UpdateChurchSchema', () => {
  it('validates a valid ChurchDto', () => {
    const church = ChurchDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Igreja Batista Central',
      slug: 'ig-batista-central',
      timezone: 'America/Sao_Paulo',
    });

    expect(church.slug).toBe('ig-batista-central');
  });

  it('rejects invalid UUID in ChurchDto', () => {
    const result = ChurchDtoSchema.safeParse({
      id: 'not-a-uuid',
      name: 'Igreja',
      slug: 'igreja',
      timezone: 'America/Sao_Paulo',
    });

    expect(result.success).toBe(false);
  });

  it('accepts partial updates with trimmed name and valid IANA timezone', () => {
    const parsed = UpdateChurchSchema.parse({
      name: '  Comunidade Nova Vida  ',
      timezone: 'America/Fortaleza',
    });

    expect(parsed).toEqual({
      name: 'Comunidade Nova Vida',
      timezone: 'America/Fortaleza',
    });
  });

  it('rejects empty UpdateChurch payload with no fields', () => {
    const result = UpdateChurchSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('rejects invalid IANA timezone', () => {
    const result = UpdateChurchSchema.safeParse({
      timezone: 'Invalid/Timezone_XYZ',
    });
    expect(result.success).toBe(false);
  });

  it('rejects short church name', () => {
    const result = UpdateChurchSchema.safeParse({
      name: 'A',
    });
    expect(result.success).toBe(false);
  });
});

describe('AuthSessionDtoSchema & HealthResponseSchema', () => {
  it('validates a complete AuthSessionDto', () => {
    const session = AuthSessionDtoSchema.parse({
      user: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        email: 'joao@gmail.com',
        name: 'João Silva',
        avatarUrl: 'https://example.com/avatar.png',
      },
      church: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Igreja Local',
        slug: 'igreja-local',
        timezone: 'America/Sao_Paulo',
      },
      role: ChurchRole.LEADER,
    });

    expect(session.role).toBe('LEADER');
  });

  it('rejects invalid avatar URL or email in AuthSessionDto', () => {
    const result = AuthSessionDtoSchema.safeParse({
      user: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        email: 'invalid-email',
        name: 'João',
        avatarUrl: null,
      },
      church: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Igreja Local',
        slug: 'igreja-local',
        timezone: 'America/Sao_Paulo',
      },
      role: ChurchRole.MEMBER,
    });

    expect(result.success).toBe(false);
  });

  it('validates HealthResponseSchema', () => {
    const health = HealthResponseSchema.parse({
      status: 'ok',
      database: 'up',
      timestamp: '2026-12-17T15:00:00.000Z',
    });

    expect(health.database).toBe('up');
  });
});
