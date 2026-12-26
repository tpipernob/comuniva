import { describe, expect, it } from 'vitest';
import {
  APIErrorSchema,
  AuthSessionDtoSchema,
  ChurchAccessAuditAction,
  ChurchAccessAuditLogDtoSchema,
  ChurchDtoSchema,
  ChurchRole,
  ChurchUserAccessStatus,
  ChurchUserDtoSchema,
  ErrorCode,
  HealthResponseSchema,
  ListChurchAccessAuditLogsQuerySchema,
  ListChurchUsersQuerySchema,
  MemberAccountAccessSummarySchema,
  PreRegisterChurchUserSchema,
  UpdateChurchSchema,
  UpdateChurchUserRoleSchema,
  UpdateChurchUserStatusSchema,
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

describe('Church user access management schemas', () => {
  it('validates PreRegisterChurchUserSchema with normalized email and default MEMBER role', () => {
    const parsed = PreRegisterChurchUserSchema.parse({
      email: '  Novo.Lider@Igreja.COM  ',
      name: '  Novo Líder  ',
    });

    expect(parsed).toEqual({
      email: 'novo.lider@igreja.com',
      name: 'Novo Líder',
      role: ChurchRole.MEMBER,
    });

    expect(
      PreRegisterChurchUserSchema.safeParse({ email: 'invalido', name: 'Teste' }).success,
    ).toBe(false);
    expect(
      PreRegisterChurchUserSchema.safeParse({ email: 'ok@igreja.com', name: 'A' }).success,
    ).toBe(false);
  });

  it('validates ListChurchUsersQuerySchema with empty strings and filters', () => {
    expect(
      ListChurchUsersQuerySchema.parse({
        search: '   ',
        role: '',
        status: '',
      }),
    ).toEqual({
      page: 1,
      pageSize: 20,
      search: undefined,
      role: undefined,
      status: undefined,
    });

    expect(
      ListChurchUsersQuerySchema.parse({
        page: '2',
        pageSize: '10',
        search: 'Maria',
        role: ChurchRole.LEADER,
        status: ChurchUserAccessStatus.PENDING_FIRST_LOGIN,
      }),
    ).toEqual({
      page: 2,
      pageSize: 10,
      search: 'Maria',
      role: 'LEADER',
      status: 'PENDING_FIRST_LOGIN',
    });
  });

  it('validates role/status update payloads, user DTO, summary and audit log schemas', () => {
    expect(UpdateChurchUserRoleSchema.parse({ role: ChurchRole.ADMIN })).toEqual({
      role: 'ADMIN',
    });
    expect(UpdateChurchUserRoleSchema.safeParse({ role: 'SUPERUSER' }).success).toBe(false);

    expect(UpdateChurchUserStatusSchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(UpdateChurchUserStatusSchema.safeParse({ isActive: 'false' }).success).toBe(false);

    const user = ChurchUserDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440001',
      email: 'maria@igreja.com',
      name: 'Maria',
      avatarUrl: null,
      role: ChurchRole.LEADER,
      isActive: true,
      hasLoggedIn: false,
      status: ChurchUserAccessStatus.PENDING_FIRST_LOGIN,
      createdAt: '2026-12-26T10:00:00.000Z',
      updatedAt: '2026-12-26T10:00:00.000Z',
    });
    expect(user.status).toBe('PENDING_FIRST_LOGIN');

    const summary = MemberAccountAccessSummarySchema.parse({
      userId: '550e8400-e29b-41d4-a716-446655440001',
      email: 'maria@igreja.com',
      role: ChurchRole.ADMIN,
      isActive: true,
      hasLoggedIn: true,
    });
    expect(summary.role).toBe('ADMIN');

    const auditLog = ChurchAccessAuditLogDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440099',
      action: ChurchAccessAuditAction.ROLE_CHANGED,
      actorUserId: '550e8400-e29b-41d4-a716-446655440002',
      actorName: 'Admin',
      actorEmail: 'admin@igreja.com',
      targetUserId: '550e8400-e29b-41d4-a716-446655440001',
      targetName: 'Maria',
      targetEmail: 'maria@igreja.com',
      previousRole: ChurchRole.MEMBER,
      newRole: ChurchRole.LEADER,
      createdAt: '2026-12-26T10:00:00.000Z',
    });
    expect(auditLog.action).toBe('ROLE_CHANGED');

    expect(
      ListChurchAccessAuditLogsQuerySchema.parse({
        action: ChurchAccessAuditAction.DEACTIVATED,
        targetUserId: '',
      }),
    ).toEqual({
      page: 1,
      pageSize: 20,
      action: 'DEACTIVATED',
      targetUserId: undefined,
    });
  });
});
