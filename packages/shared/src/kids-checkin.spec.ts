import { describe, expect, it } from 'vitest';
import {
  CreateKidsRoomSchema,
  CreateKidsSessionSchema,
  KidsActorAccessDtoSchema,
  KidsAlertDisplayMode,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsSessionStatus,
  MyChildCareItemDtoSchema,
  MyKidsCheckinsResponseSchema,
  QuickVisitorCheckinSchema,
  UpdateKidsChurchSettingsSchema,
  UpdateKidsRoomSchema,
  UpdateVisitorCheckinSchema,
  UpsertMyChildCareSchema,
  buildWhatsAppShareUrl,
  extractChildFirstName,
  formatCheckinReceiptForWhatsApp,
  formatKidsAlertDisplayMessage,
  formatPickupCode,
  getKidsMaxEligibleAgeYears,
  isEligibleKidsCheckinChild,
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

  it('computes max eligible child age from active rooms capped below adult age', () => {
    expect(getKidsMaxEligibleAgeYears([])).toBe(12);
    expect(
      getKidsMaxEligibleAgeYears([
        { maxAgeYears: 2, isActive: true },
        { maxAgeYears: 5, isActive: true },
        { maxAgeYears: 8, isActive: true },
        { maxAgeYears: 11, isActive: true },
      ]),
    ).toBe(12);
    expect(getKidsMaxEligibleAgeYears([{ maxAgeYears: 14, isActive: true }])).toBe(14);
    expect(getKidsMaxEligibleAgeYears([{ maxAgeYears: 16, isActive: false }])).toBe(12);
    expect(getKidsMaxEligibleAgeYears([{ maxAgeYears: 18, isActive: true }])).toBe(17);
  });

  it('filters out adults and keeps eligible children for kids check-in search', () => {
    const presetRooms = [
      { maxAgeYears: 2, isActive: true },
      { maxAgeYears: 5, isActive: true },
      { maxAgeYears: 8, isActive: true },
      { maxAgeYears: 11, isActive: true },
    ];

    // Adult 18+ excluded even with guardians or kids profile, unless already checked in
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 18,
        hasGuardians: true,
        hasKidsProfile: true,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(false);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 35,
        hasGuardians: true,
        hasKidsProfile: true,
        hasUserAccount: true,
        isCheckedInActiveSession: true,
        rooms: presetRooms,
      }),
    ).toBe(true);

    // Child 0–12 included even without guardians or profile
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 0,
        hasGuardians: false,
        hasKidsProfile: false,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(true);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 12,
        hasGuardians: false,
        hasKidsProfile: false,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(true);

    // Teen 15 excluded without matching room/profile, included with active room or profile
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 15,
        hasGuardians: true,
        hasKidsProfile: false,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(false);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 15,
        hasGuardians: false,
        hasKidsProfile: false,
        hasUserAccount: false,
        rooms: [...presetRooms, { maxAgeYears: 15, isActive: true }],
      }),
    ).toBe(true);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: 15,
        hasGuardians: false,
        hasKidsProfile: true,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(true);

    // Unknown birthDate (null age)
    expect(
      isEligibleKidsCheckinChild({
        ageYears: null,
        hasGuardians: false,
        hasKidsProfile: false,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(false);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: null,
        hasGuardians: true,
        hasKidsProfile: false,
        hasUserAccount: true,
        rooms: presetRooms,
      }),
    ).toBe(false);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: null,
        hasGuardians: true,
        hasKidsProfile: false,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(true);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: null,
        hasGuardians: false,
        hasKidsProfile: true,
        hasUserAccount: false,
        rooms: presetRooms,
      }),
    ).toBe(true);
    expect(
      isEligibleKidsCheckinChild({
        ageYears: null,
        hasGuardians: false,
        hasKidsProfile: false,
        hasUserAccount: true,
        isCheckedInActiveSession: true,
        rooms: presetRooms,
      }),
    ).toBe(true);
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

    expect(UpdateVisitorCheckinSchema.safeParse({}).success).toBe(false);
    expect(UpdateVisitorCheckinSchema.safeParse({ childFullName: 'A' }).success).toBe(false);
    expect(UpdateVisitorCheckinSchema.safeParse({ childApproximateAgeYears: 19 }).success).toBe(
      false,
    );
    expect(
      UpdateVisitorCheckinSchema.parse({
        childFullName: '  Sofia Editada ',
        guardianPhone: '  ',
        checkinNotes: '',
        childApproximateAgeYears: 5,
      }),
    ).toEqual({
      childFullName: 'Sofia Editada',
      guardianPhone: null,
      checkinNotes: null,
      childApproximateAgeYears: 5,
    });
  });

  it('defaults hasKidsDependents to false and strips sensitive fields from parent check-in DTOs', () => {
    const access = KidsActorAccessDtoSchema.parse({
      canManageKids: false,
      canOperateKids: false,
      canViewAlerts: false,
      canEditAlertSettings: false,
      role: null,
    });
    expect(access.hasKidsDependents).toBe(false);

    const parsed = MyKidsCheckinsResponseSchema.parse({
      activeCheckins: [
        {
          id: '550e8400-e29b-41d4-a716-446655440050',
          sessionId: '550e8400-e29b-41d4-a716-446655440040',
          sessionTitle: 'Culto Domingo Manhã',
          sessionDate: '2026-12-20',
          sessionStartTime: '09:30',
          sessionStatus: KidsSessionStatus.OPEN,
          childPersonId: '550e8400-e29b-41d4-a716-446655440021',
          childFullName: 'Pedro Henrique Silva',
          childDisplayName: 'Pedrinho',
          roomId: '550e8400-e29b-41d4-a716-446655440030',
          roomName: 'Jardim',
          pickupNumber: 4,
          pickupCode: '04',
          status: KidsCheckinStatus.CHECKED_IN,
          droppedOffByName: 'Carlos Silva',
          checkedInAt: '2026-12-20T12:30:00.000Z',
          checkedOutByName: null,
          checkedOutAt: null,
          checkinNotes: null,
          care: {
            allergies: 'Amendoim',
            medicalNotes: null,
            specialNeeds: null,
          },
          internalNotes: 'segredo interno',
          activeAlert: {
            id: '550e8400-e29b-41d4-a716-446655440060',
            status: KidsAlertStatus.PENDING,
            displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
            triggeredAt: '2026-12-20T12:40:00.000Z',
            displayedAt: null,
            internalNote: 'nota secreta',
            reason: 'CRYING',
          },
        },
      ],
      recentCheckouts: [],
      children: [
        {
          childPersonId: '550e8400-e29b-41d4-a716-446655440021',
          fullName: 'Pedro Henrique Silva',
          displayName: 'Pedrinho',
          care: {
            allergies: 'Amendoim',
            medicalNotes: null,
            specialNeeds: null,
          },
        },
      ],
    });

    expect(parsed.activeCheckins).toHaveLength(1);
    expect('internalNotes' in parsed.activeCheckins[0]!).toBe(false);
    expect('internalNote' in parsed.activeCheckins[0]!.activeAlert!).toBe(false);
    expect('reason' in parsed.activeCheckins[0]!.activeAlert!).toBe(false);
  });
});
