import { z } from 'zod';
import {
  type ChartCustomizationConfig,
  type ChartHighlightColor,
  type ChartLineCustomization,
  type ChartSectionCustomization,
} from './worship-chord-engine';
import { WorshipScheduleStatusSchema } from './worship-scheduling';
import { MusicalKeySchema, WorshipRepertoireMinisterDtoSchema } from './worship-repertoire';

export const MAX_CHART_REVISIONS = 10;
export const CHART_BPM_MIN = 30;
export const CHART_BPM_MAX = 300;
export const CHART_CAPO_MIN = 0;
export const CHART_CAPO_MAX = 12;
export const CHART_MAX_CONTENT_LENGTH = 50_000;
export const CHART_CUSTOMIZATION_MAX_SECTIONS = 100;
export const CHART_CUSTOMIZATION_MAX_LINES_PER_SECTION = 100;
export const CHART_CUSTOMIZATION_MAX_NOTE_LENGTH = 160;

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
