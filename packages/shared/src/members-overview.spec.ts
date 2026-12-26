import { describe, expect, it } from 'vitest';
import {
  MEMBERS_CSV_HEADERS,
  MemberDetail360Schema,
  MembersExportQuerySchema,
  MembersOverviewQuerySchema,
  MembersSummaryQuerySchema,
  MinistryCode,
  MinistryFilter,
  MinistryFilterSchema,
  buildMembersCsv,
  formatBirthdaysForWhatsApp,
  formatMembersListForWhatsApp,
  formatMinistryMembershipLabel,
  formatMinistryRoleLabel,
  sanitizeCsvCell,
  type MemberOverviewItemDto,
} from './members-overview';
import {
  FamilyMemberRole,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
} from './people';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440011';
const FAMILY_ID = '550e8400-e29b-41d4-a716-446655440033';

function makeMember(overrides: Partial<MemberOverviewItemDto> = {}): MemberOverviewItemDto {
  return {
    id: PERSON_ID,
    churchId: CHURCH_ID,
    userId: null,
    fullName: 'Maria Souza',
    displayName: 'Mari',
    gender: PersonGender.FEMALE,
    birthDate: '1992-03-14',
    affiliation: PersonAffiliation.CHURCH,
    membershipStatus: PersonMembershipStatus.MEMBER,
    maritalStatus: PersonMaritalStatus.MARRIED,
    isBaptized: true,
    baptismDate: '2015-06-20',
    joinedChurchAt: '2014-01-10',
    addressZipCode: '01310-100',
    addressStreet: 'Av. Paulista',
    addressNumber: '1000',
    addressComplement: null,
    addressNeighborhood: 'Bela Vista',
    addressCity: 'São Paulo',
    addressState: 'SP',
    emergencyContactName: 'João Souza',
    emergencyContactPhone: '(11) 98888-0000',
    email: 'maria@igreja.com',
    phone: '(11) 99999-1111',
    notes: 'NOTA_INTERNA_SECRETA',
    isActive: true,
    linkedUser: null,
    family: {
      id: FAMILY_ID,
      name: 'Família Souza',
      role: FamilyMemberRole.SPOUSE,
    },
    ministries: [
      {
        ministry: MinistryCode.WORSHIP,
        role: 'MINISTER',
        skills: ['Voz', 'Violão'],
      },
      {
        ministry: MinistryCode.KIDS,
        role: 'VOLUNTEER',
        skills: [],
      },
    ],
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    ...overrides,
  };
}

describe('members-overview shared contracts and helpers', () => {
  it('validates ministry filter and query schemas with coercion', () => {
    expect(MinistryFilterSchema.parse(MinistryFilter.WORSHIP)).toBe('WORSHIP');
    expect(MinistryFilterSchema.parse(MinistryFilter.KIDS)).toBe('KIDS');
    expect(MinistryFilterSchema.parse(MinistryFilter.ANY)).toBe('ANY');
    expect(MinistryFilterSchema.parse(MinistryFilter.NONE)).toBe('NONE');
    expect(MinistryFilterSchema.safeParse('MEDIA').success).toBe(false);

    expect(MembersSummaryQuerySchema.parse({ month: '' })).toEqual({ month: undefined });
    expect(MembersSummaryQuerySchema.parse({ month: '12' })).toEqual({ month: 12 });
    expect(MembersSummaryQuerySchema.parse({ month: 5 })).toEqual({ month: 5 });
    expect(MembersSummaryQuerySchema.safeParse({ month: '13' }).success).toBe(false);
    expect(MembersSummaryQuerySchema.safeParse({ month: 0 }).success).toBe(false);

    expect(
      MembersOverviewQuerySchema.parse({
        page: '2',
        pageSize: '25',
        ministry: 'NONE',
        birthMonth: '3',
      }),
    ).toMatchObject({
      page: 2,
      pageSize: 25,
      ministry: 'NONE',
      birthMonth: 3,
    });
    expect(MembersOverviewQuerySchema.parse({ ministry: '' }).ministry).toBeUndefined();

    const exportParsed = MembersExportQuerySchema.parse({
      ministry: 'WORSHIP',
      membershipStatus: 'MEMBER',
    });
    expect(exportParsed).toEqual({
      ministry: 'WORSHIP',
      membershipStatus: 'MEMBER',
    });
    expect('page' in exportParsed).toBe(false);
  });

  it('formats ministry roles and membership labels', () => {
    expect(formatMinistryRoleLabel(MinistryCode.WORSHIP, 'LEADER')).toBe('Líder');
    expect(formatMinistryRoleLabel(MinistryCode.WORSHIP, 'MINISTER')).toBe('Ministro');
    expect(formatMinistryRoleLabel(MinistryCode.WORSHIP, 'MEMBER')).toBe('Integrante');
    expect(formatMinistryRoleLabel(MinistryCode.KIDS, 'VOLUNTEER')).toBe('Voluntário');
    expect(formatMinistryRoleLabel(MinistryCode.KIDS, 'MEDIA')).toBe('Mídia');
    expect(formatMinistryRoleLabel(MinistryCode.KIDS, 'CUSTOM')).toBe('CUSTOM');

    expect(
      formatMinistryMembershipLabel({
        ministry: MinistryCode.WORSHIP,
        role: 'MINISTER',
        skills: ['Voz'],
      }),
    ).toBe('Louvor · Ministro');
  });

  it('sanitizes CSV cells against OWASP formula injection and RFC 4180 delimiters', () => {
    expect(sanitizeCsvCell(null)).toBe('');
    expect(sanitizeCsvCell(undefined)).toBe('');
    expect(sanitizeCsvCell('João')).toBe('João');
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+11999990000')).toBe("'+11999990000");
    expect(sanitizeCsvCell('-100')).toBe("'-100");
    expect(sanitizeCsvCell('@admin')).toBe("'@admin");
    expect(sanitizeCsvCell('\tcmd')).toBe("'\tcmd");
    expect(sanitizeCsvCell('\rcmd')).toBe('"\'\rcmd"');
    expect(sanitizeCsvCell('a;b')).toBe('"a;b"');
    expect(sanitizeCsvCell('disse "oi"')).toBe('"disse ""oi"""');
    expect(sanitizeCsvCell('linha1\nlinha2')).toBe('"linha1\nlinha2"');
  });

  it('builds UTF-8 BOM CSV with semicolon delimiter, 15 columns, and omits internal notes', () => {
    const member = makeMember({
      fullName: '=HYPERLINK("https://evil.example","Clique")',
    });
    const csv = buildMembersCsv([member]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).not.toContain('NOTA_INTERNA_SECRETA');

    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(MEMBERS_CSV_HEADERS.join(';'));
    expect(MEMBERS_CSV_HEADERS).toHaveLength(15);

    const row = lines[1] ?? '';
    expect(row).toContain('"\'=HYPERLINK(""https://evil.example"",""Clique"")"');
    expect(row).toContain('Membro;Da igreja');
    expect(row).toContain('14/03/1992;Casado(a);Sim;20/06/2015;10/01/2014');
    expect(row).toContain('Família Souza;Louvor · Ministro, Infantil · Voluntário;São Paulo;SP');
  });

  it('formats birthdays for WhatsApp sorted by day and handles empty list', () => {
    const empty = formatBirthdaysForWhatsApp([], 3);
    expect(empty).toContain('Aniversariantes de Março');
    expect(empty).toContain('Nenhum aniversariante encontrado.');

    const b1 = makeMember({ fullName: 'Carlos Lima', displayName: null, birthDate: '1988-03-25' });
    const b2 = makeMember({
      fullName: 'Ana Costa',
      displayName: 'Aninha',
      birthDate: '1995-03-04',
    });
    const b3 = makeMember({ fullName: 'Sem Data', displayName: null, birthDate: null });

    const formatted = formatBirthdaysForWhatsApp([b1, b3, b2], 3);
    expect(formatted).toContain('🎂 *Aniversariantes de Março* (3)');
    const anaIndex = formatted.indexOf('04/03 — Ana Costa (Aninha)');
    const carlosIndex = formatted.indexOf('25/03 — Carlos Lima');
    const semDataIndex = formatted.indexOf('--/-- — Sem Data');
    expect(anaIndex).toBeGreaterThan(-1);
    expect(carlosIndex).toBeGreaterThan(anaIndex);
    expect(semDataIndex).toBeGreaterThan(carlosIndex);
  });

  it('formats members list for WhatsApp and handles empty list', () => {
    expect(formatMembersListForWhatsApp([], 'Louvor')).toContain('Nenhuma pessoa encontrada.');

    const formatted = formatMembersListForWhatsApp([makeMember()], 'Equipe de Louvor');
    expect(formatted).toContain('📋 *Equipe de Louvor* (1)');
    expect(formatted).toContain(
      '• Maria Souza (Mari) — (11) 99999-1111 [Louvor · Ministro, Infantil · Voluntário]',
    );
  });

  it('defaults MemberDetail360Schema.accountAccess to null and accepts access summary', () => {
    const member = makeMember();
    const { ministries, ...person } = member;

    const withoutAccess = MemberDetail360Schema.parse({
      person,
      family: null,
      guardians: [],
      dependents: [],
      ministries,
    });
    expect(withoutAccess.accountAccess).toBeNull();

    const withAccess = MemberDetail360Schema.parse({
      person,
      family: null,
      guardians: [],
      dependents: [],
      ministries,
      accountAccess: {
        userId: '550e8400-e29b-41d4-a716-446655440099',
        email: 'maria@igreja.com',
        role: 'LEADER',
        isActive: true,
        hasLoggedIn: true,
      },
    });
    expect(withAccess.accountAccess?.role).toBe('LEADER');
  });
});
