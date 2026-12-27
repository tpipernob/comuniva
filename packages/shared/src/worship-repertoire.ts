import { z } from 'zod';
import { WorshipScheduleStatusSchema } from './worship-scheduling';

export const RECENT_REPETITION_WINDOW_DAYS = 30;

export const MUSICAL_KEYS = [
  'C',
  'C#',
  'Db',
  'D',
  'D#',
  'Eb',
  'E',
  'F',
  'F#',
  'Gb',
  'G',
  'G#',
  'Ab',
  'A',
  'A#',
  'Bb',
  'B',
  'Cm',
  'C#m',
  'Dbm',
  'Dm',
  'D#m',
  'Ebm',
  'Em',
  'Fm',
  'F#m',
  'Gbm',
  'Gm',
  'G#m',
  'Abm',
  'Am',
  'A#m',
  'Bbm',
  'Bm',
] as const;

export type MusicalKey = (typeof MUSICAL_KEYS)[number];

export const MusicalKeySchema = z.enum(MUSICAL_KEYS, {
  errorMap: () => ({ message: 'Tom musical inválido.' }),
});

export const WorshipKeySuggestionSource = {
  MINISTER_MEMORY: 'MINISTER_MEMORY',
  SONG_DEFAULT: 'SONG_DEFAULT',
  FREQUENT_KEY: 'FREQUENT_KEY',
  NONE: 'NONE',
} as const;

export type WorshipKeySuggestionSource =
  (typeof WorshipKeySuggestionSource)[keyof typeof WorshipKeySuggestionSource];

export const WorshipKeySuggestionSourceSchema = z.enum([
  WorshipKeySuggestionSource.MINISTER_MEMORY,
  WorshipKeySuggestionSource.SONG_DEFAULT,
  WorshipKeySuggestionSource.FREQUENT_KEY,
  WorshipKeySuggestionSource.NONE,
]);

export const WorshipSongRepetitionDirection = {
  PAST: 'PAST',
  SAME_DAY: 'SAME_DAY',
  UPCOMING: 'UPCOMING',
} as const;

export type WorshipSongRepetitionDirection =
  (typeof WorshipSongRepetitionDirection)[keyof typeof WorshipSongRepetitionDirection];

export const WorshipSongRepetitionDirectionSchema = z.enum([
  WorshipSongRepetitionDirection.PAST,
  WorshipSongRepetitionDirection.SAME_DAY,
  WorshipSongRepetitionDirection.UPCOMING,
]);

export function slugifyWorshipTagName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

function optionalNullableTrimmedString(max: number, maxMessage: string) {
  return z.preprocess(emptyToNull, z.string().max(max, maxMessage).nullable().optional());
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

function optionalQuerySearch() {
  return z.preprocess(
    emptyToUndefined,
    z.string().max(120, 'O termo de busca deve ter no máximo 120 caracteres.').optional(),
  );
}

function optionalQueryInt(min: number, max: number, message: string) {
  return z.preprocess((value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (/^\d+$/.test(trimmed)) {
        return Number(trimmed);
      }
    }
    return value;
  }, z.number().int().min(min, message).max(max, message).optional());
}

function deduplicatePreservingOrder<T>(items: T[]): T[] {
  const seen = new Set<T>();
  const result: T[] = [];
  for (const item of items) {
    if (!seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

const tagNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome do tema deve ter pelo menos 2 caracteres.')
  .max(60, 'O nome do tema deve ter no máximo 60 caracteres.')
  .refine((value) => slugifyWorshipTagName(value).length > 0, {
    message: 'O nome do tema deve conter letras ou números.',
  });

export const RepertoireServiceIdParamSchema = z.object({
  serviceId: z.string().uuid('Identificador de culto inválido.'),
});

export type RepertoireServiceIdParam = z.infer<typeof RepertoireServiceIdParamSchema>;

export const RepertoireServiceItemParamSchema = z.object({
  serviceId: z.string().uuid('Identificador de culto inválido.'),
  itemId: z.string().uuid('Identificador do item do repertório inválido.'),
});

export type RepertoireServiceItemParam = z.infer<typeof RepertoireServiceItemParamSchema>;

export const CreateWorshipSongTagSchema = z.object({
  name: tagNameSchema,
});

export type CreateWorshipSongTagInput = z.infer<typeof CreateWorshipSongTagSchema>;

export const UpdateWorshipSongTagSchema = z.object({
  name: tagNameSchema,
});

export type UpdateWorshipSongTagInput = z.infer<typeof UpdateWorshipSongTagSchema>;

const frequentKeysInputSchema = z
  .array(MusicalKeySchema)
  .max(12, 'Selecione no máximo 12 tons frequentes.')
  .transform((keys) => deduplicatePreservingOrder(keys));

const tagIdsInputSchema = z
  .array(z.string().uuid('Identificador de tema inválido.'))
  .max(20, 'Selecione no máximo 20 temas por canção.')
  .transform((ids) => deduplicatePreservingOrder(ids));

export const CreateWorshipSongSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Informe o título da música.')
    .max(140, 'O título deve ter no máximo 140 caracteres.'),
  artist: optionalNullableTrimmedString(120, 'O artista deve ter no máximo 120 caracteres.'),
  openingLine: optionalNullableTrimmedString(
    240,
    'A primeira frase deve ter no máximo 240 caracteres.',
  ),
  defaultKey: z.preprocess(emptyToNull, MusicalKeySchema.nullable().optional()),
  frequentKeys: frequentKeysInputSchema.optional(),
  referenceUrl: optionalNullableHttpUrl(
    'O link de referência deve ter no máximo 2048 caracteres.',
    'Informe uma URL http:// ou https:// válida para a referência.',
  ),
  notes: optionalNullableTrimmedString(
    2000,
    'As observações da música devem ter no máximo 2.000 caracteres.',
  ),
  tagIds: tagIdsInputSchema.optional(),
});

export type CreateWorshipSongInput = z.infer<typeof CreateWorshipSongSchema>;

export const UpdateWorshipSongSchema = CreateWorshipSongSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type UpdateWorshipSongInput = z.infer<typeof UpdateWorshipSongSchema>;

export const ListWorshipSongsQuerySchema = z.object({
  search: optionalQuerySearch(),
  tagId: z.preprocess(
    emptyToUndefined,
    z.string().uuid('Identificador de tema inválido.').optional(),
  ),
  isActive: optionalQueryBoolean(),
});

export type ListWorshipSongsQuery = z.infer<typeof ListWorshipSongsQuerySchema>;

export const ListRepertoireServicesQuerySchema = z.object({
  year: optionalQueryInt(2020, 2100, 'Ano inválido.'),
  month: optionalQueryInt(1, 12, 'Mês inválido.'),
  includeFirstDetail: optionalQueryBoolean(),
});

export type ListRepertoireServicesQuery = z.infer<typeof ListRepertoireServicesQuerySchema>;

export const AddRepertoireItemSchema = z.object({
  songId: z.string().uuid('Selecione uma canção válida.'),
  musicalKey: z.preprocess(emptyToNull, MusicalKeySchema.nullable().optional()),
  ministerTeamMemberId: z.preprocess(
    emptyToNull,
    z.string().uuid('Identificador de ministro inválido.').nullable().optional(),
  ),
  notes: optionalNullableTrimmedString(
    300,
    'A observação do item deve ter no máximo 300 caracteres.',
  ),
});

export type AddRepertoireItemInput = z.infer<typeof AddRepertoireItemSchema>;

export const AddRepertoireItemsBatchSchema = z
  .object({
    items: z
      .array(AddRepertoireItemSchema)
      .min(1, 'Selecione ao menos uma música para adicionar.')
      .max(30, 'Você pode adicionar no máximo 30 músicas por vez.'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const item of value.items) {
      if (seen.has(item.songId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items'],
          message: 'Não é possível adicionar a mesma música mais de uma vez.',
        });
        break;
      }
      seen.add(item.songId);
    }
  });

export type AddRepertoireItemsBatchInput = z.infer<typeof AddRepertoireItemsBatchSchema>;

export const UpdateRepertoireItemSchema = z.object({
  musicalKey: z.preprocess(emptyToNull, MusicalKeySchema.nullable().optional()),
  ministerTeamMemberId: z.preprocess(
    emptyToNull,
    z.string().uuid('Identificador de ministro inválido.').nullable().optional(),
  ),
  notes: optionalNullableTrimmedString(
    300,
    'A observação do item deve ter no máximo 300 caracteres.',
  ),
});

export type UpdateRepertoireItemInput = z.infer<typeof UpdateRepertoireItemSchema>;

export const ReorderRepertoireItemsSchema = z
  .object({
    itemIds: z
      .array(z.string().uuid('Identificador de item inválido.'))
      .min(1, 'Informe a lista ordenada dos itens do repertório.'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const itemId of value.itemIds) {
      if (seen.has(itemId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['itemIds'],
          message: 'A lista de ordenação não pode conter itens duplicados.',
        });
        break;
      }
      seen.add(itemId);
    }
  });

export type ReorderRepertoireItemsInput = z.infer<typeof ReorderRepertoireItemsSchema>;

export const WorshipSongTagDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  songCount: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipSongTagDto = z.infer<typeof WorshipSongTagDtoSchema>;

export const WorshipSongTagsResponseSchema = z.object({
  data: z.array(WorshipSongTagDtoSchema),
});

export type WorshipSongTagsResponseDto = z.infer<typeof WorshipSongTagsResponseSchema>;

export const SeedDefaultWorshipTagsResponseSchema = z.object({
  createdCount: z.number().int(),
  data: z.array(WorshipSongTagDtoSchema),
});

export type SeedDefaultWorshipTagsResponseDto = z.infer<
  typeof SeedDefaultWorshipTagsResponseSchema
>;

export const DeleteWorshipTagResponseSchema = z.object({
  deletedTagId: z.string().uuid(),
});

export type DeleteWorshipTagResponseDto = z.infer<typeof DeleteWorshipTagResponseSchema>;

export const WorshipSongTagRefDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
});

export type WorshipSongTagRefDto = z.infer<typeof WorshipSongTagRefDtoSchema>;

export const WorshipSongMinisterKeyDtoSchema = z.object({
  id: z.string().uuid(),
  songId: z.string().uuid(),
  ministerTeamMemberId: z.string().uuid(),
  ministerName: z.string(),
  preferredKey: MusicalKeySchema,
  lastUsedServiceDate: z.string(),
});

export type WorshipSongMinisterKeyDto = z.infer<typeof WorshipSongMinisterKeyDtoSchema>;

export const WorshipSongDtoSchema = z.object({
  id: z.string().uuid(),
  churchId: z.string().uuid(),
  title: z.string(),
  artist: z.string().nullable(),
  openingLine: z.string().nullable(),
  defaultKey: MusicalKeySchema.nullable(),
  frequentKeys: z.array(MusicalKeySchema),
  referenceUrl: z.string().nullable(),
  lyrics: z.string().nullable(),
  notes: z.string().nullable(),
  isActive: z.boolean(),
  hasChordChart: z.boolean().default(false),
  chartOriginalKey: MusicalKeySchema.nullable().default(null),
  tags: z.array(WorshipSongTagRefDtoSchema),
  ministerKeys: z.array(WorshipSongMinisterKeyDtoSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorshipSongDto = z.infer<typeof WorshipSongDtoSchema>;

export const WorshipSongsResponseSchema = z.object({
  data: z.array(WorshipSongDtoSchema),
});

export type WorshipSongsResponseDto = z.infer<typeof WorshipSongsResponseSchema>;

export const WorshipSongRepetitionDtoSchema = z.object({
  songId: z.string().uuid(),
  serviceId: z.string().uuid(),
  serviceTitle: z.string(),
  serviceDate: z.string(),
  startTime: z.string(),
  daysDiff: z.number().int(),
  direction: WorshipSongRepetitionDirectionSchema,
  musicalKey: MusicalKeySchema.nullable(),
  ministerName: z.string().nullable(),
});

export type WorshipSongRepetitionDto = z.infer<typeof WorshipSongRepetitionDtoSchema>;

export const WorshipRepertoireMinisterDtoSchema = z.object({
  teamMemberId: z.string().uuid(),
  personId: z.string().uuid(),
  memberName: z.string(),
});

export type WorshipRepertoireMinisterDto = z.infer<typeof WorshipRepertoireMinisterDtoSchema>;

export const WorshipServiceRepertoireItemDtoSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().uuid(),
  songId: z.string().uuid(),
  position: z.number().int(),
  title: z.string(),
  artist: z.string().nullable(),
  openingLine: z.string().nullable(),
  musicalKey: MusicalKeySchema.nullable(),
  defaultKey: MusicalKeySchema.nullable(),
  frequentKeys: z.array(MusicalKeySchema),
  referenceUrl: z.string().nullable(),
  hasLyrics: z.boolean(),
  hasChordChart: z.boolean().default(false),
  chartOriginalKey: MusicalKeySchema.nullable().default(null),
  notes: z.string().nullable(),
  ministerTeamMemberId: z.string().uuid().nullable(),
  ministerName: z.string().nullable(),
  tags: z.array(WorshipSongTagRefDtoSchema),
  recentRepetitions: z.array(WorshipSongRepetitionDtoSchema),
});

export type WorshipServiceRepertoireItemDto = z.infer<typeof WorshipServiceRepertoireItemDtoSchema>;

export const WorshipServiceRepertoireSummaryDtoSchema = z.object({
  serviceId: z.string().uuid(),
  scheduleId: z.string().uuid(),
  year: z.number().int(),
  month: z.number().int(),
  scheduleStatus: WorshipScheduleStatusSchema,
  title: z.string(),
  serviceDate: z.string(),
  startTime: z.string(),
  notes: z.string().nullable(),
  ministers: z.array(WorshipRepertoireMinisterDtoSchema),
  canEdit: z.boolean(),
  itemCount: z.number().int(),
  songTitles: z.array(z.string()),
});

export type WorshipServiceRepertoireSummaryDto = z.infer<
  typeof WorshipServiceRepertoireSummaryDtoSchema
>;

export const WorshipServiceRepertoireDetailDtoSchema = z.object({
  serviceId: z.string().uuid(),
  scheduleId: z.string().uuid(),
  year: z.number().int(),
  month: z.number().int(),
  scheduleStatus: WorshipScheduleStatusSchema,
  title: z.string(),
  serviceDate: z.string(),
  startTime: z.string(),
  notes: z.string().nullable(),
  ministers: z.array(WorshipRepertoireMinisterDtoSchema),
  canEdit: z.boolean(),
  items: z.array(WorshipServiceRepertoireItemDtoSchema),
  songRepetitionsBySongId: z.record(z.string(), z.array(WorshipSongRepetitionDtoSchema)),
});

export type WorshipServiceRepertoireDetailDto = z.infer<
  typeof WorshipServiceRepertoireDetailDtoSchema
>;

export const WorshipServiceRepertoireListResponseSchema = z.object({
  data: z.array(WorshipServiceRepertoireSummaryDtoSchema),
  initialDetail: WorshipServiceRepertoireDetailDtoSchema.nullable().optional(),
});

export type WorshipServiceRepertoireListResponseDto = z.infer<
  typeof WorshipServiceRepertoireListResponseSchema
>;

export interface SuggestKeyInputSong {
  defaultKey: MusicalKey | null;
  frequentKeys: MusicalKey[];
  ministerKeys: Array<{ ministerTeamMemberId: string; preferredKey: MusicalKey }>;
}

export function suggestKeyForSongAndMinister(
  song: SuggestKeyInputSong,
  ministerTeamMemberId: string | null,
): { suggestedKey: MusicalKey | null; source: WorshipKeySuggestionSource } {
  if (ministerTeamMemberId) {
    const memorized = song.ministerKeys.find(
      (entry) => entry.ministerTeamMemberId === ministerTeamMemberId,
    );
    if (memorized) {
      return {
        suggestedKey: memorized.preferredKey,
        source: WorshipKeySuggestionSource.MINISTER_MEMORY,
      };
    }
  }

  if (song.defaultKey) {
    return {
      suggestedKey: song.defaultKey,
      source: WorshipKeySuggestionSource.SONG_DEFAULT,
    };
  }

  if (song.frequentKeys.length > 0) {
    return {
      suggestedKey: song.frequentKeys[0] ?? null,
      source: WorshipKeySuggestionSource.FREQUENT_KEY,
    };
  }

  return {
    suggestedKey: null,
    source: WorshipKeySuggestionSource.NONE,
  };
}

const REPERTOIRE_WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function formatRepertoireServiceDatePt(serviceDate: string): {
  weekday: string;
  dayMonth: string;
} {
  const [yearStr, monthStr, dayStr] = serviceDate.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekday = REPERTOIRE_WEEKDAY_SHORT_PT[utcDate.getUTCDay()] ?? '';
  return {
    weekday,
    dayMonth: `${dayStr}/${monthStr}`,
  };
}

const WHATSAPP_TRACKING_PARAMS = new Set([
  'si',
  'feature',
  'pp',
  'fbclid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
  'ref_url',
  'source',
  'nd',
  'pt',
  'dl_branch',
  'context',
  'start_radio',
]);

function stripTrackingParams(params: URLSearchParams): void {
  const keysToDelete: string[] = [];
  for (const key of params.keys()) {
    const lower = key.toLowerCase();
    if (WHATSAPP_TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) {
      keysToDelete.push(key);
    }
  }
  for (const key of keysToDelete) {
    params.delete(key);
  }
}

export function cleanReferenceUrlForWhatsApp(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '';
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return trimmed;
  }

  const hostname = parsed.hostname.toLowerCase();

  if (
    (hostname === 'youtube.com' ||
      hostname === 'www.youtube.com' ||
      hostname === 'm.youtube.com') &&
    parsed.pathname === '/watch'
  ) {
    const videoId = parsed.searchParams.get('v')?.trim();
    if (videoId) {
      const tParam = parsed.searchParams.get('t')?.trim();
      const shortUrl = `https://youtu.be/${encodeURIComponent(videoId)}`;
      return tParam ? `${shortUrl}?t=${encodeURIComponent(tParam)}` : shortUrl;
    }
  }

  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    const tParam = parsed.searchParams.get('t')?.trim();
    const cleanUrl = `https://youtu.be${parsed.pathname}`;
    return tParam ? `${cleanUrl}?t=${encodeURIComponent(tParam)}` : cleanUrl;
  }

  if (hostname === 'open.spotify.com') {
    parsed.pathname = parsed.pathname.replace(/^\/intl-[a-z-]+\//i, '/');
    stripTrackingParams(parsed.searchParams);
    return parsed.toString();
  }

  stripTrackingParams(parsed.searchParams);
  return parsed.toString();
}

export function formatRepertoireForWhatsApp(
  detail: WorshipServiceRepertoireDetailDto,
  appOrigin?: string,
): string {
  const { weekday, dayMonth } = formatRepertoireServiceDatePt(detail.serviceDate);
  const normalizedOrigin = appOrigin ? appOrigin.replace(/\/+$/, '') : null;
  const lines: string[] = [
    `🎶 *Repertório — ${detail.title} (${weekday}, ${dayMonth} às ${detail.startTime})*`,
  ];

  if (detail.ministers.length > 0) {
    lines.push(`Ministro(s): ${detail.ministers.map((m) => m.memberName).join(', ')}`);
  }

  const serviceNotes = detail.notes?.trim();
  if (serviceNotes) {
    lines.push(`_Obs. do culto: ${serviceNotes}_`);
  }

  const sortedItems = [...detail.items].sort((a, b) => a.position - b.position);
  if (sortedItems.length === 0) {
    lines.push('', '_Nenhuma música cadastrada ainda._');
    return lines.join('\n');
  }

  const songBlocks = sortedItems.map((item, index) => {
    const artistPart = item.artist ? ` — ${item.artist}` : '';
    const keyPart = item.musicalKey ? ` (Tom: ${item.musicalKey})` : '';
    const blockLines = [`${index + 1}. *${item.title}*${artistPart}${keyPart}`];

    const referenceUrl = item.referenceUrl?.trim();
    if (referenceUrl) {
      blockLines.push(`   🎧 ${cleanReferenceUrlForWhatsApp(referenceUrl)}`);
    }
    const itemNotes = item.notes?.trim();
    if (itemNotes) {
      blockLines.push(`   _Obs.: ${itemNotes}_`);
    }
    return blockLines.join('\n');
  });

  lines.push('', songBlocks.join('\n\n'));

  if (normalizedOrigin && sortedItems.some((item) => item.hasChordChart)) {
    lines.push(
      '',
      '📄 *Caderno de cifras:*',
      `${normalizedOrigin}/worship/repertoire/services/${detail.serviceId}/charts`,
    );
  }

  return lines.join('\n');
}
