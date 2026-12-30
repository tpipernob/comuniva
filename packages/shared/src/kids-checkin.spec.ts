import { describe, expect, it } from 'vitest';
import {
  BatchCreateKidsCheckinSchema,
  CreateKidsRoomSchema,
  CreateKidsServiceScheduleSchema,
  CreateKidsSessionSchema,
  ExtendKidsSessionSchema,
  KidsActorAccessDtoSchema,
  KidsAlertDisplayMode,
  KidsAlertStatus,
  KidsCheckinDtoSchema,
  KidsCheckinStatus,
  KidsRoomCheckinMode,
  KidsRoomDtoSchema,
  KidsSessionCloseReason,
  KidsSessionStatus,
  KidsSessionSummaryDtoSchema,
  KidsSessionsListResponseSchema,
  ListKidsSessionsQuerySchema,
  MyChildCareItemDtoSchema,
  MyKidsCheckinsResponseSchema,
  PersonAffiliation,
  QuickVisitorCheckinSchema,
  UpdateKidsChurchSettingsSchema,
  UpdateKidsRoomSchema,
  UpdateKidsServiceScheduleSchema,
  UpdateVisitorCheckinSchema,
  UpsertMyChildCareSchema,
  buildKidsCheckinShortcutPath,
  buildWhatsAppShareUrl,
  buildWhatsAppTextShareUrl,
  computeNextScheduledKidsSession,
  evaluateKidsRoomAgeMatch,
  extractChildFirstName,
  formatAllKidsCheckinShortcutsWhatsAppMessage,
  formatCheckinReceiptForWhatsApp,
  formatKidsAlertDisplayMessage,
  formatKidsCheckinShortcutWhatsAppMessage,
  formatPickupCode,
  getKidsMaxEligibleAgeYears,
  getZonedDateParts,
  isAgeWithinKidsRoom,
  isEligibleKidsCheckinChild,
  parseTimeToMinutes,
  resolveKidsCheckinShortcutRoom,
  slugifyKidsRoomName,
  subtractMinutesFromTime,
  suggestKidsRoomForAge,
  zonedLocalToUtc,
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

  it('evaluates room age match respecting inclusive bounds, zero age, overlaps, defaultRoomId, and inactive rooms', () => {
    const rooms = [
      {
        id: 'r1',
        name: 'Berçário',
        minAgeYears: 0,
        maxAgeYears: 1,
        displayOrder: 10,
        isActive: true,
      },
      {
        id: 'r2',
        name: 'Maternal',
        minAgeYears: 1,
        maxAgeYears: 2,
        displayOrder: 20,
        isActive: true,
      },
      {
        id: 'r3',
        name: 'Jardim',
        minAgeYears: 3,
        maxAgeYears: 5,
        displayOrder: 30,
        isActive: true,
      },
      {
        id: 'r4',
        name: 'Jardim Extra',
        minAgeYears: 3,
        maxAgeYears: 5,
        displayOrder: 5,
        isActive: false,
      },
    ];

    // Inclusive bounds & zero age
    expect(isAgeWithinKidsRoom(rooms[0]!, 0)).toBe(true);
    expect(isAgeWithinKidsRoom(rooms[0]!, 1)).toBe(true);
    expect(isAgeWithinKidsRoom(rooms[0]!, 2)).toBe(false);

    // Overlapping age 1 is valid in both Berçário and Maternal
    expect(evaluateKidsRoomAgeMatch({ rooms, selectedRoomId: 'r1', ageYears: 1 })).toMatchObject({
      isOutsideRoomRange: false,
      requiresConfirmation: false,
      ageSuggestedRoom: rooms[0],
      selectedRoom: rooms[0],
    });
    expect(evaluateKidsRoomAgeMatch({ rooms, selectedRoomId: 'r2', ageYears: 1 })).toMatchObject({
      isOutsideRoomRange: false,
      requiresConfirmation: false,
      ageSuggestedRoom: rooms[0],
      selectedRoom: rooms[1],
    });

    // Age 0 in Jardim requires confirmation and suggests Berçário
    expect(evaluateKidsRoomAgeMatch({ rooms, selectedRoomId: 'r3', ageYears: 0 })).toMatchObject({
      isOutsideRoomRange: true,
      requiresConfirmation: true,
      ageSuggestedRoom: rooms[0],
      selectedRoom: rooms[2],
    });

    // Inactive room is ignored in age suggestion
    expect(evaluateKidsRoomAgeMatch({ rooms, selectedRoomId: 'r1', ageYears: 4 })).toMatchObject({
      isOutsideRoomRange: true,
      requiresConfirmation: true,
      ageSuggestedRoom: rooms[2],
      selectedRoom: rooms[0],
    });

    // Configured defaultRoomId marks outside range without requiring confirmation
    expect(
      evaluateKidsRoomAgeMatch({
        rooms,
        selectedRoomId: 'r1',
        ageYears: 4,
        defaultRoomId: 'r1',
      }),
    ).toMatchObject({
      isOutsideRoomRange: true,
      requiresConfirmation: false,
      ageSuggestedRoom: rooms[2],
      selectedRoom: rooms[0],
    });

    // Age outside all active rooms -> ageSuggestedRoom null, requires confirmation
    expect(evaluateKidsRoomAgeMatch({ rooms, selectedRoomId: 'r3', ageYears: 13 })).toMatchObject({
      isOutsideRoomRange: true,
      requiresConfirmation: true,
      ageSuggestedRoom: null,
      selectedRoom: rooms[2],
    });

    // Null age -> no warning, no suggestion
    expect(evaluateKidsRoomAgeMatch({ rooms, selectedRoomId: 'r1', ageYears: null })).toMatchObject(
      {
        isOutsideRoomRange: false,
        requiresConfirmation: false,
        ageSuggestedRoom: null,
        selectedRoom: rooms[0],
      },
    );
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

    // Requires either childApproximateAgeYears or childBirthDate
    expect(
      QuickVisitorCheckinSchema.safeParse({
        childFullName: 'Sofia Costa',
        guardianFullName: 'Fernanda Costa',
        roomId: '550e8400-e29b-41d4-a716-446655440099',
      }).success,
    ).toBe(false);

    // Accepts age 0 (falsy check safety)
    expect(
      QuickVisitorCheckinSchema.parse({
        childFullName: 'Bebê Lucas',
        childApproximateAgeYears: 0,
        guardianFullName: 'Ana Lucas',
        roomId: '550e8400-e29b-41d4-a716-446655440099',
      }).childApproximateAgeYears,
    ).toBe(0);

    // Accepts birthDate without approximate age
    expect(
      QuickVisitorCheckinSchema.parse({
        childFullName: 'Sofia Costa',
        childBirthDate: '2022-05-10',
        guardianFullName: 'Fernanda Costa',
        roomId: '550e8400-e29b-41d4-a716-446655440099',
      }).childBirthDate,
    ).toBe('2022-05-10');

    // KidsCheckinDtoSchema defaults defaultRoomId to null and preserves UUID
    const baseCheckin = {
      id: '550e8400-e29b-41d4-a716-446655440050',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      sessionId: '550e8400-e29b-41d4-a716-446655440040',
      childPersonId: '550e8400-e29b-41d4-a716-446655440021',
      childFullName: 'Sofia Costa',
      childDisplayName: null,
      childBirthDate: '2022-05-10',
      childAgeYears: 4,
      childAffiliation: PersonAffiliation.VISITOR,
      roomId: '550e8400-e29b-41d4-a716-446655440030',
      roomName: 'Jardim',
      pickupNumber: 1,
      pickupCode: '01',
      status: KidsCheckinStatus.CHECKED_IN,
      care: { allergies: null, medicalNotes: null, specialNeeds: null },
      internalNotes: null,
      guardians: [],
      droppedOffByPersonId: null,
      droppedOffByName: null,
      checkedInAt: '2026-12-20T12:30:00.000Z',
      checkedOutByPersonId: null,
      checkedOutByName: null,
      checkedOutAt: null,
      checkinNotes: null,
      activeAlert: null,
    };
    expect(KidsCheckinDtoSchema.parse(baseCheckin).defaultRoomId).toBeNull();
    expect(
      KidsCheckinDtoSchema.parse({
        ...baseCheckin,
        defaultRoomId: '550e8400-e29b-41d4-a716-446655440031',
      }).defaultRoomId,
    ).toBe('550e8400-e29b-41d4-a716-446655440031');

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

describe('kids-auto-sessions schemas and timezone helpers', () => {
  it('parses and subtracts HH:MM time values safely', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0);
    expect(parseTimeToMinutes('09:30')).toBe(570);
    expect(parseTimeToMinutes('23:59')).toBe(1439);

    expect(subtractMinutesFromTime('09:30', 30)).toBe('09:00');
    expect(subtractMinutesFromTime('09:05', 45)).toBe('08:20');
    expect(subtractMinutesFromTime('00:15', 30)).toBe('00:00');
  });

  it('converts between UTC and America/Sao_Paulo reliably', () => {
    const utc = zonedLocalToUtc('2026-12-27', '09:30', 'America/Sao_Paulo');
    expect(utc.toISOString()).toBe('2026-12-27T12:30:00.000Z');

    const parts = getZonedDateParts(utc, 'America/Sao_Paulo');
    expect(parts).toEqual({
      dateIso: '2026-12-27',
      dayOfWeek: 0,
      minutesOfDay: 570,
    });

    // Late evening local time is next day in UTC
    const nightUtc = zonedLocalToUtc('2026-12-27', '22:00', 'America/Sao_Paulo');
    expect(nightUtc.toISOString()).toBe('2026-12-28T01:00:00.000Z');
    expect(getZonedDateParts(nightUtc, 'America/Sao_Paulo')).toEqual({
      dateIso: '2026-12-27',
      dayOfWeek: 0,
      minutesOfDay: 22 * 60,
    });
  });

  it('computes next scheduled session skipping inactive rules, past windows, and existing occurrences', () => {
    const schedules = [
      {
        id: 'sch-sun-am',
        title: 'Culto Domingo Manhã',
        dayOfWeek: 0,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '12:00',
        isActive: true,
      },
      {
        id: 'sch-sun-pm',
        title: 'Culto Domingo Noite',
        dayOfWeek: 0,
        startTime: '19:00',
        openMinutesBefore: 30,
        autoCloseTime: '21:30',
        isActive: true,
      },
      {
        id: 'sch-wed-inactive',
        title: 'Quarta Pausado',
        dayOfWeek: 3,
        startTime: '20:00',
        openMinutesBefore: 30,
        autoCloseTime: '22:00',
        isActive: false,
      },
    ];

    // Sunday 08:00 BRT -> morning service is next
    const sundayMorningBefore = new Date('2026-12-27T11:00:00.000Z');
    expect(
      computeNextScheduledKidsSession(
        schedules,
        sundayMorningBefore,
        'America/Sao_Paulo',
        new Set(),
      ),
    ).toMatchObject({
      scheduleId: 'sch-sun-am',
      sessionDate: '2026-12-27',
      openTime: '09:00',
      isToday: true,
      isOpenWindowNow: false,
    });

    // Sunday 09:15 BRT -> inside morning open window
    const sundayInsideWindow = new Date('2026-12-27T12:15:00.000Z');
    expect(
      computeNextScheduledKidsSession(
        schedules,
        sundayInsideWindow,
        'America/Sao_Paulo',
        new Set(),
      ),
    ).toMatchObject({
      scheduleId: 'sch-sun-am',
      isOpenWindowNow: true,
    });

    // Morning occurrence already exists -> jumps to evening service
    expect(
      computeNextScheduledKidsSession(
        schedules,
        sundayInsideWindow,
        'America/Sao_Paulo',
        new Set(['sch-sun-am:2026-12-27']),
      ),
    ).toMatchObject({
      scheduleId: 'sch-sun-pm',
      sessionDate: '2026-12-27',
      openTime: '18:30',
      isToday: true,
      isOpenWindowNow: false,
    });

    // All inactive -> null
    expect(
      computeNextScheduledKidsSession(
        schedules.map((s) => ({ ...s, isActive: false })),
        sundayInsideWindow,
        'America/Sao_Paulo',
        new Set(),
      ),
    ).toBeNull();
  });

  it('validates schedule, extend, and session schemas', () => {
    expect(
      CreateKidsServiceScheduleSchema.safeParse({
        title: 'Culto Domingo Manhã',
        dayOfWeek: 0,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '12:00',
      }).success,
    ).toBe(true);

    expect(
      CreateKidsServiceScheduleSchema.safeParse({
        title: 'Inválido fim <= início',
        dayOfWeek: 0,
        startTime: '09:30',
        openMinutesBefore: 30,
        autoCloseTime: '09:30',
      }).success,
    ).toBe(false);

    expect(
      CreateKidsServiceScheduleSchema.safeParse({
        title: 'Inválido cruza meia-noite antes',
        dayOfWeek: 0,
        startTime: '00:15',
        openMinutesBefore: 30,
        autoCloseTime: '02:00',
      }).success,
    ).toBe(false);

    expect(UpdateKidsServiceScheduleSchema.safeParse({}).success).toBe(false);
    expect(UpdateKidsServiceScheduleSchema.safeParse({ isActive: false }).success).toBe(true);

    expect(ExtendKidsSessionSchema.parse({})).toEqual({ minutes: 30 });
    expect(ExtendKidsSessionSchema.safeParse({ minutes: 10 }).success).toBe(false);
    expect(ExtendKidsSessionSchema.safeParse({ minutes: 121 }).success).toBe(false);

    expect(
      CreateKidsSessionSchema.safeParse({
        title: 'Culto Extra',
        sessionDate: '2026-12-27',
        startTime: '19:00',
        autoCloseTime: '18:00',
      }).success,
    ).toBe(false);

    expect(ListKidsSessionsQuerySchema.parse({ includeHidden: 'true' })).toEqual({
      includeHidden: true,
    });
  });

  it('keeps KidsSessionSummaryDtoSchema backward-compatible with safe defaults', () => {
    const parsed = KidsSessionSummaryDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440040',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Culto Domingo Manhã',
      sessionDate: '2026-12-20',
      startTime: '09:30',
      status: KidsSessionStatus.CLOSED,
      notes: null,
      activeCheckinsCount: 0,
      checkedOutCount: 0,
      totalCheckinsCount: 0,
      visitorsCount: 0,
      pendingAlertsCount: 0,
      roomBreakdown: [],
      closedAt: '2026-12-20T15:00:00.000Z',
      createdAt: '2026-12-20T12:00:00.000Z',
      updatedAt: '2026-12-20T15:00:00.000Z',
    });

    expect(parsed.scheduleId).toBeNull();
    expect(parsed.autoCloseTime).toBeNull();
    expect(parsed.scheduledCloseAt).toBeNull();
    expect(parsed.safetyCloseAt).toBeNull();
    expect(parsed.openedAutomatically).toBe(false);
    expect(parsed.closeReason).toBeNull();
    expect(parsed.isAwaitingCheckoutClose).toBe(false);
    expect(parsed.isHiddenFromHistory).toBe(false);
    expect(parsed.extendedMinutesTotal).toBe(0);
    expect(parsed.canCancelOpening).toBe(false);
    expect(parsed.scheduledOpenTime).toBeNull();

    const listParsed = KidsSessionsListResponseSchema.parse({
      data: [parsed],
      nextScheduledSession: null,
      churchTimezone: 'America/Sao_Paulo',
    });
    expect(listParsed.data[0]?.closeReason).toBeNull();
    expect(KidsSessionCloseReason.AUTO_SAFETY_CAP).toBe('AUTO_SAFETY_CAP');
  });
});

describe('kids-batch-checkin schemas and helpers', () => {
  it('validates checkinMode in room schemas and defaults DTOs to PICKUP_CODE', () => {
    expect(
      CreateKidsRoomSchema.parse({
        name: 'Juniores',
        minAgeYears: 9,
        maxAgeYears: 11,
        checkinMode: KidsRoomCheckinMode.ATTENDANCE,
      }).checkinMode,
    ).toBe(KidsRoomCheckinMode.ATTENDANCE);

    expect(
      UpdateKidsRoomSchema.parse({
        checkinMode: KidsRoomCheckinMode.ATTENDANCE,
      }),
    ).toEqual({ checkinMode: KidsRoomCheckinMode.ATTENDANCE });

    const roomDto = KidsRoomDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440030',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Berçário',
      slug: 'bercario',
      minAgeYears: 0,
      maxAgeYears: 2,
      displayOrder: 10,
      capacity: null,
      notes: null,
      isActive: true,
      createdAt: '2026-12-20T12:00:00.000Z',
      updatedAt: '2026-12-20T12:00:00.000Z',
    });
    expect(roomDto.checkinMode).toBe(KidsRoomCheckinMode.PICKUP_CODE);

    const sessionDto = KidsSessionSummaryDtoSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440040',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Culto Domingo Manhã',
      sessionDate: '2026-12-20',
      startTime: '09:30',
      status: KidsSessionStatus.OPEN,
      notes: null,
      activeCheckinsCount: 2,
      checkedOutCount: 0,
      totalCheckinsCount: 2,
      visitorsCount: 0,
      pendingAlertsCount: 0,
      roomBreakdown: [],
      closedAt: null,
      createdAt: '2026-12-20T12:00:00.000Z',
      updatedAt: '2026-12-20T12:00:00.000Z',
    });
    expect(sessionDto.pendingPickupCheckinsCount).toBe(0);
  });

  it('validates BatchCreateKidsCheckinSchema with unique UUIDs', () => {
    const roomId = '550e8400-e29b-41d4-a716-446655440030';
    const childA = '550e8400-e29b-41d4-a716-446655440021';
    const childB = '550e8400-e29b-41d4-a716-446655440022';

    expect(BatchCreateKidsCheckinSchema.safeParse({ roomId, childPersonIds: [] }).success).toBe(
      false,
    );
    expect(
      BatchCreateKidsCheckinSchema.safeParse({ roomId, childPersonIds: [childA, childA] }).success,
    ).toBe(false);
    expect(
      BatchCreateKidsCheckinSchema.parse({
        roomId,
        childPersonIds: [childA, childB],
        checkinNotes: '  ',
      }),
    ).toEqual({
      roomId,
      childPersonIds: [childA, childB],
      checkinNotes: null,
    });
  });

  it('allows optional guardianFullName in QuickVisitorCheckinSchema while rejecting 1-char name', () => {
    const base = {
      childFullName: 'Lucas Andrade',
      childApproximateAgeYears: 10,
      roomId: '550e8400-e29b-41d4-a716-446655440030',
    };
    expect(
      QuickVisitorCheckinSchema.parse({ ...base, guardianFullName: '' }).guardianFullName,
    ).toBe(null);
    expect(QuickVisitorCheckinSchema.safeParse({ ...base, guardianFullName: 'A' }).success).toBe(
      false,
    );
    expect(
      QuickVisitorCheckinSchema.parse({ ...base, guardianFullName: '  Maria Andrade  ' })
        .guardianFullName,
    ).toBe('Maria Andrade');
  });

  it('formats alert display message using first name without code when pickupCode is null', () => {
    const message = formatKidsAlertDisplayMessage({
      mode: KidsAlertDisplayMode.CODE_ONLY,
      prefix: 'Ministério Infantil',
      roomName: 'Juniores',
      pickupCode: null,
      childFirstName: 'Pedro Henrique Silva',
    });
    expect(message).toBe(
      'Ministério Infantil (Juniores) — Responsável por Pedro, favor comparecer',
    );
    expect(message).not.toContain('Silva');
    expect(message).not.toContain('#');
  });
});

describe('kids-checkin arrival shortcut helpers', () => {
  const activeRooms = [
    { id: 'room-bercario', slug: 'bercario', name: 'Berçário' },
    { id: 'room-jardim', slug: 'jardim', name: 'Jardim' },
    { id: 'room-juniores', slug: 'juniores', name: 'Juniores' },
  ];

  it('resolves room by slug (case-insensitive) or stable room id', () => {
    expect(
      resolveKidsCheckinShortcutRoom({
        roomRef: 'Jardim',
        activeRooms,
      }),
    ).toEqual({
      roomId: 'room-jardim',
      source: 'param',
      notFound: false,
    });

    expect(
      resolveKidsCheckinShortcutRoom({
        roomRef: 'room-juniores',
        activeRooms,
      }),
    ).toEqual({
      roomId: 'room-juniores',
      source: 'param',
      notFound: false,
    });
  });

  it('falls back to all rooms with notFound=true when roomRef is unknown or inactive', () => {
    expect(
      resolveKidsCheckinShortcutRoom({
        roomRef: 'sala-inativa',
        activeRooms,
        todayScheduledRoomIds: ['room-jardim'],
      }),
    ).toEqual({
      roomId: null,
      source: 'all',
      notFound: true,
    });
  });

  it('auto-selects single active scheduled room when no roomRef is given', () => {
    expect(
      resolveKidsCheckinShortcutRoom({
        activeRooms,
        todayScheduledRoomIds: ['room-juniores'],
      }),
    ).toEqual({
      roomId: 'room-juniores',
      source: 'schedule',
      notFound: false,
    });

    // Duplicates of the same room still count as a single room
    expect(
      resolveKidsCheckinShortcutRoom({
        activeRooms,
        todayScheduledRoomIds: ['room-juniores', 'room-juniores', 'inactive-room'],
      }),
    ).toEqual({
      roomId: 'room-juniores',
      source: 'schedule',
      notFound: false,
    });

    // Multiple distinct active scheduled rooms fall back to all
    expect(
      resolveKidsCheckinShortcutRoom({
        activeRooms,
        todayScheduledRoomIds: ['room-bercario', 'room-jardim'],
      }),
    ).toEqual({
      roomId: null,
      source: 'all',
      notFound: false,
    });

    // No scheduled rooms today falls back to all
    expect(
      resolveKidsCheckinShortcutRoom({
        activeRooms,
        todayScheduledRoomIds: [],
      }),
    ).toEqual({
      roomId: null,
      source: 'all',
      notFound: false,
    });
  });

  it('builds check-in shortcut paths and WhatsApp sharing text safely', () => {
    expect(buildKidsCheckinShortcutPath()).toBe('/checkin');
    expect(buildKidsCheckinShortcutPath('  ')).toBe('/checkin');
    expect(buildKidsCheckinShortcutPath('bercario')).toBe('/checkin/bercario');

    const generalMsg = formatKidsCheckinShortcutWhatsAppMessage({
      churchName: 'Igreja Missionária',
      url: 'https://comuniva.app/checkin',
    });
    expect(generalMsg).toContain('Igreja Missionária');
    expect(generalMsg).toContain('Recepção');
    expect(generalMsg).toContain('https://comuniva.app/checkin');

    const roomMsg = formatKidsCheckinShortcutWhatsAppMessage({
      churchName: 'Igreja Missionária',
      roomName: 'Juniores',
      roomAgeRange: '9–11 anos',
      url: 'https://comuniva.app/checkin/juniores',
    });
    expect(roomMsg).toContain('Juniores');
    expect(roomMsg).toContain('9–11 anos');
    expect(roomMsg).toContain('https://comuniva.app/checkin/juniores');

    expect(buildWhatsAppTextShareUrl('Olá equipe!')).toBe('https://wa.me/?text=Ol%C3%A1%20equipe!');

    const allMsg = formatAllKidsCheckinShortcutsWhatsAppMessage({
      churchName: 'Igreja Missionária',
      generalUrl: 'https://comuniva.app/checkin',
      rooms: [
        { name: 'Berçário', ageRange: '0–2 anos', url: 'https://comuniva.app/checkin/bercario' },
        { name: 'Juniores', ageRange: '9–11 anos', url: 'https://comuniva.app/checkin/juniores' },
      ],
    });
    expect(allMsg).toContain('Igreja Missionária');
    expect(allMsg).toContain('https://comuniva.app/checkin');
    expect(allMsg).toContain('Berçário');
    expect(allMsg).toContain('0–2 anos');
    expect(allMsg).toContain('https://comuniva.app/checkin/bercario');
    expect(allMsg).toContain('Juniores');
    expect(allMsg).toContain('https://comuniva.app/checkin/juniores');

    const onlyGeneralMsg = formatAllKidsCheckinShortcutsWhatsAppMessage({
      churchName: 'Igreja Missionária',
      generalUrl: 'https://comuniva.app/checkin',
      rooms: [],
    });
    expect(onlyGeneralMsg).toContain('https://comuniva.app/checkin');
    expect(onlyGeneralMsg).not.toContain('*Salas:*');
  });
});
