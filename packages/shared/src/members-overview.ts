import { z } from 'zod';
import { MemberAccountAccessSummarySchema } from './identity';
import { createPaginatedResponseSchema } from './pagination';
import {
  FamilyDtoSchema,
  ListPeopleQuerySchema,
  PeopleOverviewCountsDtoSchema,
  PersonAffiliation,
  PersonDtoSchema,
  PersonGuardianDtoSchema,
  PersonMaritalStatus,
  PersonMembershipStatus,
  PersonRelationshipDtoSchema,
} from './people';

export const MinistryCode = {
  WORSHIP: 'WORSHIP',
  KIDS: 'KIDS',
} as const;

export type MinistryCode = (typeof MinistryCode)[keyof typeof MinistryCode];

export const MinistryCodeSchema = z.enum([MinistryCode.WORSHIP, MinistryCode.KIDS]);

export const MinistryFilter = {
  WORSHIP: 'WORSHIP',
  KIDS: 'KIDS',
  ANY: 'ANY',
  NONE: 'NONE',
} as const;

export type MinistryFilter = (typeof MinistryFilter)[keyof typeof MinistryFilter];

export const MinistryFilterSchema = z.enum([
  MinistryFilter.WORSHIP,
  MinistryFilter.KIDS,
  MinistryFilter.ANY,
  MinistryFilter.NONE,
]);

export const MEMBERS_EXPORT_MAX_ITEMS = 1000;

export const PersonMinistryMembershipSchema = z.object({
  ministry: MinistryCodeSchema,
  role: z.string().min(1).max(60),
  skills: z.array(z.string().min(1).max(80)),
});

export type PersonMinistryMembershipDto = z.infer<typeof PersonMinistryMembershipSchema>;

export const MemberOverviewItemSchema = PersonDtoSchema.extend({
  ministries: z.array(PersonMinistryMembershipSchema),
});

export type MemberOverviewItemDto = z.infer<typeof MemberOverviewItemSchema>;

export const PaginatedMembersOverviewResponseSchema =
  createPaginatedResponseSchema(MemberOverviewItemSchema);

export type PaginatedMembersOverviewResponse = z.infer<
  typeof PaginatedMembersOverviewResponseSchema
>;

export const MembersOverviewSummarySchema = PeopleOverviewCountsDtoSchema.extend({
  servingTotal: z.number().int().nonnegative(),
  servingWorship: z.number().int().nonnegative(),
  servingKids: z.number().int().nonnegative(),
  referenceMonth: z.number().int().min(1).max(12),
});

export type MembersOverviewSummaryDto = z.infer<typeof MembersOverviewSummarySchema>;

export const MembersExportResponseSchema = z.object({
  data: z.array(MemberOverviewItemSchema),
  totalItems: z.number().int().nonnegative(),
  truncated: z.boolean(),
});

export type MembersExportResponseDto = z.infer<typeof MembersExportResponseSchema>;

export const MemberDetail360Schema = z.object({
  person: PersonDtoSchema,
  family: FamilyDtoSchema.nullable(),
  guardians: z.array(PersonGuardianDtoSchema),
  dependents: z.array(PersonGuardianDtoSchema),
  relationships: z.array(PersonRelationshipDtoSchema).default([]),
  ministries: z.array(PersonMinistryMembershipSchema),
  accountAccess: MemberAccountAccessSummarySchema.nullable().default(null),
});

export type MemberDetail360Dto = z.infer<typeof MemberDetail360Schema>;

function optionalQueryMonth() {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string' && /^\d{1,2}$/.test(value.trim())) {
      return Number(value.trim());
    }
    return value;
  }, z.number().int().min(1, 'Informe um mês entre 1 e 12.').max(12, 'Informe um mês entre 1 e 12.').optional());
}

export const MembersSummaryQuerySchema = z.object({
  month: optionalQueryMonth(),
});

export type MembersSummaryQuery = z.infer<typeof MembersSummaryQuerySchema>;

export const MembersOverviewQuerySchema = ListPeopleQuerySchema.extend({
  ministry: z.preprocess(
    (value) => (value === '' || value === undefined ? undefined : value),
    MinistryFilterSchema.optional(),
  ),
});

export type MembersOverviewQuery = z.infer<typeof MembersOverviewQuerySchema>;

export const MembersExportQuerySchema = MembersOverviewQuerySchema.omit({
  page: true,
  pageSize: true,
});

export type MembersExportQuery = z.infer<typeof MembersExportQuerySchema>;

// --- Labels & formatting helpers ---

export const MINISTRY_CODE_LABELS: Record<MinistryCode, string> = {
  [MinistryCode.WORSHIP]: 'Louvor',
  [MinistryCode.KIDS]: 'Infantil',
};

const WORSHIP_ROLE_LABELS: Record<string, string> = {
  LEADER: 'Líder',
  MINISTER: 'Ministro',
  MEMBER: 'Integrante',
};

const KIDS_ROLE_LABELS: Record<string, string> = {
  LEADER: 'Líder',
  VOLUNTEER: 'Voluntário',
  MEDIA: 'Mídia',
};

const MEMBERSHIP_STATUS_CSV_LABELS: Record<PersonMembershipStatus, string> = {
  [PersonMembershipStatus.MEMBER]: 'Membro',
  [PersonMembershipStatus.ATTENDEE]: 'Congregado',
  [PersonMembershipStatus.VISITOR]: 'Visitante',
};

const AFFILIATION_CSV_LABELS: Record<PersonAffiliation, string> = {
  [PersonAffiliation.CHURCH]: 'Da igreja',
  [PersonAffiliation.VISITOR]: 'Visitante',
};

const MARITAL_STATUS_CSV_LABELS: Record<PersonMaritalStatus, string> = {
  [PersonMaritalStatus.SINGLE]: 'Solteiro(a)',
  [PersonMaritalStatus.MARRIED]: 'Casado(a)',
  [PersonMaritalStatus.WIDOWED]: 'Viúvo(a)',
  [PersonMaritalStatus.DIVORCED]: 'Divorciado(a)',
};

const MONTH_NAMES_PT_BR: ReadonlyArray<string> = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatMinistryRoleLabel(ministry: MinistryCode, role: string): string {
  const map = ministry === MinistryCode.WORSHIP ? WORSHIP_ROLE_LABELS : KIDS_ROLE_LABELS;
  return map[role] ?? role;
}

export function formatMinistryMembershipLabel(membership: PersonMinistryMembershipDto): string {
  return `${MINISTRY_CODE_LABELS[membership.ministry]} · ${formatMinistryRoleLabel(membership.ministry, membership.role)}`;
}

const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }

  let normalized = String(value);
  if (FORMULA_INJECTION_REGEX.test(normalized)) {
    normalized = `'${normalized}`;
  }

  if (/[;"\n\r]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }

  return normalized;
}

export const MEMBERS_CSV_HEADERS: ReadonlyArray<string> = [
  'Nome completo',
  'Apelido',
  'Situação',
  'Vínculo',
  'Telefone',
  'E-mail',
  'Nascimento',
  'Estado civil',
  'Batizado',
  'Data batismo',
  'Entrada',
  'Família',
  'Ministérios',
  'Cidade',
  'UF',
];

function formatIsoDatePtBr(value: string | null): string {
  if (!value) {
    return '';
  }
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) {
    return value;
  }
  return `${day}/${month}/${year}`;
}

export function buildMembersCsv(items: ReadonlyArray<MemberOverviewItemDto>): string {
  const headerLine = MEMBERS_CSV_HEADERS.map((header) => sanitizeCsvCell(header)).join(';');

  const rows = items.map((item) => {
    const baptizedLabel = item.isBaptized === true ? 'Sim' : item.isBaptized === false ? 'Não' : '';
    const ministriesLabel = item.ministries
      .map((membership) => formatMinistryMembershipLabel(membership))
      .join(', ');

    const columns: ReadonlyArray<string | null> = [
      item.fullName,
      item.displayName,
      MEMBERSHIP_STATUS_CSV_LABELS[item.membershipStatus],
      AFFILIATION_CSV_LABELS[item.affiliation],
      item.phone,
      item.email,
      formatIsoDatePtBr(item.birthDate),
      item.maritalStatus ? MARITAL_STATUS_CSV_LABELS[item.maritalStatus] : '',
      baptizedLabel,
      formatIsoDatePtBr(item.baptismDate),
      formatIsoDatePtBr(item.joinedChurchAt),
      item.family?.name ?? '',
      ministriesLabel,
      item.addressCity,
      item.addressState,
    ];

    return columns.map((col) => sanitizeCsvCell(col)).join(';');
  });

  return `\uFEFF${[headerLine, ...rows].join('\r\n')}`;
}

function getMonthNamePtBr(month: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return `Mês ${month}`;
  }
  return MONTH_NAMES_PT_BR[month - 1] ?? `Mês ${month}`;
}

function parseBirthDay(birthDate: string | null): number {
  if (!birthDate) {
    return Number.POSITIVE_INFINITY;
  }
  const parts = birthDate.split('-');
  const day = Number(parts[2]);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : Number.POSITIVE_INFINITY;
}

function formatBirthDayMonth(birthDate: string | null): string {
  if (!birthDate) {
    return '--/--';
  }
  const [, month, day] = birthDate.split('-');
  if (!month || !day) {
    return '--/--';
  }
  return `${day}/${month}`;
}

export function formatBirthdaysForWhatsApp(
  items: ReadonlyArray<MemberOverviewItemDto>,
  month: number,
): string {
  const monthName = getMonthNamePtBr(month);
  if (items.length === 0) {
    return `🎂 *Aniversariantes de ${monthName}*\n\nNenhum aniversariante encontrado.`;
  }

  const sorted = [...items].sort((a, b) => {
    const dayDiff = parseBirthDay(a.birthDate) - parseBirthDay(b.birthDate);
    if (dayDiff !== 0) {
      return dayDiff;
    }
    return a.fullName.localeCompare(b.fullName, 'pt-BR');
  });

  const lines = sorted.map((item) => {
    const display = item.displayName ? ` (${item.displayName})` : '';
    return `• ${formatBirthDayMonth(item.birthDate)} — ${item.fullName}${display}`;
  });

  return `🎂 *Aniversariantes de ${monthName}* (${sorted.length})\n\n${lines.join('\n')}`;
}

export function formatMembersListForWhatsApp(
  items: ReadonlyArray<MemberOverviewItemDto>,
  title: string,
): string {
  const safeTitle = title.trim() || 'Lista de pessoas';
  if (items.length === 0) {
    return `📋 *${safeTitle}*\n\nNenhuma pessoa encontrada.`;
  }

  const lines = items.map((item) => {
    const display = item.displayName ? ` (${item.displayName})` : '';
    const phonePart = item.phone ? ` — ${item.phone}` : '';
    const ministriesPart =
      item.ministries.length > 0
        ? ` [${item.ministries.map((m) => formatMinistryMembershipLabel(m)).join(', ')}]`
        : '';
    return `• ${item.fullName}${display}${phonePart}${ministriesPart}`;
  });

  return `📋 *${safeTitle}* (${items.length})\n\n${lines.join('\n')}`;
}
