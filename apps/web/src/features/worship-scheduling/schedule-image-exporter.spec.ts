import {
  PersonGender,
  WorshipFunctionCategory,
  WorshipScheduleStatus,
  WorshipSlotGender,
  type WorshipScheduleDetailDto,
  type WorshipScheduleServiceDto,
} from '@comuniva/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildMonthTableChunks,
  buildScheduleImageFilename,
  buildServiceCardModel,
  hasAnyOpenSlots,
  renderScheduleImageBlob,
} from './schedule-image-exporter';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440100';
const FN_MINISTER = '550e8400-e29b-41d4-a716-446655440301';
const FN_VOCAL = '550e8400-e29b-41d4-a716-446655440302';
const FN_GUITAR = '550e8400-e29b-41d4-a716-446655440303';
const FN_DRUMS = '550e8400-e29b-41d4-a716-446655440304';

function makeService(
  id: string,
  serviceDate: string,
  title: string,
  overrides: Partial<WorshipScheduleServiceDto> = {},
): WorshipScheduleServiceDto {
  return {
    id,
    scheduleId: SCHEDULE_ID,
    title,
    serviceDate,
    startTime: '19:00',
    notes: null,
    slots: [
      {
        id: `${id}-slot-min`,
        functionId: FN_MINISTER,
        functionName: 'Ministro de Louvor',
        functionCategory: WorshipFunctionCategory.MINISTER,
        functionDisplayOrder: 10,
        vocalGender: WorshipSlotGender.ANY,
        requiredCount: 1,
      },
      {
        id: `${id}-slot-voc`,
        functionId: FN_VOCAL,
        functionName: 'Backing Vocal',
        functionCategory: WorshipFunctionCategory.VOCAL,
        functionDisplayOrder: 20,
        vocalGender: WorshipSlotGender.ANY,
        requiredCount: 2,
      },
      {
        id: `${id}-slot-gui`,
        functionId: FN_GUITAR,
        functionName: 'Violão',
        functionCategory: WorshipFunctionCategory.INSTRUMENT,
        functionDisplayOrder: 30,
        vocalGender: WorshipSlotGender.ANY,
        requiredCount: 1,
      },
    ],
    assignments: [
      {
        id: `${id}-asgn-min`,
        serviceId: id,
        functionId: FN_MINISTER,
        functionName: 'Ministro de Louvor',
        functionCategory: WorshipFunctionCategory.MINISTER,
        functionDisplayOrder: 10,
        teamMemberId: '550e8400-e29b-41d4-a716-446655440401',
        personId: '550e8400-e29b-41d4-a716-446655440501',
        memberName: 'Carlão',
        memberGender: PersonGender.MALE,
      },
      {
        id: `${id}-asgn-voc`,
        serviceId: id,
        functionId: FN_VOCAL,
        functionName: 'Backing Vocal',
        functionCategory: WorshipFunctionCategory.VOCAL,
        functionDisplayOrder: 20,
        teamMemberId: '550e8400-e29b-41d4-a716-446655440402',
        personId: '550e8400-e29b-41d4-a716-446655440502',
        memberName: 'Ana',
        memberGender: PersonGender.FEMALE,
      },
    ],
    ...overrides,
  };
}

function makeDetail(
  services: WorshipScheduleServiceDto[],
  diagnostics: WorshipScheduleDetailDto['diagnostics'] = null,
): WorshipScheduleDetailDto {
  return {
    schedule: {
      id: SCHEDULE_ID,
      churchId: CHURCH_ID,
      year: 2026,
      month: 5,
      status: WorshipScheduleStatus.PUBLISHED,
      constraintDeadlineAt: null,
      notes: 'Chegar 30 min antes',
      publishedAt: '2026-04-26T12:00:00.000Z',
      serviceCount: services.length,
      constraintCount: 0,
      requiredSlotCount: services.length * 4,
      assignedCount: services.length * 2,
      createdAt: '2026-04-01T12:00:00.000Z',
      updatedAt: '2026-04-01T12:00:00.000Z',
    },
    services,
    constraints: [],
    diagnostics,
  };
}

function createFakeCanvasContext(): CanvasRenderingContext2D {
  const noop = () => undefined;
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    fillText: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 7 }) as TextMetrics,
  } as unknown as CanvasRenderingContext2D;
}

describe('schedule-image-exporter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds service card model with fallback Minister->Vocal deduction and toggles open slots', () => {
    const svc = makeService('svc-1', '2026-05-03', 'Culto Domingo Noite', { notes: 'Santa Ceia' });

    // Minister (1) deducts 1 from Backing Vocal (2) => 1 Vocal assigned => 0 Vocal missing; Violão missing (1)
    const withOpen = buildServiceCardModel(svc, null, true);
    expect(withOpen.hasOpenSlots).toBe(true);
    expect(withOpen.notes).toBe('Santa Ceia');
    expect(withOpen.rows.map((r) => [r.label, r.names, r.missingCount])).toEqual([
      ['Ministro de Louvor', ['Carlão'], 0],
      ['Backing Vocal', ['Ana'], 0],
      ['Violão', [], 1],
    ]);

    const withoutOpen = buildServiceCardModel(svc, null, false);
    expect(withoutOpen.rows.map((r) => [r.label, r.names, r.missingCount])).toEqual([
      ['Ministro de Louvor', ['Carlão'], 0],
      ['Backing Vocal', ['Ana'], 0],
    ]);
  });

  it('uses diagnostics unfilledSlots when provided and detects open slots', () => {
    const svc = makeService('svc-1', '2026-05-03', 'Culto Domingo');
    const detail = makeDetail([svc], {
      unfilledSlots: [
        {
          serviceId: 'svc-1',
          serviceTitle: 'Culto Domingo',
          serviceDate: '2026-05-03',
          startTime: '19:00',
          functionId: FN_DRUMS,
          functionName: 'Bateria',
          vocalGender: WorshipSlotGender.ANY,
          requiredCount: 1,
          effectiveRequiredCount: 1,
          assignedCount: 0,
          missingCount: 1,
          reasons: ['Sem baterista'],
        },
      ],
      hardViolations: [],
      softViolations: [],
      warnings: [],
      suggestions: [],
      memberWorkloads: [],
    });

    expect(hasAnyOpenSlots(detail)).toBe(true);
    const model = buildServiceCardModel(svc, detail.diagnostics, true);
    expect(model.rows.find((r) => r.label === 'Bateria')?.missingCount).toBe(1);
  });

  it('splits table columns into balanced chunks of at most 8 services', () => {
    const five = Array.from({ length: 5 }, (_, i) =>
      makeService(`s-${i}`, `2026-05-0${i + 1}`, `Culto ${i + 1}`),
    );
    expect(buildMonthTableChunks(makeDetail(five), true).map((c) => c.columns.length)).toEqual([5]);

    const eight = Array.from({ length: 8 }, (_, i) =>
      makeService(`s-${i}`, `2026-05-0${i + 1}`, `Culto ${i + 1}`),
    );
    expect(buildMonthTableChunks(makeDetail(eight), true).map((c) => c.columns.length)).toEqual([
      8,
    ]);

    const ten = Array.from({ length: 10 }, (_, i) =>
      makeService(`s-${i}`, `2026-05-${String(i + 1).padStart(2, '0')}`, `Culto ${i + 1}`),
    );
    expect(buildMonthTableChunks(makeDetail(ten), true).map((c) => c.columns.length)).toEqual([
      5, 5,
    ]);
  });

  it('builds sanitized filenames for month and single service', () => {
    const svc = makeService('svc-1', '2026-05-03', 'Culto de Celebração & Santa Ceia');
    const detail = makeDetail([svc]);

    expect(buildScheduleImageFilename(detail)).toBe('escala-louvor-2026-05.png');
    expect(buildScheduleImageFilename(detail, svc)).toBe(
      'escala-culto-2026-05-03-culto-de-celebracao-santa-ceia.png',
    );
  });

  it('renders cards, table, and single service images in both light and dark themes', async () => {
    const fakeCtx = createFakeCanvasContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,iVBORw0KGgo=',
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['fake-png'], { type: 'image/png' }));
    });

    const svc1 = makeService('svc-1', '2026-05-03', 'Culto Manhã', { notes: 'Ensaio às 08h' });
    const svc2 = makeService('svc-2', '2026-05-10', 'Culto Noite');
    const detail = makeDetail([svc1, svc2]);

    const cardsLight = await renderScheduleImageBlob(detail, null, {
      layout: 'cards',
      theme: 'light',
      showOpenSlots: true,
      churchName: 'Igreja Missionária de Paranavaí',
    });
    expect(cardsLight.blob.type).toBe('image/png');
    expect(cardsLight.filename).toBe('escala-louvor-2026-05.png');
    expect(cardsLight.width).toBe(1920);
    expect(cardsLight.height).toBeGreaterThan(0);

    const tableDark = await renderScheduleImageBlob(detail, null, {
      layout: 'table',
      theme: 'dark',
      showOpenSlots: true,
      churchName: 'Igreja Missionária de Paranavaí',
    });
    expect(tableDark.width).toBe(1840);
    expect(tableDark.height).toBeGreaterThan(0);

    const singleDark = await renderScheduleImageBlob(detail, svc1, {
      layout: 'cards',
      theme: 'dark',
      showOpenSlots: false,
      churchName: 'Igreja Missionária de Paranavaí',
    });
    expect(singleDark.width).toBe(1280);
    expect(singleDark.filename).toBe('escala-culto-2026-05-03-culto-manha.png');
  });
});
