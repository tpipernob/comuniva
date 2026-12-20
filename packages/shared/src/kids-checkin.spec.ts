import { describe, expect, it } from 'vitest';
import {
  CreateKidsRoomSchema,
  CreateKidsSessionSchema,
  KidsAlertDisplayMode,
  MyChildCareItemDtoSchema,
  QuickVisitorCheckinSchema,
  UpdateKidsChurchSettingsSchema,
  UpdateKidsRoomSchema,
  UpsertMyChildCareSchema,
  buildWhatsAppShareUrl,
  extractChildFirstName,
  formatCheckinReceiptForWhatsApp,
  formatKidsAlertDisplayMessage,
  formatPickupCode,
  slugifyKidsRoomName,
  suggestKidsRoomForAge,
} from './index';

describe('kids-checkin pure helpers', () => {
  it('formats pickup codes with zero-padding under 100', () => {
    expect(formatPickupCode(1)).toBe('01');
    expect(formatPickupCode(9)).toBe('09');
    expect(formatPickupCode(12)).toBe('12');
    expect(formatPickupCode(105)).toBe('105');
  });

  it('slugifies room names without accents', () => {
    expect(slugifyKidsRoomName('  Berçário (0–2 anos)  ')).toBe('bercario-0-2-anos');
    expect(slugifyKidsRoomName('Primários')).toBe('primarios');
  });

  it('suggests rooms respecting defaultRoomId, inclusive bounds, active flag, and null age', () => {
    const rooms = [
      { id: 'r1', minAgeYears: 0, maxAgeYears: 2, displayOrder: 10, isActive: true },
      { id: 'r2', minAgeYears: 3, maxAgeYears: 5, displayOrder: 20, isActive: true },
      { id: 'r3', minAgeYears: 3, maxAgeYears: 5, displayOrder: 5, isActive: false },
    ];

    expect(suggestKidsRoomForAge(rooms, 4, 'r1')).toBe('r1');
    expect(suggestKidsRoomForAge(rooms, 4, 'r3')).toBe('r2');
    expect(suggestKidsRoomForAge(rooms, 0)).toBe('r1');
    expect(suggestKidsRoomForAge(rooms, 2)).toBe('r1');
    expect(suggestKidsRoomForAge(rooms, 3)).toBe('r2');
    expect(suggestKidsRoomForAge(rooms, 5)).toBe('r2');
    expect(suggestKidsRoomForAge(rooms, 8)).toBeNull();
    expect(suggestKidsRoomForAge(rooms, null)).toBeNull();
    expect(suggestKidsRoomForAge(rooms, null, 'r2')).toBe('r2');
  });

  it('extracts only first name and formats alert message without surname or internal reason', () => {
    expect(extractChildFirstName('Pedro Henrique Silva')).toBe('Pedro');
    expect(extractChildFirstName('Pedro Henrique Silva', 'Pedrinho Silva')).toBe('Pedrinho');

    const codeOnly = formatKidsAlertDisplayMessage({
      mode: KidsAlertDisplayMode.CODE_ONLY,
      prefix: 'Ministério Infantil',
      roomName: 'Jardim',
      pickupCode: '04',
      childFirstName: 'Pedro Henrique Silva',
    });
    expect(codeOnly).toBe('Ministério Infantil (Jardim) — Código #04, favor comparecer');
    expect(codeOnly).not.toContain('Pedro');

    const withFirst = formatKidsAlertDisplayMessage({
      mode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
      prefix: 'Ministério Infantil',
      roomName: 'Jardim',
      pickupCode: '04',
      childFirstName: 'Pedro Henrique Silva',
    });
    expect(withFirst).toBe(
      'Ministério Infantil (Jardim) — Responsável por Pedro (#04), favor comparecer',
    );
    expect(withFirst).not.toContain('Silva');
    expect(withFirst).not.toContain('Henrique');
  });

  it('formats WhatsApp check-in receipt and builds wa.me URL safely', () => {
    const message = formatCheckinReceiptForWhatsApp({
      churchName: 'Igreja Local',
      sessionTitle: 'Culto Domingo Manhã',
      childName: 'Pedro',
      roomName: 'Jardim',
      pickupCode: '04',
    });
    expect(message).toContain('*#04*');
    expect(message).toContain('Jardim');

    const url = buildWhatsAppShareUrl('(11) 99999-8888', message);
    expect(url).toMatch(/^https:\/\/wa\.me\/5511999998888\?text=/);
    expect(buildWhatsAppShareUrl('5511999998888', 'oi')).toBe(
      'https://wa.me/5511999998888?text=oi',
    );
    expect(buildWhatsAppShareUrl('12345', 'oi')).toBeNull();
    expect(buildWhatsAppShareUrl(null, 'oi')).toBeNull();
  });
});

describe('kids-checkin Zod schemas', () => {
  it('validates settings, rooms, sessions, care privacy, and quick visitor input', () => {
    expect(UpdateKidsChurchSettingsSchema.safeParse({}).success).toBe(false);
    expect(
      UpdateKidsChurchSettingsSchema.safeParse({ alertDefaultDurationSeconds: 3 }).success,
    ).toBe(false);
    expect(
      UpdateKidsChurchSettingsSchema.parse({
        alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
        alertDefaultDurationSeconds: 25,
      }).alertDefaultDurationSeconds,
    ).toBe(25);

    expect(
      CreateKidsRoomSchema.safeParse({ name: 'Sala', minAgeYears: 5, maxAgeYears: 3 }).success,
    ).toBe(false);
    expect(UpdateKidsRoomSchema.safeParse({ minAgeYears: 6, maxAgeYears: 4 }).success).toBe(false);

    expect(
      CreateKidsSessionSchema.safeParse({
        title: 'Domingo',
        sessionDate: '2026-02-29',
      }).success,
    ).toBe(false);
    expect(
      CreateKidsSessionSchema.parse({
        title: 'Domingo Manhã',
        sessionDate: '2026-12-20',
        startTime: '09:30',
      }).startTime,
    ).toBe('09:30');

    const care = UpsertMyChildCareSchema.parse({
      allergies: '  Amendoim ',
      medicalNotes: '',
      internalNotes: 'deve ser ignorado',
    });
    expect(care).toEqual({ allergies: 'Amendoim', medicalNotes: null });
    expect('internalNotes' in care).toBe(false);

    const myCareDto = MyChildCareItemDtoSchema.parse({
      childPersonId: '550e8400-e29b-41d4-a716-446655440010',
      allergies: null,
      medicalNotes: null,
      specialNeeds: null,
      updatedAt: null,
      internalNotes: 'segredo',
    });
    expect('internalNotes' in myCareDto).toBe(false);

    const visitor = QuickVisitorCheckinSchema.parse({
      childFullName: 'Sofia Costa',
      childApproximateAgeYears: 4,
      guardianFullName: 'Fernanda Costa',
      guardianPhone: '(11) 98888-7777',
      roomId: '550e8400-e29b-41d4-a716-446655440099',
    });
    expect(visitor.childApproximateAgeYears).toBe(4);
  });
});
