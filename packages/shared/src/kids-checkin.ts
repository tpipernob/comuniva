import { z } from 'zod';
import {
  BirthDateSchema,
  GuardianRelationshipSchema,
  PersonAffiliationSchema,
  PersonGenderSchema,
} from './people';

export const KIDS_ALERT_COOLDOWN_SECONDS = 30;
export const DEFAULT_KIDS_ALERT_PREFIX = 'Ministério Infantil';
export const DEFAULT_KIDS_ALERT_DURATION_SECONDS = 20;
export const DEFAULT_KIDS_MAX_CHILD_AGE_YEARS = 12;
export const KIDS_ADULT_AGE_YEARS = 18;
export const KIDS_AUTO_SESSION_SAFETY_CAP_MINUTES = 120;
export const DEFAULT_KIDS_SESSION_EXTEND_MINUTES = 30;
export const DEFAULT_KIDS_OPEN_MINUTES_BEFORE = 30;

export const KidsTeamRole = {
  LEADER: 'LEADER',
  VOLUNTEER: 'VOLUNTEER',
  MEDIA: 'MEDIA',
} as const;

export type KidsTeamRole = (typeof KidsTeamRole)[keyof typeof KidsTeamRole];

export const KidsTeamRoleSchema = z.enum([
  KidsTeamRole.LEADER,
  KidsTeamRole.VOLUNTEER,
  KidsTeamRole.MEDIA,
]);

export const KidsAlertDisplayMode = {
  CODE_ONLY: 'CODE_ONLY',
  CODE_AND_FIRST_NAME: 'CODE_AND_FIRST_NAME',
} as const;

export type KidsAlertDisplayMode = (typeof KidsAlertDisplayMode)[keyof typeof KidsAlertDisplayMode];

export const KidsAlertDisplayModeSchema = z.enum([
  KidsAlertDisplayMode.CODE_ONLY,
  KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
]);

export const KidsRoomCheckinMode = {
  PICKUP_CODE: 'PICKUP_CODE',
  ATTENDANCE: 'ATTENDANCE',
} as const;

export type KidsRoomCheckinMode = (typeof KidsRoomCheckinMode)[keyof typeof KidsRoomCheckinMode];

export const KidsRoomCheckinModeSchema = z.enum([
  KidsRoomCheckinMode.PICKUP_CODE,
  KidsRoomCheckinMode.ATTENDANCE,
]);

export const KidsSessionStatus = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;

export type KidsSessionStatus = (typeof KidsSessionStatus)[keyof typeof KidsSessionStatus];

export const KidsSessionStatusSchema = z.enum([KidsSessionStatus.OPEN, KidsSessionStatus.CLOSED]);

export const KidsSessionCloseReason = {
  MANUAL: 'MANUAL',
  AUTO_ON_TIME: 'AUTO_ON_TIME',
  AUTO_AFTER_LAST_CHECKOUT: 'AUTO_AFTER_LAST_CHECKOUT',
  AUTO_SAFETY_CAP: 'AUTO_SAFETY_CAP',
} as const;

export type KidsSessionCloseReason =
  (typeof KidsSessionCloseReason)[keyof typeof KidsSessionCloseReason];

export const KidsSessionCloseReasonSchema = z.enum([
  KidsSessionCloseReason.MANUAL,
  KidsSessionCloseReason.AUTO_ON_TIME,
  KidsSessionCloseReason.AUTO_AFTER_LAST_CHECKOUT,
  KidsSessionCloseReason.AUTO_SAFETY_CAP,
]);

export const KidsCheckinStatus = {
  CHECKED_IN: 'CHECKED_IN',
  CHECKED_OUT: 'CHECKED_OUT',
  CANCELLED: 'CANCELLED',
} as const;

export type KidsCheckinStatus = (typeof KidsCheckinStatus)[keyof typeof KidsCheckinStatus];

export const KidsCheckinStatusSchema = z.enum([
  KidsCheckinStatus.CHECKED_IN,
  KidsCheckinStatus.CHECKED_OUT,
  KidsCheckinStatus.CANCELLED,
]);

export const KidsAlertReason = {
  CRYING: 'CRYING',
  DIAPER_BATHROOM: 'DIAPER_BATHROOM',
  FEEDING: 'FEEDING',
  HEALTH_URGENT: 'HEALTH_URGENT',
  OTHER: 'OTHER',
} as const;

export type KidsAlertReason = (typeof KidsAlertReason)[keyof typeof KidsAlertReason];

export const KidsAlertReasonSchema = z.enum([
  KidsAlertReason.CRYING,
  KidsAlertReason.DIAPER_BATHROOM,
  KidsAlertReason.FEEDING,
  KidsAlertReason.HEALTH_URGENT,
  KidsAlertReason.OTHER,
]);

export const KidsAlertStatus = {
  PENDING: 'PENDING',
  DISPLAYED: 'DISPLAYED',
  RESOLVED: 'RESOLVED',
  CANCELLED: 'CANCELLED',
} as const;

export type KidsAlertStatus = (typeof KidsAlertStatus)[keyof typeof KidsAlertStatus];

export const KidsAlertStatusSchema = z.enum([
  KidsAlertStatus.PENDING,
  KidsAlertStatus.DISPLAYED,
  KidsAlertStatus.RESOLVED,
  KidsAlertStatus.CANCELLED,
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const START_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidKidsCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function emptyToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function optionalNullableTrimmed(max: number, message: string) {
  return z.preprocess(emptyToNull, z.string().max(max, message).nullable().optional());
}

function optionalNullableUuid(message: string) {
  return z.preprocess(
    (value) => (value === '' ? null : value),
    z.string().uuid(message).nullable().optional(),
  );
}

// --- Pure helpers ---

export function formatPickupCode(pickupNumber: number): string {
  const safe = Math.max(1, Math.trunc(pickupNumber));
  return safe < 100 ? String(safe).padStart(2, '0') : String(safe);
}

export function slugifyKidsRoomName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export interface KidsRoomSuggestionCandidate {
  id: string;
  minAgeYears: number;
  maxAgeYears: number;
  displayOrder: number;
  isActive: boolean;
}

export interface KidsRoomAgeCandidate extends KidsRoomSuggestionCandidate {
  name: string;
}

export interface KidsRoomAgeEvaluation<T extends KidsRoomAgeCandidate = KidsRoomAgeCandidate> {
  isOutsideRoomRange: boolean;
  requiresConfirmation: boolean;
  ageSuggestedRoom: T | null;
  selectedRoom: T | null;
}

export function isAgeWithinKidsRoom(
  room: Pick<KidsRoomSuggestionCandidate, 'minAgeYears' | 'maxAgeYears'>,
  ageYears: number,
): boolean {
  return ageYears >= room.minAgeYears && ageYears <= room.maxAgeYears;
}

export function evaluateKidsRoomAgeMatch<T extends KidsRoomAgeCandidate>(input: {
  rooms: T[];
  selectedRoomId: string | null | undefined;
  ageYears: number | null | undefined;
  defaultRoomId?: string | null;
}): KidsRoomAgeEvaluation<T> {
  const selectedRoom = input.selectedRoomId
    ? (input.rooms.find((room) => room.id === input.selectedRoomId) ?? null)
    : null;

  if (input.ageYears === null || input.ageYears === undefined || Number.isNaN(input.ageYears)) {
    return {
      isOutsideRoomRange: false,
      requiresConfirmation: false,
      ageSuggestedRoom: null,
      selectedRoom,
    };
  }

  const ageSuggestedRoomId = suggestKidsRoomForAge(input.rooms, input.ageYears, null);
  const ageSuggestedRoom = ageSuggestedRoomId
    ? (input.rooms.find((room) => room.id === ageSuggestedRoomId) ?? null)
    : null;

  const isOutsideRoomRange =
    selectedRoom !== null && !isAgeWithinKidsRoom(selectedRoom, input.ageYears);
  const isConfiguredDefault = Boolean(
    input.defaultRoomId && selectedRoom && selectedRoom.id === input.defaultRoomId,
  );

  return {
    isOutsideRoomRange,
    requiresConfirmation: isOutsideRoomRange && !isConfiguredDefault,
    ageSuggestedRoom,
    selectedRoom,
  };
}

export function suggestKidsRoomForAge(
  rooms: KidsRoomSuggestionCandidate[],
  ageYears: number | null,
  defaultRoomId?: string | null,
): string | null {
  const activeRooms = rooms.filter((room) => room.isActive);
  if (defaultRoomId && activeRooms.some((room) => room.id === defaultRoomId)) {
    return defaultRoomId;
  }

  if (ageYears === null) {
    return null;
  }

  const ordered = [...activeRooms].sort(
    (a, b) =>
      a.displayOrder - b.displayOrder ||
      a.minAgeYears - b.minAgeYears ||
      a.maxAgeYears - b.maxAgeYears,
  );

  const match = ordered.find(
    (room) => ageYears >= room.minAgeYears && ageYears <= room.maxAgeYears,
  );
  return match?.id ?? null;
}

export interface KidsChildEligibilityInput {
  ageYears: number | null;
  hasGuardians: boolean;
  hasKidsProfile: boolean;
  hasUserAccount: boolean;
  isCheckedInActiveSession?: boolean;
  rooms: Pick<KidsRoomSuggestionCandidate, 'maxAgeYears' | 'isActive'>[];
}

export function getKidsMaxEligibleAgeYears(
  rooms: Pick<KidsRoomSuggestionCandidate, 'maxAgeYears' | 'isActive'>[],
): number {
  const activeMaxAges = rooms.filter((room) => room.isActive).map((room) => room.maxAgeYears);
  if (activeMaxAges.length === 0) {
    return DEFAULT_KIDS_MAX_CHILD_AGE_YEARS;
  }
  return Math.min(
    KIDS_ADULT_AGE_YEARS - 1,
    Math.max(DEFAULT_KIDS_MAX_CHILD_AGE_YEARS, Math.max(...activeMaxAges)),
  );
}

export function isEligibleKidsCheckinChild(input: KidsChildEligibilityInput): boolean {
  if (input.isCheckedInActiveSession) {
    return true;
  }

  if (input.ageYears !== null) {
    if (input.ageYears >= KIDS_ADULT_AGE_YEARS) {
      return false;
    }
    return input.ageYears <= getKidsMaxEligibleAgeYears(input.rooms) || input.hasKidsProfile;
  }

  return input.hasKidsProfile || (input.hasGuardians && !input.hasUserAccount);
}

export function extractChildFirstName(fullName: string, displayName?: string | null): string {
  const preferred = displayName?.trim() || fullName.trim();
  const firstToken = preferred.split(/\s+/)[0] ?? '';
  return firstToken;
}

export function formatKidsAlertDisplayMessage(input: {
  mode: KidsAlertDisplayMode;
  prefix: string;
  roomName: string;
  pickupCode: string | null;
  childFirstName: string;
}): string {
  const prefix = input.prefix.trim() || DEFAULT_KIDS_ALERT_PREFIX;
  const header = `${prefix} (${input.roomName.trim()})`;
  if (!input.pickupCode) {
    const safeFirstName = extractChildFirstName(input.childFirstName);
    return `${header} — Responsável por ${safeFirstName}, favor comparecer`;
  }
  if (input.mode === KidsAlertDisplayMode.CODE_AND_FIRST_NAME) {
    const safeFirstName = extractChildFirstName(input.childFirstName);
    return `${header} — Responsável por ${safeFirstName} (#${input.pickupCode}), favor comparecer`;
  }
  return `${header} — Código #${input.pickupCode}, favor comparecer`;
}

export function formatCheckinReceiptForWhatsApp(input: {
  churchName: string;
  sessionTitle: string;
  childName: string;
  roomName: string;
  pickupCode: string;
}): string {
  return [
    `*${input.churchName.trim()} — Ministério Infantil*`,
    `Culto: ${input.sessionTitle.trim()}`,
    `Criança: ${input.childName.trim()}`,
    `Sala: ${input.roomName.trim()}`,
    `Código para retirada: *#${input.pickupCode.trim()}*`,
    '',
    'Apresente este código ao retirar a criança. Deus abençoe!',
  ].join('\n');
}

export function buildWhatsAppShareUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  if (!phone) {
    return null;
  }
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 10) {
    return null;
  }
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppTextShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export interface ResolveKidsCheckinShortcutRoomInput {
  roomRef?: string | null;
  activeRooms: ReadonlyArray<{ id: string; slug: string; name: string }>;
  todayScheduledRoomIds?: ReadonlyArray<string>;
}

export interface ResolveKidsCheckinShortcutRoomResult {
  roomId: string | null;
  source: 'param' | 'schedule' | 'all';
  notFound: boolean;
}

export function resolveKidsCheckinShortcutRoom(
  input: ResolveKidsCheckinShortcutRoomInput,
): ResolveKidsCheckinShortcutRoomResult {
  const normalizedRef = input.roomRef?.trim();
  if (normalizedRef) {
    const lowerRef = normalizedRef.toLowerCase();
    const matched = input.activeRooms.find(
      (room) => room.id === normalizedRef || room.slug.toLowerCase() === lowerRef,
    );
    if (matched) {
      return { roomId: matched.id, source: 'param', notFound: false };
    }
    return { roomId: null, source: 'all', notFound: true };
  }

  const activeIds = new Set(input.activeRooms.map((room) => room.id));
  const uniqueActiveScheduled = Array.from(
    new Set((input.todayScheduledRoomIds ?? []).filter((id) => activeIds.has(id))),
  );
  if (uniqueActiveScheduled.length === 1) {
    return { roomId: uniqueActiveScheduled[0]!, source: 'schedule', notFound: false };
  }

  return { roomId: null, source: 'all', notFound: false };
}

export function buildKidsCheckinShortcutPath(roomRef?: string | null): string {
  const trimmed = roomRef?.trim();
  if (!trimmed) {
    return '/checkin';
  }
  return `/checkin/${encodeURIComponent(trimmed)}`;
}

export function formatKidsCheckinShortcutWhatsAppMessage(input: {
  churchName: string;
  url: string;
  roomName?: string | null;
  roomAgeRange?: string | null;
}): string {
  const church = input.churchName.trim();
  const roomName = input.roomName?.trim();
  const roomAgeRange = input.roomAgeRange?.trim();
  const targetLabel = roomName
    ? roomAgeRange
      ? `Sala ${roomName} (${roomAgeRange})`
      : `Sala ${roomName}`
    : 'Recepção Geral (Todas as salas)';

  return [
    `*${church} — Check-in do Ministério Infantil*`,
    `Atalho: ${targetLabel}`,
    `Acesse direto: ${input.url.trim()}`,
  ].join('\n');
}

export function formatAllKidsCheckinShortcutsWhatsAppMessage(input: {
  churchName: string;
  generalUrl: string;
  rooms: ReadonlyArray<{
    name: string;
    ageRange?: string | null;
    url: string;
  }>;
}): string {
  const church = input.churchName.trim();
  const lines: string[] = [
    `*${church} — Atalhos de Check-in do Ministério Infantil*`,
    '',
    '*Recepção Geral (todas as salas):*',
    input.generalUrl.trim(),
  ];

  if (input.rooms.length > 0) {
    lines.push('', '*Salas:*');
    for (const room of input.rooms) {
      const name = room.name.trim();
      const age = room.ageRange?.trim();
      const label = age ? `*${name}* (${age})` : `*${name}*`;
      lines.push(`• ${label}: ${room.url.trim()}`);
    }
  }

  lines.push('', 'Salve esta mensagem ou abra o link da sua sala ao chegar no culto!');
  return lines.join('\n');
}

// --- Timezone & automatic session schedule helpers ---

const WEEKDAY_SHORT_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function parseTimeToMinutes(time: string): number {
  const [hoursStr, minutesStr] = time.split(':');
  return Number(hoursStr) * 60 + Number(minutesStr);
}

export function subtractMinutesFromTime(time: string, minutes: number): string {
  const total = Math.max(0, parseTimeToMinutes(time) - Math.max(0, Math.trunc(minutes)));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function addDaysToIsoDate(dateIso: string, days: number): string {
  const [year, month, day] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

function isoDateToUtcDayNumber(dateIso: string): number {
  const [year, month, day] = dateIso.split('-').map(Number);
  return Math.floor(Date.UTC(year ?? 2026, (month ?? 1) - 1, day ?? 1) / 86_400_000);
}

export interface ZonedDateParts {
  dateIso: string;
  dayOfWeek: number;
  minutesOfDay: number;
}

export function getZonedDateParts(now: Date, timeZone: string): ZonedDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(now);
  const partMap = new Map<string, string>();
  for (const part of parts) {
    partMap.set(part.type, part.value);
  }
  const year = partMap.get('year') ?? '1970';
  const month = partMap.get('month') ?? '01';
  const day = partMap.get('day') ?? '01';
  const hour = Number(partMap.get('hour') ?? '0') % 24;
  const minute = Number(partMap.get('minute') ?? '0');
  const weekday = partMap.get('weekday') ?? 'Sun';
  return {
    dateIso: `${year}-${month}-${day}`,
    dayOfWeek: WEEKDAY_SHORT_TO_INDEX[weekday] ?? 0,
    minutesOfDay: hour * 60 + minute,
  };
}

export function zonedLocalToUtc(dateIso: string, time: string, timeZone: string): Date {
  const [year, month, day] = dateIso.split('-').map(Number);
  const desiredMinutes = parseTimeToMinutes(time);
  const desiredHour = Math.floor(desiredMinutes / 60);
  const desiredMinute = desiredMinutes % 60;
  const desiredDayNumber = isoDateToUtcDayNumber(dateIso);

  let candidateMs = Date.UTC(year ?? 2026, (month ?? 1) - 1, day ?? 1, desiredHour, desiredMinute);
  for (let i = 0; i < 2; i += 1) {
    const actual = getZonedDateParts(new Date(candidateMs), timeZone);
    const actualDayNumber = isoDateToUtcDayNumber(actual.dateIso);
    const deltaMinutes =
      (desiredDayNumber - actualDayNumber) * 1440 + (desiredMinutes - actual.minutesOfDay);
    if (deltaMinutes === 0) {
      break;
    }
    candidateMs += deltaMinutes * 60_000;
  }
  return new Date(candidateMs);
}

export interface KidsServiceScheduleCandidate {
  id: string;
  title: string;
  dayOfWeek: number;
  startTime: string;
  openMinutesBefore: number;
  autoCloseTime: string;
  isActive: boolean;
}

export function computeNextScheduledKidsSession(
  schedules: KidsServiceScheduleCandidate[],
  now: Date,
  timeZone: string,
  existingOccurrenceKeys: ReadonlySet<string>,
): NextScheduledKidsSessionDto | null {
  const activeSchedules = schedules.filter((s) => s.isActive);
  if (activeSchedules.length === 0) {
    return null;
  }

  const today = getZonedDateParts(now, timeZone);
  const candidates: Array<NextScheduledKidsSessionDto & { opensAtMs: number }> = [];

  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const dateIso = addDaysToIsoDate(today.dateIso, dayOffset);
    const dayOfWeek = (today.dayOfWeek + dayOffset) % 7;

    for (const schedule of activeSchedules) {
      if (schedule.dayOfWeek !== dayOfWeek) {
        continue;
      }
      const key = `${schedule.id}:${dateIso}`;
      if (existingOccurrenceKeys.has(key)) {
        continue;
      }
      const openTime = subtractMinutesFromTime(schedule.startTime, schedule.openMinutesBefore);
      const opensAt = zonedLocalToUtc(dateIso, openTime, timeZone);
      const scheduledCloseAt = zonedLocalToUtc(dateIso, schedule.autoCloseTime, timeZone);
      if (scheduledCloseAt.getTime() <= now.getTime()) {
        continue;
      }
      candidates.push({
        scheduleId: schedule.id,
        title: schedule.title,
        dayOfWeek: schedule.dayOfWeek,
        sessionDate: dateIso,
        startTime: schedule.startTime,
        openTime,
        autoCloseTime: schedule.autoCloseTime,
        opensAt: opensAt.toISOString(),
        scheduledCloseAt: scheduledCloseAt.toISOString(),
        isToday: dayOffset === 0,
        isOpenWindowNow:
          now.getTime() >= opensAt.getTime() && now.getTime() < scheduledCloseAt.getTime(),
        opensAtMs: opensAt.getTime(),
      });
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort(
    (a, b) =>
      a.opensAtMs - b.opensAtMs ||
      a.startTime.localeCompare(b.startTime) ||
      a.title.localeCompare(b.title),
  );
  const { opensAtMs: _ignore, ...next } = candidates[0]!;
  return next;
}

// --- Input & Query Schemas ---

export const UpdateKidsChurchSettingsSchema = z
  .object({
    alertDisplayMode: KidsAlertDisplayModeSchema.optional(),
    alertPrefix: z
      .string()
      .trim()
      .min(2, 'O prefixo do aviso deve ter pelo menos 2 caracteres.')
      .max(60, 'O prefixo do aviso deve ter no máximo 60 caracteres.')
      .optional(),
    alertDefaultDurationSeconds: z
      .number()
      .int('A duração deve ser um número inteiro de segundos.')
      .min(5, 'A duração mínima é 5 segundos.')
      .max(120, 'A duração máxima é 120 segundos.')
      .optional(),
  })
  .refine(
    (data) =>
      data.alertDisplayMode !== undefined ||
      data.alertPrefix !== undefined ||
      data.alertDefaultDurationSeconds !== undefined,
    { message: 'Informe ao menos uma configuração para atualizar.' },
  );

export type UpdateKidsChurchSettingsInput = z.infer<typeof UpdateKidsChurchSettingsSchema>;

export const CreateKidsTeamMemberSchema = z.object({
  personId: z.string().uuid('Pessoa inválida.'),
  role: KidsTeamRoleSchema.optional(),
  notes: optionalNullableTrimmed(500, 'As observações devem ter no máximo 500 caracteres.'),
});

export type CreateKidsTeamMemberInput = z.infer<typeof CreateKidsTeamMemberSchema>;

export const UpdateKidsTeamMemberSchema = z
  .object({
    role: KidsTeamRoleSchema.optional(),
    isActive: z.boolean().optional(),
    notes: optionalNullableTrimmed(500, 'As observações devem ter no máximo 500 caracteres.'),
  })
  .refine(
    (data) => data.role !== undefined || data.isActive !== undefined || data.notes !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export type UpdateKidsTeamMemberInput = z.infer<typeof UpdateKidsTeamMemberSchema>;

export const CreateKidsRoomSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome da sala deve ter pelo menos 2 caracteres.')
      .max(80, 'O nome da sala deve ter no máximo 80 caracteres.'),
    minAgeYears: z.number().int().min(0, 'A idade mínima não pode ser negativa.').max(18),
    maxAgeYears: z.number().int().min(0).max(18, 'A idade máxima deve ser até 18 anos.'),
    displayOrder: z.number().int().min(0).max(999).optional(),
    capacity: z.number().int().min(1, 'A capacidade mínima é 1.').max(500).nullable().optional(),
    notes: optionalNullableTrimmed(240, 'As observações devem ter no máximo 240 caracteres.'),
    checkinMode: KidsRoomCheckinModeSchema.optional(),
  })
  .refine((data) => data.maxAgeYears >= data.minAgeYears, {
    message: 'A idade máxima deve ser maior ou igual à idade mínima.',
  });

export type CreateKidsRoomInput = z.infer<typeof CreateKidsRoomSchema>;

export const UpdateKidsRoomSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome da sala deve ter pelo menos 2 caracteres.')
      .max(80, 'O nome da sala deve ter no máximo 80 caracteres.')
      .optional(),
    minAgeYears: z.number().int().min(0).max(18).optional(),
    maxAgeYears: z.number().int().min(0).max(18).optional(),
    displayOrder: z.number().int().min(0).max(999).optional(),
    capacity: z.number().int().min(1).max(500).nullable().optional(),
    notes: optionalNullableTrimmed(240, 'As observações devem ter no máximo 240 caracteres.'),
    checkinMode: KidsRoomCheckinModeSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.minAgeYears !== undefined ||
      data.maxAgeYears !== undefined ||
      data.displayOrder !== undefined ||
      data.capacity !== undefined ||
      data.notes !== undefined ||
      data.checkinMode !== undefined ||
      data.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  )
  .refine(
    (data) =>
      data.minAgeYears === undefined ||
      data.maxAgeYears === undefined ||
      data.maxAgeYears >= data.minAgeYears,
    { message: 'A idade máxima deve ser maior ou igual à idade mínima.' },
  );

export type UpdateKidsRoomInput = z.infer<typeof UpdateKidsRoomSchema>;

export const UpsertMyChildCareSchema = z.object({
  allergies: optionalNullableTrimmed(400, 'As alergias devem ter no máximo 400 caracteres.'),
  medicalNotes: optionalNullableTrimmed(
    400,
    'Os cuidados médicos devem ter no máximo 400 caracteres.',
  ),
  specialNeeds: optionalNullableTrimmed(
    400,
    'As necessidades especiais devem ter no máximo 400 caracteres.',
  ),
});

export type UpsertMyChildCareInput = z.infer<typeof UpsertMyChildCareSchema>;

export const UpsertKidsChildProfileSchema = UpsertMyChildCareSchema.extend({
  defaultRoomId: optionalNullableUuid('Sala padrão inválida.'),
  internalNotes: optionalNullableTrimmed(
    1000,
    'As observações internas devem ter no máximo 1000 caracteres.',
  ),
});

export type UpsertKidsChildProfileInput = z.infer<typeof UpsertKidsChildProfileSchema>;

export const SearchKidsChildrenQuerySchema = z.object({
  search: z.preprocess(
    emptyToUndefined,
    z.string().max(120, 'O termo de busca deve ter no máximo 120 caracteres.').optional(),
  ),
  sessionId: z.preprocess(
    emptyToUndefined,
    z.string().uuid('Sessão de check-in inválida.').optional(),
  ),
});

export type SearchKidsChildrenQuery = z.infer<typeof SearchKidsChildrenQuerySchema>;

export const CreateKidsServiceScheduleSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O título do culto deve ter pelo menos 2 caracteres.')
      .max(100, 'O título do culto deve ter no máximo 100 caracteres.'),
    dayOfWeek: z
      .number()
      .int('Informe um dia da semana válido.')
      .min(0, 'Dia da semana inválido.')
      .max(6, 'Dia da semana inválido.'),
    startTime: z.string().trim().regex(START_TIME_REGEX, 'Informe o horário no formato HH:MM.'),
    openMinutesBefore: z
      .number()
      .int('A antecedência deve ser um número inteiro de minutos.')
      .min(0, 'A antecedência não pode ser negativa.')
      .max(180, 'A antecedência máxima é de 180 minutos.')
      .default(DEFAULT_KIDS_OPEN_MINUTES_BEFORE),
    autoCloseTime: z
      .string()
      .trim()
      .regex(START_TIME_REGEX, 'Informe o horário de encerramento no formato HH:MM.'),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(999).optional(),
    notes: optionalNullableTrimmed(500, 'As observações devem ter no máximo 500 caracteres.'),
  })
  .refine((data) => parseTimeToMinutes(data.autoCloseTime) > parseTimeToMinutes(data.startTime), {
    message: 'O horário de encerramento deve ser posterior ao horário do culto.',
    path: ['autoCloseTime'],
  })
  .refine((data) => parseTimeToMinutes(data.startTime) - data.openMinutesBefore >= 0, {
    message: 'A abertura da recepção deve permanecer no mesmo dia (a partir de 00:00).',
    path: ['openMinutesBefore'],
  });

export type CreateKidsServiceScheduleInput = z.infer<typeof CreateKidsServiceScheduleSchema>;

export const UpdateKidsServiceScheduleSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O título do culto deve ter pelo menos 2 caracteres.')
      .max(100, 'O título do culto deve ter no máximo 100 caracteres.')
      .optional(),
    dayOfWeek: z.number().int().min(0).max(6).optional(),
    startTime: z
      .string()
      .trim()
      .regex(START_TIME_REGEX, 'Informe o horário no formato HH:MM.')
      .optional(),
    openMinutesBefore: z.number().int().min(0).max(180).optional(),
    autoCloseTime: z
      .string()
      .trim()
      .regex(START_TIME_REGEX, 'Informe o horário de encerramento no formato HH:MM.')
      .optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(999).optional(),
    notes: optionalNullableTrimmed(500, 'As observações devem ter no máximo 500 caracteres.'),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.dayOfWeek !== undefined ||
      data.startTime !== undefined ||
      data.openMinutesBefore !== undefined ||
      data.autoCloseTime !== undefined ||
      data.isActive !== undefined ||
      data.displayOrder !== undefined ||
      data.notes !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  )
  .refine(
    (data) =>
      data.startTime === undefined ||
      data.autoCloseTime === undefined ||
      parseTimeToMinutes(data.autoCloseTime) > parseTimeToMinutes(data.startTime),
    {
      message: 'O horário de encerramento deve ser posterior ao horário do culto.',
      path: ['autoCloseTime'],
    },
  )
  .refine(
    (data) =>
      data.startTime === undefined ||
      data.openMinutesBefore === undefined ||
      parseTimeToMinutes(data.startTime) - data.openMinutesBefore >= 0,
    {
      message: 'A abertura da recepção deve permanecer no mesmo dia (a partir de 00:00).',
      path: ['openMinutesBefore'],
    },
  );

export type UpdateKidsServiceScheduleInput = z.infer<typeof UpdateKidsServiceScheduleSchema>;

export const ExtendKidsSessionSchema = z.object({
  minutes: z
    .number()
    .int('A prorrogação deve ser um número inteiro de minutos.')
    .min(15, 'A prorrogação mínima é de 15 minutos.')
    .max(120, 'A prorrogação máxima é de 120 minutos.')
    .default(DEFAULT_KIDS_SESSION_EXTEND_MINUTES),
});

export type ExtendKidsSessionInput = z.infer<typeof ExtendKidsSessionSchema>;

export const CreateKidsSessionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'O título do culto deve ter pelo menos 2 caracteres.')
      .max(100, 'O título do culto deve ter no máximo 100 caracteres.'),
    sessionDate: z
      .string()
      .trim()
      .regex(ISO_DATE_REGEX, 'Informe a data do culto no formato AAAA-MM-DD.')
      .refine(isValidKidsCalendarDate, 'A data do culto não existe no calendário.'),
    startTime: z.preprocess(
      emptyToNull,
      z
        .string()
        .regex(START_TIME_REGEX, 'Informe o horário no formato HH:MM.')
        .nullable()
        .optional(),
    ),
    autoCloseTime: z.preprocess(
      emptyToNull,
      z
        .string()
        .regex(START_TIME_REGEX, 'Informe o horário de encerramento no formato HH:MM.')
        .nullable()
        .optional(),
    ),
    notes: optionalNullableTrimmed(500, 'As observações devem ter no máximo 500 caracteres.'),
  })
  .refine(
    (data) =>
      !data.startTime ||
      !data.autoCloseTime ||
      parseTimeToMinutes(data.autoCloseTime) > parseTimeToMinutes(data.startTime),
    {
      message: 'O horário de encerramento deve ser posterior ao horário do culto.',
      path: ['autoCloseTime'],
    },
  );

export type CreateKidsSessionInput = z.infer<typeof CreateKidsSessionSchema>;

export const CloseKidsSessionSchema = z.object({
  forceCloseWithActiveCheckins: z.boolean().optional(),
});

export type CloseKidsSessionInput = z.infer<typeof CloseKidsSessionSchema>;

export const CreateKidsCheckinSchema = z.object({
  childPersonId: z.string().uuid('Criança inválida.'),
  roomId: z.string().uuid('Sala inválida.'),
  droppedOffByPersonId: optionalNullableUuid('Responsável inválido.'),
  droppedOffByName: optionalNullableTrimmed(120, 'O nome deve ter no máximo 120 caracteres.'),
  checkinNotes: optionalNullableTrimmed(
    240,
    'As observações do check-in devem ter no máximo 240 caracteres.',
  ),
});

export type CreateKidsCheckinInput = z.infer<typeof CreateKidsCheckinSchema>;

export const BatchCreateKidsCheckinSchema = z.object({
  roomId: z.string().uuid('Sala inválida.'),
  childPersonIds: z
    .array(z.string().uuid('Criança inválida.'))
    .min(1, 'Selecione ao menos uma criança.')
    .max(100, 'Selecione no máximo 100 crianças por vez.')
    .refine((ids) => new Set(ids).size === ids.length, 'Há crianças duplicadas na seleção.'),
  checkinNotes: optionalNullableTrimmed(
    240,
    'As observações do check-in devem ter no máximo 240 caracteres.',
  ),
});

export type BatchCreateKidsCheckinInput = z.infer<typeof BatchCreateKidsCheckinSchema>;

export const QuickVisitorCheckinSchema = z
  .object({
    childFullName: z
      .string()
      .trim()
      .min(2, 'O nome da criança deve ter pelo menos 2 caracteres.')
      .max(120, 'O nome da criança deve ter no máximo 120 caracteres.'),
    childDisplayName: optionalNullableTrimmed(60, 'O apelido deve ter no máximo 60 caracteres.'),
    childBirthDate: z.preprocess(emptyToNull, BirthDateSchema.nullable().optional()),
    childApproximateAgeYears: z.preprocess(
      (value) => (value === '' ? null : value),
      z.number().int().min(0).max(18).nullable().optional(),
    ),
    childGender: z.preprocess(
      (value) => (value === '' ? null : value),
      PersonGenderSchema.nullable().optional(),
    ),
    affiliation: PersonAffiliationSchema.optional(),
    allergies: optionalNullableTrimmed(400, 'As alergias devem ter no máximo 400 caracteres.'),
    medicalNotes: optionalNullableTrimmed(
      400,
      'Os cuidados médicos devem ter no máximo 400 caracteres.',
    ),
    specialNeeds: optionalNullableTrimmed(
      400,
      'As necessidades especiais devem ter no máximo 400 caracteres.',
    ),
    guardianFullName: optionalNullableTrimmed(
      120,
      'O nome do responsável deve ter no máximo 120 caracteres.',
    ),
    guardianPhone: optionalNullableTrimmed(30, 'O telefone deve ter no máximo 30 caracteres.'),
    guardianRelationship: GuardianRelationshipSchema.optional(),
    roomId: z.string().uuid('Sala inválida.'),
    checkinNotes: optionalNullableTrimmed(
      240,
      'As observações do check-in devem ter no máximo 240 caracteres.',
    ),
  })
  .refine((data) => !data.guardianFullName || data.guardianFullName.length >= 2, {
    message: 'O nome do responsável deve ter pelo menos 2 caracteres.',
    path: ['guardianFullName'],
  })
  .refine(
    (data) =>
      Boolean(data.childBirthDate) ||
      (data.childApproximateAgeYears !== null && data.childApproximateAgeYears !== undefined),
    {
      message: 'Informe a idade aproximada ou a data de nascimento da criança.',
      path: ['childApproximateAgeYears'],
    },
  );

export type QuickVisitorCheckinInput = z.infer<typeof QuickVisitorCheckinSchema>;

export const UpdateVisitorCheckinSchema = z
  .object({
    childFullName: z
      .string()
      .trim()
      .min(2, 'O nome da criança deve ter pelo menos 2 caracteres.')
      .max(120, 'O nome da criança deve ter no máximo 120 caracteres.')
      .optional(),
    childDisplayName: optionalNullableTrimmed(60, 'O apelido deve ter no máximo 60 caracteres.'),
    childBirthDate: z.preprocess(emptyToNull, BirthDateSchema.nullable().optional()),
    childApproximateAgeYears: z.preprocess(
      (value) => (value === '' ? null : value),
      z.number().int().min(0).max(18).nullable().optional(),
    ),
    childGender: z.preprocess(
      (value) => (value === '' ? null : value),
      PersonGenderSchema.nullable().optional(),
    ),
    allergies: optionalNullableTrimmed(400, 'As alergias devem ter no máximo 400 caracteres.'),
    guardianFullName: z
      .string()
      .trim()
      .min(2, 'O nome do responsável deve ter pelo menos 2 caracteres.')
      .max(120, 'O nome do responsável deve ter no máximo 120 caracteres.')
      .optional(),
    guardianPhone: optionalNullableTrimmed(30, 'O telefone deve ter no máximo 30 caracteres.'),
    guardianRelationship: GuardianRelationshipSchema.optional(),
    roomId: z.string().uuid('Sala inválida.').optional(),
    checkinNotes: optionalNullableTrimmed(
      240,
      'As observações do check-in devem ter no máximo 240 caracteres.',
    ),
  })
  .refine(
    (data) =>
      data.childFullName !== undefined ||
      data.childDisplayName !== undefined ||
      data.childBirthDate !== undefined ||
      data.childApproximateAgeYears !== undefined ||
      data.childGender !== undefined ||
      data.allergies !== undefined ||
      data.guardianFullName !== undefined ||
      data.guardianPhone !== undefined ||
      data.guardianRelationship !== undefined ||
      data.roomId !== undefined ||
      data.checkinNotes !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export type UpdateVisitorCheckinInput = z.infer<typeof UpdateVisitorCheckinSchema>;

export const ChangeCheckinRoomSchema = z.object({
  roomId: z.string().uuid('Sala inválida.'),
});

export type ChangeCheckinRoomInput = z.infer<typeof ChangeCheckinRoomSchema>;

export const CheckoutKidsCheckinSchema = z.object({
  checkedOutByPersonId: optionalNullableUuid('Responsável inválido.'),
  checkedOutByName: optionalNullableTrimmed(120, 'O nome deve ter no máximo 120 caracteres.'),
});

export type CheckoutKidsCheckinInput = z.infer<typeof CheckoutKidsCheckinSchema>;

export const CreateKidsAlertSchema = z.object({
  reason: KidsAlertReasonSchema.optional(),
  internalNote: optionalNullableTrimmed(
    200,
    'A observação interna deve ter no máximo 200 caracteres.',
  ),
});

export type CreateKidsAlertInput = z.infer<typeof CreateKidsAlertSchema>;

function optionalQueryBoolean() {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') {
        return true;
      }
      if (normalized === 'false') {
        return false;
      }
    }
    return value;
  }, z.boolean().optional());
}

export const ListKidsSessionsQuerySchema = z.object({
  includeActiveDetail: optionalQueryBoolean(),
  includeHidden: optionalQueryBoolean(),
});

export type ListKidsSessionsQuery = z.infer<typeof ListKidsSessionsQuerySchema>;

export const ListKidsAlertsQuerySchema = z.object({
  sessionId: z.preprocess(emptyToUndefined, z.string().uuid('Sessão inválida.').optional()),
  status: z.enum(['ACTIVE', 'ALL']).optional(),
});

export type ListKidsAlertsQuery = z.infer<typeof ListKidsAlertsQuerySchema>;

// --- Response DTO Schemas ---

export const KidsActorAccessDtoSchema = z.object({
  canManageKids: z.boolean(),
  canOperateKids: z.boolean(),
  canViewAlerts: z.boolean(),
  canEditAlertSettings: z.boolean(),
  hasKidsDependents: z.boolean().default(false),
  role: KidsTeamRoleSchema.nullable(),
});

export type KidsActorAccessDto = z.infer<typeof KidsActorAccessDtoSchema>;

export const KidsChurchSettingsDtoSchema = z.object({
  churchId: z.string().uuid(),
  alertDisplayMode: KidsAlertDisplayModeSchema,
  alertPrefix: z.string(),
  alertDefaultDurationSeconds: z.number().int(),
  updatedAt: z.string().datetime().nullable(),
});

export type KidsChurchSettingsDto = z.infer<typeof KidsChurchSettingsDtoSchema>;

export const KidsTeamMemberDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  personId: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  phone: z.string().nullable(),
  role: KidsTeamRoleSchema,
  isActive: z.boolean(),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type KidsTeamMemberDto = z.infer<typeof KidsTeamMemberDtoSchema>;

export const KidsEligiblePersonDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  phone: z.string().nullable(),
  affiliation: PersonAffiliationSchema,
});

export type KidsEligiblePersonDto = z.infer<typeof KidsEligiblePersonDtoSchema>;

export const KidsTeamResponseSchema = z.object({
  members: z.array(KidsTeamMemberDtoSchema),
  eligiblePeople: z.array(KidsEligiblePersonDtoSchema),
});

export type KidsTeamResponseDto = z.infer<typeof KidsTeamResponseSchema>;

export const KidsRoomDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  minAgeYears: z.number().int(),
  maxAgeYears: z.number().int(),
  displayOrder: z.number().int(),
  capacity: z.number().int().nullable(),
  notes: z.string().nullable(),
  checkinMode: KidsRoomCheckinModeSchema.default(KidsRoomCheckinMode.PICKUP_CODE),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type KidsRoomDto = z.infer<typeof KidsRoomDtoSchema>;

export const KidsRoomsResponseSchema = z.object({
  data: z.array(KidsRoomDtoSchema),
});

export type KidsRoomsResponseDto = z.infer<typeof KidsRoomsResponseSchema>;

export const SeedKidsRoomsResponseSchema = z.object({
  createdCount: z.number().int(),
  rooms: z.array(KidsRoomDtoSchema),
});

export type SeedKidsRoomsResponseDto = z.infer<typeof SeedKidsRoomsResponseSchema>;

export const KidsChildCareDtoSchema = z.object({
  allergies: z.string().nullable(),
  medicalNotes: z.string().nullable(),
  specialNeeds: z.string().nullable(),
});

export type KidsChildCareDto = z.infer<typeof KidsChildCareDtoSchema>;

export const MyChildCareItemDtoSchema = z.object({
  childPersonId: z.string().uuid(),
  allergies: z.string().nullable(),
  medicalNotes: z.string().nullable(),
  specialNeeds: z.string().nullable(),
  updatedAt: z.string().datetime().nullable(),
});

export type MyChildCareItemDto = z.infer<typeof MyChildCareItemDtoSchema>;

export const MyChildrenCareResponseSchema = z.object({
  data: z.array(MyChildCareItemDtoSchema),
});

export type MyChildrenCareResponseDto = z.infer<typeof MyChildrenCareResponseSchema>;

export const KidsChildProfileDtoSchema = z.object({
  childPersonId: z.string().uuid(),
  allergies: z.string().nullable(),
  medicalNotes: z.string().nullable(),
  specialNeeds: z.string().nullable(),
  defaultRoomId: z.string().uuid().nullable(),
  internalNotes: z.string().nullable(),
  updatedAt: z.string().datetime().nullable(),
});

export type KidsChildProfileDto = z.infer<typeof KidsChildProfileDtoSchema>;

export const KidsChildGuardianRefDtoSchema = z.object({
  linkId: z.string().uuid(),
  guardianPersonId: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  phone: z.string().nullable(),
  relationship: GuardianRelationshipSchema,
  isPrimary: z.boolean(),
  canPickup: z.boolean(),
});

export type KidsChildGuardianRefDto = z.infer<typeof KidsChildGuardianRefDtoSchema>;

export const KidsChildSearchItemDtoSchema = z.object({
  childPersonId: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  birthDate: BirthDateSchema.nullable(),
  ageYears: z.number().int().nullable(),
  gender: PersonGenderSchema.nullable(),
  affiliation: PersonAffiliationSchema,
  care: KidsChildCareDtoSchema,
  defaultRoomId: z.string().uuid().nullable(),
  internalNotes: z.string().nullable(),
  suggestedRoomId: z.string().uuid().nullable(),
  isCheckedInActiveSession: z.boolean(),
  guardians: z.array(KidsChildGuardianRefDtoSchema),
});

export type KidsChildSearchItemDto = z.infer<typeof KidsChildSearchItemDtoSchema>;

export const KidsChildrenSearchResponseSchema = z.object({
  data: z.array(KidsChildSearchItemDtoSchema),
});

export type KidsChildrenSearchResponseDto = z.infer<typeof KidsChildrenSearchResponseSchema>;

export const KidsSessionRoomBreakdownDtoSchema = z.object({
  roomId: z.string().uuid(),
  roomName: z.string(),
  activeCount: z.number().int(),
  checkedOutCount: z.number().int(),
  totalCount: z.number().int(),
});

export type KidsSessionRoomBreakdownDto = z.infer<typeof KidsSessionRoomBreakdownDtoSchema>;

export const KidsServiceScheduleDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  title: z.string(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string(),
  openMinutesBefore: z.number().int(),
  openTime: z.string(),
  autoCloseTime: z.string(),
  isActive: z.boolean(),
  displayOrder: z.number().int(),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type KidsServiceScheduleDto = z.infer<typeof KidsServiceScheduleDtoSchema>;

export const NextScheduledKidsSessionDtoSchema = z.object({
  scheduleId: z.string().uuid(),
  title: z.string(),
  dayOfWeek: z.number().int().min(0).max(6),
  sessionDate: z.string(),
  startTime: z.string(),
  openTime: z.string(),
  autoCloseTime: z.string(),
  opensAt: z.string().datetime(),
  scheduledCloseAt: z.string().datetime(),
  isToday: z.boolean(),
  isOpenWindowNow: z.boolean(),
});

export type NextScheduledKidsSessionDto = z.infer<typeof NextScheduledKidsSessionDtoSchema>;

export const KidsServiceSchedulesResponseSchema = z.object({
  data: z.array(KidsServiceScheduleDtoSchema),
  nextScheduledSession: NextScheduledKidsSessionDtoSchema.nullable(),
  churchTimezone: z.string(),
});

export type KidsServiceSchedulesResponseDto = z.infer<typeof KidsServiceSchedulesResponseSchema>;

export const KidsSessionSummaryDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  title: z.string(),
  sessionDate: z.string(),
  startTime: z.string().nullable(),
  status: KidsSessionStatusSchema,
  notes: z.string().nullable(),
  scheduleId: z.string().uuid().nullable().default(null),
  autoCloseTime: z.string().nullable().default(null),
  scheduledCloseAt: z.string().datetime().nullable().default(null),
  safetyCloseAt: z.string().datetime().nullable().default(null),
  openedAutomatically: z.boolean().default(false),
  closeReason: KidsSessionCloseReasonSchema.nullable().default(null),
  isAwaitingCheckoutClose: z.boolean().default(false),
  isHiddenFromHistory: z.boolean().default(false),
  extendedMinutesTotal: z.number().int().default(0),
  canCancelOpening: z.boolean().default(false),
  scheduledOpenTime: z.string().nullable().default(null),
  activeCheckinsCount: z.number().int(),
  pendingPickupCheckinsCount: z.number().int().default(0),
  checkedOutCount: z.number().int(),
  totalCheckinsCount: z.number().int(),
  visitorsCount: z.number().int(),
  pendingAlertsCount: z.number().int(),
  roomBreakdown: z.array(KidsSessionRoomBreakdownDtoSchema),
  closedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type KidsSessionSummaryDto = z.infer<typeof KidsSessionSummaryDtoSchema>;

export const KidsAlertDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  sessionId: z.string().uuid(),
  checkinId: z.string().uuid(),
  roomId: z.string().uuid(),
  roomName: z.string(),
  pickupCode: z.string().nullable(),
  reason: KidsAlertReasonSchema.nullable(),
  internalNote: z.string().nullable(),
  displayMessage: z.string(),
  displayModeSnapshot: KidsAlertDisplayModeSchema,
  durationSeconds: z.number().int(),
  status: KidsAlertStatusSchema,
  triggeredAt: z.string().datetime(),
  displayedAt: z.string().datetime().nullable(),
  displayedBySource: z.string().nullable(),
  resolvedAt: z.string().datetime().nullable(),
});

export type KidsAlertDto = z.infer<typeof KidsAlertDtoSchema>;

export const KidsAlertsResponseSchema = z.object({
  data: z.array(KidsAlertDtoSchema),
});

export type KidsAlertsResponseDto = z.infer<typeof KidsAlertsResponseSchema>;

export const KidsCheckinDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  sessionId: z.string().uuid(),
  childPersonId: z.string().uuid(),
  childFullName: z.string(),
  childDisplayName: z.string().nullable(),
  childBirthDate: BirthDateSchema.nullable(),
  childAgeYears: z.number().int().nullable(),
  childAffiliation: PersonAffiliationSchema,
  roomId: z.string().uuid(),
  roomName: z.string(),
  checkinMode: KidsRoomCheckinModeSchema.default(KidsRoomCheckinMode.PICKUP_CODE),
  pickupNumber: z.number().int().nullable(),
  pickupCode: z.string().nullable(),
  status: KidsCheckinStatusSchema,
  care: KidsChildCareDtoSchema,
  defaultRoomId: z.string().uuid().nullable().default(null),
  internalNotes: z.string().nullable(),
  guardians: z.array(KidsChildGuardianRefDtoSchema),
  droppedOffByPersonId: z.string().uuid().nullable(),
  droppedOffByName: z.string().nullable(),
  checkedInAt: z.string().datetime(),
  checkedOutByPersonId: z.string().uuid().nullable(),
  checkedOutByName: z.string().nullable(),
  checkedOutAt: z.string().datetime().nullable(),
  checkinNotes: z.string().nullable(),
  activeAlert: KidsAlertDtoSchema.nullable(),
});

export type KidsCheckinDto = z.infer<typeof KidsCheckinDtoSchema>;

export const BatchCreateKidsCheckinResponseSchema = z.object({
  created: z.array(KidsCheckinDtoSchema),
  skippedAlreadyCheckedInIds: z.array(z.string().uuid()),
});

export type BatchCreateKidsCheckinResponseDto = z.infer<
  typeof BatchCreateKidsCheckinResponseSchema
>;

export const KidsSessionDetailDtoSchema = z.object({
  session: KidsSessionSummaryDtoSchema,
  rooms: z.array(KidsRoomDtoSchema),
  checkins: z.array(KidsCheckinDtoSchema),
  activeAlerts: z.array(KidsAlertDtoSchema),
});

export type KidsSessionDetailDto = z.infer<typeof KidsSessionDetailDtoSchema>;

export const KidsSessionsListResponseSchema = z.object({
  data: z.array(KidsSessionSummaryDtoSchema),
  initialDetail: KidsSessionDetailDtoSchema.nullable().optional(),
  nextScheduledSession: NextScheduledKidsSessionDtoSchema.nullable().optional(),
  churchTimezone: z.string().optional(),
});

export type KidsSessionsListResponseDto = z.infer<typeof KidsSessionsListResponseSchema>;

export const BridgePendingAlertDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  sessionId: z.string().uuid(),
  roomName: z.string(),
  pickupCode: z.string().nullable(),
  displayMessage: z.string(),
  durationSeconds: z.number().int(),
  triggeredAt: z.string().datetime(),
});

export type BridgePendingAlertDto = z.infer<typeof BridgePendingAlertDtoSchema>;

export const MyChildActiveAlertDtoSchema = z.object({
  id: z.string().uuid(),
  status: KidsAlertStatusSchema,
  displayMessage: z.string(),
  triggeredAt: z.string().datetime(),
  displayedAt: z.string().datetime().nullable(),
});

export type MyChildActiveAlertDto = z.infer<typeof MyChildActiveAlertDtoSchema>;

export const MyChildCheckinDtoSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  sessionTitle: z.string(),
  sessionDate: z.string(),
  sessionStartTime: z.string().nullable(),
  sessionStatus: KidsSessionStatusSchema,
  childPersonId: z.string().uuid(),
  childFullName: z.string(),
  childDisplayName: z.string().nullable(),
  roomId: z.string().uuid(),
  roomName: z.string(),
  checkinMode: KidsRoomCheckinModeSchema.default(KidsRoomCheckinMode.PICKUP_CODE),
  pickupNumber: z.number().int().nullable(),
  pickupCode: z.string().nullable(),
  status: KidsCheckinStatusSchema,
  droppedOffByName: z.string().nullable(),
  checkedInAt: z.string().datetime(),
  checkedOutByName: z.string().nullable(),
  checkedOutAt: z.string().datetime().nullable(),
  checkinNotes: z.string().nullable(),
  care: KidsChildCareDtoSchema,
  activeAlert: MyChildActiveAlertDtoSchema.nullable(),
});

export type MyChildCheckinDto = z.infer<typeof MyChildCheckinDtoSchema>;

export const MyKidsChildSummaryDtoSchema = z.object({
  childPersonId: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  care: KidsChildCareDtoSchema,
});

export type MyKidsChildSummaryDto = z.infer<typeof MyKidsChildSummaryDtoSchema>;

export const MyKidsCheckinsResponseSchema = z.object({
  activeCheckins: z.array(MyChildCheckinDtoSchema),
  recentCheckouts: z.array(MyChildCheckinDtoSchema),
  children: z.array(MyKidsChildSummaryDtoSchema),
});

export type MyKidsCheckinsResponseDto = z.infer<typeof MyKidsCheckinsResponseSchema>;

export const KidsGuardianCandidateDtoSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  displayName: z.string().nullable(),
  phone: z.string().nullable(),
  affiliation: PersonAffiliationSchema,
});

export type KidsGuardianCandidateDto = z.infer<typeof KidsGuardianCandidateDtoSchema>;

export const KidsGuardianCandidatesResponseDtoSchema = z.object({
  data: z.array(KidsGuardianCandidateDtoSchema),
});

export type KidsGuardianCandidatesResponseDto = z.infer<
  typeof KidsGuardianCandidatesResponseDtoSchema
>;

export const KidsGuardianCandidatesQuerySchema = z.object({
  search: z.preprocess(
    emptyToUndefined,
    z.string().max(120, 'O termo de busca deve ter no máximo 120 caracteres.').optional(),
  ),
});

export type KidsGuardianCandidatesQuery = z.infer<typeof KidsGuardianCandidatesQuerySchema>;
