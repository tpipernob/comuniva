import { describe, expect, it } from 'vitest';
import { PersonGender } from './people';
import { WorshipFunctionCategory } from './worship-team';
import {
  BatchCreateWorshipConstraintsSchema,
  CreateWorshipConstraintSchema,
  CreateWorshipScheduleSchema,
  CreateWorshipServiceSchema,
  ListWorshipSchedulesQuerySchema,
  ReplaceDefaultSlotsSchema,
  ReplaceScheduleAssignmentsSchema,
  ScheduleSlotSource,
  UpdateWorshipConstraintSchema,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSlotGender,
  formatScheduleForWhatsApp,
  formatServiceForWhatsApp,
  isValidCalendarDate,
  type WorshipScheduleDetailDto,
  type WorshipScheduleServiceDto,
} from './worship-scheduling';

const FN_MINISTER = '11111111-1111-4111-8111-111111111111';
const FN_VOCAL = '22222222-2222-4222-8222-222222222222';
const FN_GUITAR = '33333333-3333-4333-8333-333333333333';
const SERVICE_1 = '44444444-4444-4444-8444-444444444444';
const MEMBER_1 = '55555555-5555-4555-8555-555555555555';
const MEMBER_2 = '66666666-6666-4666-8666-666666666666';

describe('worship-scheduling shared contracts', () => {
  it('validates real calendar dates and rejects impossible dates', () => {
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidCalendarDate('2026-02-29')).toBe(false);
    expect(isValidCalendarDate('2026-04-31')).toBe(false);
    expect(
      CreateWorshipServiceSchema.safeParse({
        title: 'Culto Domingo',
        serviceDate: '2026-02-30',
        startTime: '19:00',
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate (functionId, vocalGender) pairs in ReplaceDefaultSlotsSchema', () => {
    const duplicate = ReplaceDefaultSlotsSchema.safeParse({
      slots: [
        { functionId: FN_VOCAL, vocalGender: WorshipSlotGender.MALE, requiredCount: 1 },
        { functionId: FN_VOCAL, vocalGender: WorshipSlotGender.MALE, requiredCount: 2 },
      ],
    });
    expect(duplicate.success).toBe(false);

    const distinct = ReplaceDefaultSlotsSchema.safeParse({
      slots: [
        { functionId: FN_VOCAL, vocalGender: WorshipSlotGender.MALE, requiredCount: 1 },
        { functionId: FN_VOCAL, vocalGender: WorshipSlotGender.FEMALE, requiredCount: 2 },
      ],
    });
    expect(distinct.success).toBe(true);
  });

  it('parses CreateWorshipScheduleSchema and ListWorshipSchedulesQuerySchema cleanly', () => {
    const created = CreateWorshipScheduleSchema.parse({
      year: 2026,
      month: 5,
      constraintDeadlineAt: '',
      notes: '  Escala de maio com Santa Ceia  ',
      recurrences: [{ weekday: 0, startTime: '19:00', title: 'Culto Domingo Noite' }],
    });
    expect(created.slotSource).toBe(ScheduleSlotSource.DEFAULT);
    expect(created.constraintDeadlineAt).toBeNull();
    expect(created.notes).toBe('Escala de maio com Santa Ceia');

    expect(ListWorshipSchedulesQuerySchema.parse({ year: '2026' }).year).toBe(2026);
    expect(ListWorshipSchedulesQuerySchema.parse({ year: '' }).year).toBeUndefined();
  });

  it('enforces conditional fields per WorshipConstraintType and blocks self-pairing', () => {
    expect(
      CreateWorshipConstraintSchema.safeParse({
        type: WorshipConstraintType.UNAVAILABLE_SERVICE,
        severity: WorshipConstraintSeverity.HARD,
        serviceId: SERVICE_1,
        reason: 'Viagem',
      }).success,
    ).toBe(true);

    expect(
      CreateWorshipConstraintSchema.safeParse({
        type: WorshipConstraintType.UNAVAILABLE_SERVICE,
        severity: WorshipConstraintSeverity.HARD,
        maxServices: 2,
      }).success,
    ).toBe(false);

    expect(
      CreateWorshipConstraintSchema.safeParse({
        type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
        severity: WorshipConstraintSeverity.SOFT,
        maxServices: 2,
      }).success,
    ).toBe(true);

    expect(
      CreateWorshipConstraintSchema.safeParse({
        type: WorshipConstraintType.PAIR_WITH_MEMBER,
        severity: WorshipConstraintSeverity.HARD,
        teamMemberId: MEMBER_1,
        targetTeamMemberId: MEMBER_1,
        pairMode: WorshipPairMode.SYMMETRIC,
      }).success,
    ).toBe(false);

    expect(
      CreateWorshipConstraintSchema.safeParse({
        type: WorshipConstraintType.PAIR_WITH_MEMBER,
        severity: WorshipConstraintSeverity.HARD,
        teamMemberId: MEMBER_1,
        targetTeamMemberId: MEMBER_2,
        pairMode: WorshipPairMode.DEPENDENCY,
      }).success,
    ).toBe(true);

    expect(UpdateWorshipConstraintSchema.safeParse({}).success).toBe(false);
  });

  it('validates BatchCreateWorshipConstraintsSchema for multiple unavailable services', () => {
    const SERVICE_2 = '44444444-4444-4444-8444-444444444445';

    const single = BatchCreateWorshipConstraintsSchema.parse({
      severity: WorshipConstraintSeverity.HARD,
      serviceIds: [SERVICE_1],
      reason: '   ',
    });
    expect(single.serviceIds).toEqual([SERVICE_1]);
    expect(single.reason).toBeNull();

    const multiple = BatchCreateWorshipConstraintsSchema.parse({
      teamMemberId: MEMBER_1,
      severity: WorshipConstraintSeverity.SOFT,
      serviceIds: [SERVICE_1, SERVICE_2],
      reason: 'Viagem em família',
    });
    expect(multiple.serviceIds).toEqual([SERVICE_1, SERVICE_2]);
    expect(multiple.reason).toBe('Viagem em família');

    expect(
      BatchCreateWorshipConstraintsSchema.safeParse({
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [],
      }).success,
    ).toBe(false);

    expect(
      BatchCreateWorshipConstraintsSchema.safeParse({
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: ['not-a-uuid'],
      }).success,
    ).toBe(false);

    expect(
      BatchCreateWorshipConstraintsSchema.safeParse({
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [SERVICE_1, SERVICE_1],
      }).success,
    ).toBe(false);

    expect(
      BatchCreateWorshipConstraintsSchema.safeParse({
        severity: WorshipConstraintSeverity.HARD,
        serviceIds: [SERVICE_1],
        reason: 'a'.repeat(241),
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate assignments in ReplaceScheduleAssignmentsSchema', () => {
    expect(
      ReplaceScheduleAssignmentsSchema.safeParse({
        assignments: [
          { serviceId: SERVICE_1, functionId: FN_GUITAR, teamMemberId: MEMBER_1 },
          { serviceId: SERVICE_1, functionId: FN_GUITAR, teamMemberId: MEMBER_1 },
        ],
      }).success,
    ).toBe(false);
  });

  it('formats single service and full monthly schedule for WhatsApp including notes', () => {
    const service: WorshipScheduleServiceDto = {
      id: SERVICE_1,
      scheduleId: '77777777-7777-4777-8777-777777777777',
      title: 'Culto Domingo Noite',
      serviceDate: '2026-05-03',
      startTime: '19:00',
      notes: 'Santa Ceia — ensaio às 17h30',
      slots: [],
      assignments: [
        {
          id: '88888888-8888-4888-8888-888888888881',
          serviceId: SERVICE_1,
          functionId: FN_GUITAR,
          functionName: 'Violão',
          functionCategory: WorshipFunctionCategory.INSTRUMENT,
          functionDisplayOrder: 30,
          teamMemberId: MEMBER_2,
          personId: '99999999-9999-4999-8999-999999999992',
          memberName: 'Pedro',
          memberGender: PersonGender.MALE,
        },
        {
          id: '88888888-8888-4888-8888-888888888882',
          serviceId: SERVICE_1,
          functionId: FN_MINISTER,
          functionName: 'Ministro de Louvor',
          functionCategory: WorshipFunctionCategory.MINISTER,
          functionDisplayOrder: 10,
          teamMemberId: MEMBER_1,
          personId: '99999999-9999-4999-8999-999999999991',
          memberName: 'Ana',
          memberGender: PersonGender.FEMALE,
        },
        {
          id: '88888888-8888-4888-8888-888888888883',
          serviceId: SERVICE_1,
          functionId: FN_VOCAL,
          functionName: 'Vocal',
          functionCategory: WorshipFunctionCategory.VOCAL,
          functionDisplayOrder: 20,
          teamMemberId: MEMBER_2,
          personId: '99999999-9999-4999-8999-999999999993',
          memberName: 'Lucas',
          memberGender: PersonGender.MALE,
        },
      ],
    };

    const singleText = formatServiceForWhatsApp(service);
    expect(singleText).toContain('*Culto Domingo Noite — Dom, 03/05 às 19:00*');
    expect(singleText).toContain('_Obs.: Santa Ceia — ensaio às 17h30_');
    expect(singleText).toContain('• Ministro de Louvor: Ana');
    expect(singleText).toContain('• Vocal (M): Lucas');
    expect(singleText).toContain('• Violão: Pedro');
    expect(singleText.indexOf('Ministro de Louvor')).toBeLessThan(singleText.indexOf('Vocal (M)'));
    expect(singleText.indexOf('Vocal (M)')).toBeLessThan(singleText.indexOf('Violão'));

    const detail: WorshipScheduleDetailDto = {
      schedule: {
        id: service.scheduleId,
        churchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        year: 2026,
        month: 5,
        status: WorshipScheduleStatus.PUBLISHED,
        constraintDeadlineAt: null,
        notes: 'Chegar 40 min antes.',
        publishedAt: '2026-04-25T12:00:00.000Z',
        serviceCount: 1,
        constraintCount: 0,
        requiredSlotCount: 4,
        assignedCount: 3,
        createdAt: '2026-04-20T12:00:00.000Z',
        updatedAt: '2026-04-25T12:00:00.000Z',
      },
      services: [service],
      constraints: [],
      diagnostics: {
        unfilledSlots: [
          {
            serviceId: SERVICE_1,
            serviceTitle: service.title,
            serviceDate: service.serviceDate,
            startTime: service.startTime,
            functionId: FN_VOCAL,
            functionName: 'Vocal',
            vocalGender: WorshipSlotGender.FEMALE,
            requiredCount: 1,
            effectiveRequiredCount: 0,
            assignedCount: 0,
            missingCount: 1,
            reasons: ['Sem vocal disponível.'],
          },
        ],
        hardViolations: [],
        softViolations: [],
        warnings: [],
        suggestions: [],
        memberWorkloads: [],
      },
    };

    const fullText = formatScheduleForWhatsApp(detail);
    expect(fullText).toContain('*Escala de Louvor — Maio/2026*');
    expect(fullText).toContain('_Obs.: Chegar 40 min antes._');
    expect(fullText).toContain('⚠️ 1 vaga descoberta');
  });
});
