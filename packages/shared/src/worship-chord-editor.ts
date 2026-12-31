import { z } from 'zod';
import {
  type AccidentalPreference,
  type ChartCustomizationConfig,
  type ChartHighlightColor,
  type ChartLineCustomization,
  type ChartSectionCustomization,
  type ChordChartViewMode,
} from './worship-chord-engine';
import { WorshipScheduleStatusSchema } from './worship-scheduling';
import { MusicalKeySchema, WorshipRepertoireMinisterDtoSchema } from './worship-repertoire';
import {
  TABLATURE_MAX_ANNOTATION_LENGTH,
  TABLATURE_MAX_COLUMNS,
  TABLATURE_MAX_FRET,
  TABLATURE_MIN_FRET,
  TAB_TECHNIQUES,
  WORSHIP_TABLATURE_INSTRUMENTS,
  WORSHIP_TABLATURE_PARTS,
  WORSHIP_TABLATURE_TUNINGS,
  getTablatureStringCount,
  isTuningAllowedForInstrument,
  type TabCell,
  type TabColumn,
  type TablatureContentV1,
} from './worship-tablature-engine';

export const MAX_CHART_REVISIONS = 10;
export const MAX_TABLATURES_PER_SONG = 20;
export const TABLATURE_MAX_PART_LABEL_LENGTH = 60;
export const TABLATURE_MAX_NOTES_LENGTH = 300;
export const CHART_BPM_MIN = 30;
export const CHART_BPM_MAX = 300;
export const CHART_CAPO_MIN = 0;
export const CHART_CAPO_MAX = 12;
export const CHART_MAX_CONTENT_LENGTH = 50_000;
export const CHART_CUSTOMIZATION_MAX_SECTIONS = 100;
export const CHART_CUSTOMIZATION_MAX_LINES_PER_SECTION = 100;
export const CHART_CUSTOMIZATION_MAX_NOTE_LENGTH = 160;
export const CHART_FONT_SIZE_MIN = 12;
export const CHART_FONT_SIZE_MAX = 28;
export const CHART_AUTOSCROLL_MIN = 1;
export const CHART_AUTOSCROLL_MAX = 10;

function emptyToNull(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function optionalNullableHttpUrl(maxMessage: string, invalidMessage: string) {
  return z.preprocess(
    emptyToNull,
    z
      .string()
      .max(2048, maxMessage)
      .refine(
        (value) => {
          try {
            const parsed = new URL(value);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {
            return false;
          }
        },
        { message: invalidMessage },
      )
      .nullable()
      .optional(),
  );
}

export const TimeSignatureSchema = z
  .string()
  .regex(/^[0-9]{1,2}\/[0-9]{1,2}$/, 'Informe um compasso válido (ex.: 4/4, 6/8).');

export const ChartSongIdParamSchema = z.object({
  songId: z.string().uuid('Identificador de música inválido.'),
});

export const ChartServiceIdParamSchema = z.object({
  serviceId: z.string().uuid('Identificador de culto inválido.'),
});

export const ChartRevisionParamsSchema = z.object({
  songId: z.string().uuid('Identificador de música inválido.'),
  revisionId: z.string().uuid('Identificador de revisão inválido.'),
});

export const ChartTablatureParamsSchema = z.object({
  songId: z.string().uuid('Identificador de música inválido.'),
  tablatureId: z.string().uuid('Identificador de tablatura inválido.'),
});

// --- Worship Song Tablatures ---

export const WorshipTablatureInstrumentSchema = z.enum(WORSHIP_TABLATURE_INSTRUMENTS);
export const WorshipTablatureTuningSchema = z.enum(WORSHIP_TABLATURE_TUNINGS);
export const WorshipTablaturePartSchema = z.enum(WORSHIP_TABLATURE_PARTS);
export const TabTechniqueSchema = z.enum(TAB_TECHNIQUES);

export const TabCellSchema: z.ZodType<TabCell> = z
  .object({
    fret: z
      .number()
      .int('A casa deve ser um número inteiro.')
      .min(
        TABLATURE_MIN_FRET,
        `A casa deve ser entre ${TABLATURE_MIN_FRET} e ${TABLATURE_MAX_FRET}.`,
      )
      .max(
        TABLATURE_MAX_FRET,
        `A casa deve ser entre ${TABLATURE_MIN_FRET} e ${TABLATURE_MAX_FRET}.`,
      )
      .nullable(),
    muted: z.boolean().optional(),
    technique: TabTechniqueSchema.nullable().optional(),
  })
  .superRefine((cell, ctx) => {
    if (cell.muted) {
      if (cell.fret !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Nota abafada (x) não deve ter número de casa.',
          path: ['fret'],
        });
      }
      return;
    }
    if (cell.fret === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Informe uma casa válida (0–24) ou marque como abafada (x).',
        path: ['fret'],
      });
    }
  });

export const TabColumnSchema: z.ZodType<TabColumn, z.ZodTypeDef, unknown> = z.discriminatedUnion(
  'type',
  [
    z.object({
      type: z.literal('bar'),
    }),
    z.object({
      type: z.literal('step'),
      notes: z.record(z.string().regex(/^[0-5]$/, 'Índice de corda inválido.'), TabCellSchema),
      annotation: z.preprocess(
        emptyToNull,
        z
          .string()
          .max(
            TABLATURE_MAX_ANNOTATION_LENGTH,
            `A anotação do passo deve ter no máximo ${TABLATURE_MAX_ANNOTATION_LENGTH} caracteres.`,
          )
          .nullable()
          .optional(),
      ),
    }),
  ],
);

export const TablatureContentV1Schema: z.ZodType<TablatureContentV1, z.ZodTypeDef, unknown> = z
  .object({
    version: z.literal(1),
    columns: z
      .array(TabColumnSchema)
      .min(1, 'A tablatura deve ter ao menos 1 coluna.')
      .max(
        TABLATURE_MAX_COLUMNS,
        `A tablatura pode ter no máximo ${TABLATURE_MAX_COLUMNS} colunas.`,
      ),
  })
  .refine((doc) => doc.columns.some((col) => col.type === 'step'), {
    message: 'A tablatura deve conter ao menos um passo tocável.',
    path: ['columns'],
  });

export function validateTablatureStringIndices(
  content: TablatureContentV1,
  instrument: z.infer<typeof WorshipTablatureInstrumentSchema>,
): boolean {
  const maxIndex = getTablatureStringCount(instrument) - 1;
  for (const col of content.columns) {
    if (col.type !== 'step') continue;
    for (const key of Object.keys(col.notes)) {
      const idx = Number.parseInt(key, 10);
      if (!Number.isInteger(idx) || idx < 0 || idx > maxIndex) {
        return false;
      }
    }
  }
  return true;
}

export const CreateWorshipSongTablatureSchema = z
  .object({
    instrument: WorshipTablatureInstrumentSchema,
    tuning: WorshipTablatureTuningSchema.default('STANDARD'),
    part: WorshipTablaturePartSchema,
    partLabel: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(
          TABLATURE_MAX_PART_LABEL_LENGTH,
          `O rótulo da parte deve ter no máximo ${TABLATURE_MAX_PART_LABEL_LENGTH} caracteres.`,
        )
        .nullable()
        .optional(),
    ),
    baseKey: z.preprocess(emptyToNull, MusicalKeySchema.nullable().optional()),
    notes: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(
          TABLATURE_MAX_NOTES_LENGTH,
          `As observações devem ter no máximo ${TABLATURE_MAX_NOTES_LENGTH} caracteres.`,
        )
        .nullable()
        .optional(),
    ),
    content: TablatureContentV1Schema,
  })
  .superRefine((data, ctx) => {
    if (!isTuningAllowedForInstrument(data.instrument, data.tuning)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Esta afinação não é compatível com o instrumento selecionado.',
        path: ['tuning'],
      });
    }
    if (data.part === 'CUSTOM' && !data.partLabel) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Informe o nome da parte personalizada.',
        path: ['partLabel'],
      });
    }
    if (!validateTablatureStringIndices(data.content, data.instrument)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A tablatura contém notas em cordas que não existem no instrumento selecionado.',
        path: ['content'],
      });
    }
  });

export type CreateWorshipSongTablatureInput = z.infer<typeof CreateWorshipSongTablatureSchema>;

export const UpdateWorshipSongTablatureSchema = z.object({
  instrument: WorshipTablatureInstrumentSchema.optional(),
  tuning: WorshipTablatureTuningSchema.optional(),
  part: WorshipTablaturePartSchema.optional(),
  partLabel: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(
        TABLATURE_MAX_PART_LABEL_LENGTH,
        `O rótulo da parte deve ter no máximo ${TABLATURE_MAX_PART_LABEL_LENGTH} caracteres.`,
      )
      .nullable()
      .optional(),
  ),
  baseKey: z.preprocess(emptyToNull, MusicalKeySchema.nullable().optional()),
  notes: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(
        TABLATURE_MAX_NOTES_LENGTH,
        `As observações devem ter no máximo ${TABLATURE_MAX_NOTES_LENGTH} caracteres.`,
      )
      .nullable()
      .optional(),
  ),
  content: TablatureContentV1Schema.optional(),
});

export type UpdateWorshipSongTablatureInput = z.infer<typeof UpdateWorshipSongTablatureSchema>;

export const ReorderWorshipSongTablaturesSchema = z
  .object({
    tablatureIds: z
      .array(z.string().uuid('Identificador de tablatura inválido.'))
      .min(1, 'Informe ao menos uma tablatura para reordenar.')
      .max(
        MAX_TABLATURES_PER_SONG,
        `É possível reordenar no máximo ${MAX_TABLATURES_PER_SONG} tablaturas.`,
      ),
  })
  .refine((data) => new Set(data.tablatureIds).size === data.tablatureIds.length, {
    message: 'A lista de tablaturas contém identificadores duplicados.',
    path: ['tablatureIds'],
  });

export type ReorderWorshipSongTablaturesInput = z.infer<typeof ReorderWorshipSongTablaturesSchema>;

export const WorshipSongTablatureDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  songId: z.string().uuid(),
  instrument: WorshipTablatureInstrumentSchema,
  tuning: WorshipTablatureTuningSchema,
  part: WorshipTablaturePartSchema,
  partLabel: z.string().nullable(),
  baseKey: MusicalKeySchema.nullable(),
  notes: z.string().nullable(),
  displayOrder: z.number().int().min(0),
  content: TablatureContentV1Schema,
  createdByUserId: z.string().uuid().nullable(),
  updatedByUserId: z.string().uuid().nullable(),
  updatedByName: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipSongTablatureDto = z.infer<typeof WorshipSongTablatureDtoSchema>;

export const WorshipSongTablaturesResponseSchema = z.object({
  data: z.array(WorshipSongTablatureDtoSchema),
});

export type WorshipSongTablaturesResponseDto = z.infer<typeof WorshipSongTablaturesResponseSchema>;

export const UpsertWorshipSongChartSchema = z.object({
  contentChordPro: z
    .string()
    .trim()
    .min(1, 'O conteúdo da cifra não pode ficar vazio.')
    .max(
      CHART_MAX_CONTENT_LENGTH,
      `A cifra deve ter no máximo ${CHART_MAX_CONTENT_LENGTH.toLocaleString('pt-BR')} caracteres.`,
    ),
  originalKey: z.preprocess(emptyToNull, MusicalKeySchema.nullable().optional()),
  bpm: z
    .number()
    .int('O BPM deve ser um número inteiro.')
    .min(CHART_BPM_MIN, `O BPM deve ser no mínimo ${CHART_BPM_MIN}.`)
    .max(CHART_BPM_MAX, `O BPM deve ser no máximo ${CHART_BPM_MAX}.`)
    .nullable()
    .optional(),
  timeSignature: z.preprocess(emptyToNull, TimeSignatureSchema.nullable().optional()),
  capo: z
    .number()
    .int('O capotraste deve ser um número inteiro.')
    .min(CHART_CAPO_MIN, `O capotraste deve ser entre ${CHART_CAPO_MIN} e ${CHART_CAPO_MAX}.`)
    .max(CHART_CAPO_MAX, `O capotraste deve ser entre ${CHART_CAPO_MIN} e ${CHART_CAPO_MAX}.`)
    .optional(),
  sourceUrl: optionalNullableHttpUrl(
    'O link de origem deve ter no máximo 2048 caracteres.',
    'Informe uma URL http:// ou https:// válida.',
  ),
  referenceUrl: optionalNullableHttpUrl(
    'O link de referência deve ter no máximo 2048 caracteres.',
    'Informe uma URL http:// ou https:// válida para a referência.',
  ),
  expectedVersion: z
    .number()
    .int('Versão esperada inválida.')
    .min(1, 'Versão esperada inválida.')
    .optional(),
  changeSummary: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(160, 'O resumo da alteração deve ter no máximo 160 caracteres.')
      .nullable()
      .optional(),
  ),
  syncDefaultKey: z.boolean().optional(),
});

export type UpsertWorshipSongChartInput = z.infer<typeof UpsertWorshipSongChartSchema>;

export const RestoreWorshipSongChartRevisionSchema = z.object({
  expectedVersion: z
    .number()
    .int('Versão esperada inválida.')
    .min(1, 'Versão esperada inválida.')
    .optional(),
});

export type RestoreWorshipSongChartRevisionInput = z.infer<
  typeof RestoreWorshipSongChartRevisionSchema
>;

export const ImportChordChartUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, 'Informe a URL da cifra.')
    .max(2048, 'A URL deve ter no máximo 2048 caracteres.')
    .refine(
      (value) => {
        try {
          const parsed = new URL(value);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Informe uma URL http:// ou https:// válida.' },
    ),
});

export type ImportChordChartUrlInput = z.infer<typeof ImportChordChartUrlSchema>;

export const ChartVersionConflictDetailsSchema = z.object({
  currentVersion: z.number().int(),
  updatedAt: z.string().datetime(),
  updatedByName: z.string().nullable(),
});

export type ChartVersionConflictDetails = z.infer<typeof ChartVersionConflictDetailsSchema>;

export const WorshipSongChartDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  songId: z.string().uuid(),
  contentChordPro: z.string(),
  originalKey: MusicalKeySchema.nullable(),
  bpm: z.number().int().nullable(),
  timeSignature: z.string().nullable(),
  capo: z.number().int(),
  sourceUrl: z.string().nullable(),
  version: z.number().int(),
  updatedByUserId: z.string().uuid().nullable(),
  updatedByName: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipSongChartDto = z.infer<typeof WorshipSongChartDtoSchema>;

export const WorshipSongChartSongSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  artist: z.string().nullable(),
  defaultKey: MusicalKeySchema.nullable(),
  frequentKeys: z.array(MusicalKeySchema),
  referenceUrl: z.string().nullable(),
});

export type WorshipSongChartSongSummary = z.infer<typeof WorshipSongChartSongSummarySchema>;

export const ChartHighlightColorSchema: z.ZodType<ChartHighlightColor> = z.enum([
  'amber',
  'emerald',
  'sky',
  'rose',
]);

export const ChartLineCustomizationSchema: z.ZodType<ChartLineCustomization> = z.object({
  hidden: z.boolean().optional(),
  highlight: ChartHighlightColorSchema.nullable().optional(),
});

export const ChartSectionCustomizationSchema: z.ZodType<
  ChartSectionCustomization,
  z.ZodTypeDef,
  unknown
> = z.object({
  hidden: z.boolean().optional(),
  highlight: ChartHighlightColorSchema.nullable().optional(),
  note: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(
        CHART_CUSTOMIZATION_MAX_NOTE_LENGTH,
        `A anotação da seção deve ter no máximo ${CHART_CUSTOMIZATION_MAX_NOTE_LENGTH} caracteres.`,
      )
      .nullable()
      .optional(),
  ),
  lines: z
    .record(z.string().min(1).max(160), ChartLineCustomizationSchema)
    .refine(
      (record) => Object.keys(record).length <= CHART_CUSTOMIZATION_MAX_LINES_PER_SECTION,
      `Cada seção pode ter no máximo ${CHART_CUSTOMIZATION_MAX_LINES_PER_SECTION} linhas personalizadas.`,
    )
    .optional(),
});

export const ChartCustomizationConfigSchema: z.ZodType<
  ChartCustomizationConfig,
  z.ZodTypeDef,
  unknown
> = z.object({
  sectionOrder: z
    .array(z.string().min(1).max(120))
    .max(
      CHART_CUSTOMIZATION_MAX_SECTIONS,
      `A ordem pode conter no máximo ${CHART_CUSTOMIZATION_MAX_SECTIONS} seções.`,
    )
    .default([]),
  sections: z
    .record(z.string().min(1).max(120), ChartSectionCustomizationSchema)
    .refine(
      (record) => Object.keys(record).length <= CHART_CUSTOMIZATION_MAX_SECTIONS,
      `É possível personalizar no máximo ${CHART_CUSTOMIZATION_MAX_SECTIONS} seções.`,
    )
    .default({}),
});

export const UpsertWorshipSongChartCustomizationSchema = z.object({
  config: ChartCustomizationConfigSchema,
});

export type UpsertWorshipSongChartCustomizationInput = z.infer<
  typeof UpsertWorshipSongChartCustomizationSchema
>;

export const WorshipSongChartCustomizationDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  songId: z.string().uuid(),
  userId: z.string().uuid(),
  baseChartVersion: z.number().int().min(1),
  config: ChartCustomizationConfigSchema,
  isOutdated: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipSongChartCustomizationDto = z.infer<
  typeof WorshipSongChartCustomizationDtoSchema
>;

export const WorshipSongChartDetailResponseSchema = z.object({
  song: WorshipSongChartSongSummarySchema,
  chart: WorshipSongChartDtoSchema.nullable(),
  customization: WorshipSongChartCustomizationDtoSchema.nullable().default(null),
  tablatures: z.array(WorshipSongTablatureDtoSchema).default([]),
});

export type WorshipSongChartDetailResponseDto = z.infer<
  typeof WorshipSongChartDetailResponseSchema
>;

export const WorshipSongChartRevisionDtoSchema = z.object({
  id: z.string().uuid(),
  chartId: z.string().uuid(),
  version: z.number().int(),
  contentChordPro: z.string(),
  originalKey: MusicalKeySchema.nullable(),
  bpm: z.number().int().nullable(),
  timeSignature: z.string().nullable(),
  capo: z.number().int(),
  sourceUrl: z.string().nullable(),
  editedByUserId: z.string().uuid().nullable(),
  editedByName: z.string().nullable(),
  changeSummary: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export type WorshipSongChartRevisionDto = z.infer<typeof WorshipSongChartRevisionDtoSchema>;

export const WorshipSongChartRevisionsResponseSchema = z.object({
  data: z.array(WorshipSongChartRevisionDtoSchema),
});

export type WorshipSongChartRevisionsResponseDto = z.infer<
  typeof WorshipSongChartRevisionsResponseSchema
>;

export const WorshipServiceChartItemDtoSchema = z.object({
  itemId: z.string().uuid(),
  songId: z.string().uuid(),
  position: z.number().int(),
  title: z.string(),
  artist: z.string().nullable(),
  musicalKey: MusicalKeySchema.nullable(),
  notes: z.string().nullable(),
  referenceUrl: z.string().nullable().default(null),
  chart: WorshipSongChartDtoSchema.nullable(),
  customization: WorshipSongChartCustomizationDtoSchema.nullable().default(null),
  tablatures: z.array(WorshipSongTablatureDtoSchema).default([]),
});

export type WorshipServiceChartItemDto = z.infer<typeof WorshipServiceChartItemDtoSchema>;

export const WorshipServiceChartsResponseSchema = z.object({
  serviceId: z.string().uuid(),
  title: z.string(),
  serviceDate: z.string(),
  startTime: z.string(),
  scheduleStatus: WorshipScheduleStatusSchema,
  ministers: z.array(WorshipRepertoireMinisterDtoSchema),
  items: z.array(WorshipServiceChartItemDtoSchema),
});

export type WorshipServiceChartsResponseDto = z.infer<typeof WorshipServiceChartsResponseSchema>;

export const ImportChordChartUrlResponseSchema = z.object({
  sourceUrl: z.string(),
  provider: z.enum(['cifraclub', 'generic']),
  title: z.string().nullable(),
  artist: z.string().nullable(),
  originalKey: MusicalKeySchema.nullable(),
  capo: z.number().int(),
  contentChordPro: z.string(),
  warnings: z.array(z.string()),
});

export type ImportChordChartUrlResponseDto = z.infer<typeof ImportChordChartUrlResponseSchema>;

// --- Worship Chart Reading Preferences (per-user, multi-device sync) ---

export const ChartViewportProfileSchema = z.enum(['compact', 'wide']);
export type ChartViewportProfile = z.infer<typeof ChartViewportProfileSchema>;

export const ChartAccidentalPreferenceSchema: z.ZodType<AccidentalPreference> = z.enum([
  'sharp',
  'flat',
]);

export const ChartViewModeSchema: z.ZodType<ChordChartViewMode> = z.enum([
  'full',
  'compact',
  'lyrics',
]);

export const ChartColumnsSchema = z.union([z.literal(1), z.literal(2)]);
export type ChartColumns = z.infer<typeof ChartColumnsSchema>;

export const ChartViewportLayoutSchema = z.object({
  fontSize: z.number().int().min(CHART_FONT_SIZE_MIN).max(CHART_FONT_SIZE_MAX),
  columns: ChartColumnsSchema,
});

export type ChartViewportLayout = z.infer<typeof ChartViewportLayoutSchema>;

export const WorshipChartPreferencesSchema = z.object({
  pdfColumns: ChartColumnsSchema,
  showTabs: z.boolean(),
  accidental: ChartAccidentalPreferenceSchema,
  viewMode: ChartViewModeSchema,
  stageDark: z.boolean(),
  autoScrollSpeed: z.number().int().min(CHART_AUTOSCROLL_MIN).max(CHART_AUTOSCROLL_MAX),
  layouts: z.object({
    compact: ChartViewportLayoutSchema,
    wide: ChartViewportLayoutSchema,
  }),
});

export type WorshipChartPreferences = z.infer<typeof WorshipChartPreferencesSchema>;

export const DEFAULT_WORSHIP_CHART_PREFERENCES: WorshipChartPreferences = {
  pdfColumns: 1,
  showTabs: true,
  accidental: 'sharp',
  viewMode: 'full',
  stageDark: true,
  autoScrollSpeed: 3,
  layouts: {
    compact: { fontSize: 15, columns: 1 },
    wide: { fontSize: 15, columns: 1 },
  },
};

export const UpdateWorshipChartPreferencesSchema = z.object({
  pdfColumns: ChartColumnsSchema.optional(),
  showTabs: z.boolean().optional(),
  accidental: ChartAccidentalPreferenceSchema.optional(),
  viewMode: ChartViewModeSchema.optional(),
  stageDark: z.boolean().optional(),
  autoScrollSpeed: z.number().int().min(CHART_AUTOSCROLL_MIN).max(CHART_AUTOSCROLL_MAX).optional(),
  layouts: z
    .object({
      compact: ChartViewportLayoutSchema.partial().optional(),
      wide: ChartViewportLayoutSchema.partial().optional(),
    })
    .optional(),
});

export type UpdateWorshipChartPreferencesInput = z.infer<
  typeof UpdateWorshipChartPreferencesSchema
>;

export const WorshipChartPreferencesResponseSchema = z.object({
  preferences: WorshipChartPreferencesSchema,
  hasStoredPreferences: z.boolean(),
});

export type WorshipChartPreferencesResponseDto = z.infer<
  typeof WorshipChartPreferencesResponseSchema
>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeIntInRange(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  const rounded = Math.round(value);
  return rounded >= min && rounded <= max ? rounded : undefined;
}

function normalizeColumns(value: unknown): ChartColumns | undefined {
  return value === 1 || value === 2 ? value : undefined;
}

function normalizeLayout(
  raw: unknown,
  fallback: ChartViewportLayout,
): { layout: ChartViewportLayout; hasValidField: boolean } {
  if (!isPlainObject(raw)) {
    return { layout: { ...fallback }, hasValidField: false };
  }
  const fontSize = normalizeIntInRange(raw.fontSize, CHART_FONT_SIZE_MIN, CHART_FONT_SIZE_MAX);
  const columns = normalizeColumns(raw.columns);
  return {
    layout: {
      fontSize: fontSize ?? fallback.fontSize,
      columns: columns ?? fallback.columns,
    },
    hasValidField: fontSize !== undefined || columns !== undefined,
  };
}

export function normalizeWorshipChartPreferences(raw: unknown): WorshipChartPreferencesResponseDto {
  const defaults = DEFAULT_WORSHIP_CHART_PREFERENCES;
  if (!isPlainObject(raw)) {
    return {
      preferences: {
        ...defaults,
        layouts: {
          compact: { ...defaults.layouts.compact },
          wide: { ...defaults.layouts.wide },
        },
      },
      hasStoredPreferences: false,
    };
  }

  const pdfColumns = normalizeColumns(raw.pdfColumns);
  const showTabs = typeof raw.showTabs === 'boolean' ? raw.showTabs : undefined;
  const accidental: AccidentalPreference | undefined =
    raw.accidental === 'sharp' || raw.accidental === 'flat' ? raw.accidental : undefined;
  const viewMode: ChordChartViewMode | undefined =
    raw.viewMode === 'full' || raw.viewMode === 'compact' || raw.viewMode === 'lyrics'
      ? raw.viewMode
      : undefined;
  const stageDark = typeof raw.stageDark === 'boolean' ? raw.stageDark : undefined;
  const autoScrollSpeed = normalizeIntInRange(
    raw.autoScrollSpeed,
    CHART_AUTOSCROLL_MIN,
    CHART_AUTOSCROLL_MAX,
  );

  const rawLayouts = isPlainObject(raw.layouts) ? raw.layouts : undefined;
  const compactResult = normalizeLayout(rawLayouts?.compact, defaults.layouts.compact);
  const wideResult = normalizeLayout(rawLayouts?.wide, defaults.layouts.wide);

  const hasStoredPreferences =
    pdfColumns !== undefined ||
    showTabs !== undefined ||
    accidental !== undefined ||
    viewMode !== undefined ||
    stageDark !== undefined ||
    autoScrollSpeed !== undefined ||
    compactResult.hasValidField ||
    wideResult.hasValidField;

  return {
    preferences: {
      pdfColumns: pdfColumns ?? defaults.pdfColumns,
      showTabs: showTabs ?? defaults.showTabs,
      accidental: accidental ?? defaults.accidental,
      viewMode: viewMode ?? defaults.viewMode,
      stageDark: stageDark ?? defaults.stageDark,
      autoScrollSpeed: autoScrollSpeed ?? defaults.autoScrollSpeed,
      layouts: {
        compact: compactResult.layout,
        wide: wideResult.layout,
      },
    },
    hasStoredPreferences,
  };
}

export function mergeWorshipChartPreferences(
  base: WorshipChartPreferences,
  patch: UpdateWorshipChartPreferencesInput,
): WorshipChartPreferences {
  return {
    pdfColumns: patch.pdfColumns ?? base.pdfColumns,
    showTabs: patch.showTabs ?? base.showTabs,
    accidental: patch.accidental ?? base.accidental,
    viewMode: patch.viewMode ?? base.viewMode,
    stageDark: patch.stageDark ?? base.stageDark,
    autoScrollSpeed: patch.autoScrollSpeed ?? base.autoScrollSpeed,
    layouts: {
      compact: {
        fontSize: patch.layouts?.compact?.fontSize ?? base.layouts.compact.fontSize,
        columns: patch.layouts?.compact?.columns ?? base.layouts.compact.columns,
      },
      wide: {
        fontSize: patch.layouts?.wide?.fontSize ?? base.layouts.wide.fontSize,
        columns: patch.layouts?.wide?.columns ?? base.layouts.wide.columns,
      },
    },
  };
}
