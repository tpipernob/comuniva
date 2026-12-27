import { describe, expect, it } from 'vitest';
import {
  AddRepertoireItemSchema,
  AddRepertoireItemsBatchSchema,
  CreateWorshipSongSchema,
  CreateWorshipSongTagSchema,
  ListRepertoireServicesQuerySchema,
  ListWorshipSongsQuerySchema,
  MUSICAL_KEYS,
  MusicalKeySchema,
  ReorderRepertoireItemsSchema,
  UpdateWorshipSongSchema,
  WorshipKeySuggestionSource,
  WorshipScheduleStatus,
  cleanReferenceUrlForWhatsApp,
  formatRepertoireForWhatsApp,
  slugifyWorshipTagName,
  suggestKeyForSongAndMinister,
  type WorshipServiceRepertoireDetailDto,
} from './index';

const SERVICE_ID = '550e8400-e29b-41d4-a716-446655440001';
const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440002';
const SONG_ID_1 = '550e8400-e29b-41d4-a716-446655440010';
const SONG_ID_2 = '550e8400-e29b-41d4-a716-446655440011';
const ITEM_ID_1 = '550e8400-e29b-41d4-a716-446655440020';
const ITEM_ID_2 = '550e8400-e29b-41d4-a716-446655440021';
const MINISTER_ID_1 = '550e8400-e29b-41d4-a716-446655440030';
const MINISTER_ID_2 = '550e8400-e29b-41d4-a716-446655440031';
const PERSON_ID_1 = '550e8400-e29b-41d4-a716-446655440040';
const TAG_ID_1 = '550e8400-e29b-41d4-a716-446655440050';

describe('worship-repertoire shared contracts', () => {
  it('supports all 34 musical keys and rejects invalid key strings', () => {
    expect(MUSICAL_KEYS).toHaveLength(34);
    expect(MusicalKeySchema.safeParse('C#m').success).toBe(true);
    expect(MusicalKeySchema.safeParse('Bb').success).toBe(true);
    expect(MusicalKeySchema.safeParse('H').success).toBe(false);
    expect(MusicalKeySchema.safeParse('G7sus4').success).toBe(false);
  });

  it('slugifies pt-BR worship tag names accurately', () => {
    expect(slugifyWorshipTagName('Adoração / Lenta')).toBe('adoracao-lenta');
    expect(slugifyWorshipTagName('Celebração')).toBe('celebracao');
    expect(slugifyWorshipTagName('Santa Ceia')).toBe('santa-ceia');
    expect(slugifyWorshipTagName('Morte de Cristo')).toBe('morte-de-cristo');
    expect(CreateWorshipSongTagSchema.safeParse({ name: '   !!!   ' }).success).toBe(false);
    const tooShort = CreateWorshipSongTagSchema.safeParse({ name: 'a' });
    expect(tooShort.success).toBe(false);
    if (!tooShort.success) {
      expect(tooShort.error.issues[0]?.message).toBe(
        'O nome do tema deve ter pelo menos 2 caracteres.',
      );
    }
  });

  it('validates CreateWorshipSongSchema including openingLine, http(s) URLs and deduplication', () => {
    const parsed = CreateWorshipSongSchema.parse({
      title: '  Quão Grande É o Meu Deus  ',
      artist: '  ',
      openingLine: '  Com esplendor de um Rei, vestido em majestade  ',
      defaultKey: 'A',
      frequentKeys: ['A', 'G', 'A', 'F#m'],
      referenceUrl: 'http://youtube.com/watch?v=123',
      notes: '  ',
      tagIds: [TAG_ID_1, TAG_ID_1],
    });

    expect(parsed.title).toBe('Quão Grande É o Meu Deus');
    expect(parsed.artist).toBeNull();
    expect(parsed.openingLine).toBe('Com esplendor de um Rei, vestido em majestade');
    expect(parsed.frequentKeys).toEqual(['A', 'G', 'F#m']);
    expect(parsed.notes).toBeNull();
    expect(parsed.tagIds).toEqual([TAG_ID_1]);

    expect(
      CreateWorshipSongSchema.safeParse({
        title: 'Música Teste',
        referenceUrl: 'ftp://files.local/audio.mp3',
      }).success,
    ).toBe(false);

    expect(
      CreateWorshipSongSchema.safeParse({
        title: 'Música Teste',
        openingLine: 'x'.repeat(241),
      }).success,
    ).toBe(false);

    expect(
      UpdateWorshipSongSchema.parse({
        openingLine: '',
        isActive: false,
      }),
    ).toEqual({
      openingLine: null,
      isActive: false,
    });
  });

  it('parses query booleans and integers explicitly without coercion pitfalls', () => {
    expect(ListWorshipSongsQuerySchema.parse({ isActive: 'false', search: ' rei ' })).toEqual({
      isActive: false,
      search: 'rei',
    });
    expect(ListWorshipSongsQuerySchema.parse({ isActive: 'true' })).toEqual({
      isActive: true,
    });
    expect(ListWorshipSongsQuerySchema.safeParse({ isActive: '1' }).success).toBe(false);

    expect(ListRepertoireServicesQuerySchema.parse({ year: '2026', month: '5' })).toEqual({
      year: 2026,
      month: 5,
    });
    expect(ListRepertoireServicesQuerySchema.safeParse({ month: '13' }).success).toBe(false);
  });

  it('validates AddRepertoireItemSchema and rejects duplicate itemIds in ReorderRepertoireItemsSchema', () => {
    expect(
      AddRepertoireItemSchema.parse({
        songId: SONG_ID_1,
        musicalKey: '',
        ministerTeamMemberId: '',
        notes: '  Começar só piano  ',
      }),
    ).toEqual({
      songId: SONG_ID_1,
      musicalKey: null,
      ministerTeamMemberId: null,
      notes: 'Começar só piano',
    });

    expect(
      ReorderRepertoireItemsSchema.safeParse({
        itemIds: [ITEM_ID_1, ITEM_ID_2],
      }).success,
    ).toBe(true);

    expect(
      ReorderRepertoireItemsSchema.safeParse({
        itemIds: [ITEM_ID_1, ITEM_ID_1],
      }).success,
    ).toBe(false);

    expect(
      ReorderRepertoireItemsSchema.safeParse({
        itemIds: [],
      }).success,
    ).toBe(false);
  });

  it('validates AddRepertoireItemsBatchSchema with normalization, duplicates, empty list and max 30 cap', () => {
    expect(
      AddRepertoireItemsBatchSchema.parse({
        items: [
          {
            songId: SONG_ID_1,
            musicalKey: 'G',
            ministerTeamMemberId: MINISTER_ID_1,
            notes: '  Abertura  ',
          },
          {
            songId: SONG_ID_2,
            musicalKey: '',
            ministerTeamMemberId: '',
            notes: '  ',
          },
        ],
      }),
    ).toEqual({
      items: [
        {
          songId: SONG_ID_1,
          musicalKey: 'G',
          ministerTeamMemberId: MINISTER_ID_1,
          notes: 'Abertura',
        },
        {
          songId: SONG_ID_2,
          musicalKey: null,
          ministerTeamMemberId: null,
          notes: null,
        },
      ],
    });

    expect(AddRepertoireItemsBatchSchema.safeParse({ items: [] }).success).toBe(false);

    expect(
      AddRepertoireItemsBatchSchema.safeParse({
        items: [{ songId: SONG_ID_1 }, { songId: SONG_ID_1 }],
      }).success,
    ).toBe(false);

    const tooManyItems = Array.from({ length: 31 }, (_, index) => ({
      songId: `550e8400-e29b-41d4-a716-44665544${String(index + 1000)}`,
    }));
    expect(AddRepertoireItemsBatchSchema.safeParse({ items: tooManyItems }).success).toBe(false);
  });

  it('suggests keys in deterministic priority: MINISTER_MEMORY -> SONG_DEFAULT -> FREQUENT_KEY -> NONE', () => {
    const song = {
      defaultKey: 'G' as const,
      frequentKeys: ['A', 'Bb'] as Array<'A' | 'Bb'>,
      ministerKeys: [{ ministerTeamMemberId: MINISTER_ID_1, preferredKey: 'E' as const }],
    };

    expect(suggestKeyForSongAndMinister(song, MINISTER_ID_1)).toEqual({
      suggestedKey: 'E',
      source: WorshipKeySuggestionSource.MINISTER_MEMORY,
    });

    expect(suggestKeyForSongAndMinister(song, MINISTER_ID_2)).toEqual({
      suggestedKey: 'G',
      source: WorshipKeySuggestionSource.SONG_DEFAULT,
    });

    expect(
      suggestKeyForSongAndMinister(
        { defaultKey: null, frequentKeys: ['A', 'Bb'], ministerKeys: [] },
        MINISTER_ID_2,
      ),
    ).toEqual({
      suggestedKey: 'A',
      source: WorshipKeySuggestionSource.FREQUENT_KEY,
    });

    expect(
      suggestKeyForSongAndMinister({ defaultKey: null, frequentKeys: [], ministerKeys: [] }, null),
    ).toEqual({
      suggestedKey: null,
      source: WorshipKeySuggestionSource.NONE,
    });
  });

  it('cleans and shortens reference URLs for WhatsApp', () => {
    expect(
      cleanReferenceUrlForWhatsApp(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123&feature=shared',
      ),
    ).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(
      cleanReferenceUrlForWhatsApp(
        'https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=RD123&start_radio=1&t=45s',
      ),
    ).toBe('https://youtu.be/dQw4w9WgXcQ?t=45s');
    expect(cleanReferenceUrlForWhatsApp('https://youtu.be/dQw4w9WgXcQ?si=xyz999&t=30')).toBe(
      'https://youtu.be/dQw4w9WgXcQ?t=30',
    );
    expect(
      cleanReferenceUrlForWhatsApp('https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=xyz999'),
    ).toBe('https://music.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(
      cleanReferenceUrlForWhatsApp(
        'https://open.spotify.com/intl-pt/track/4cOdK2wGLETKBW3PvgPWqT?si=abcdef&utm_source=copy-link',
      ),
    ).toBe('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
    expect(
      cleanReferenceUrlForWhatsApp('https://example.com/song?id=42&utm_medium=social&fbclid=999'),
    ).toBe('https://example.com/song?id=42');
    expect(cleanReferenceUrlForWhatsApp('  not-a-valid-url  ')).toBe('not-a-valid-url');
    expect(cleanReferenceUrlForWhatsApp('   ')).toBe('');
  });

  it('formats service repertoire for WhatsApp without including full lyrics or per-song chart links', () => {
    const detail: WorshipServiceRepertoireDetailDto = {
      serviceId: SERVICE_ID,
      scheduleId: SCHEDULE_ID,
      year: 2026,
      month: 5,
      scheduleStatus: WorshipScheduleStatus.PUBLISHED,
      title: 'Culto Domingo Noite',
      serviceDate: '2026-05-03',
      startTime: '19:00',
      notes: 'Santa Ceia',
      ministers: [
        {
          teamMemberId: MINISTER_ID_1,
          personId: PERSON_ID_1,
          memberName: 'Ana Paula',
        },
      ],
      canEdit: true,
      songRepetitionsBySongId: {},
      items: [
        {
          id: ITEM_ID_2,
          serviceId: SERVICE_ID,
          songId: SONG_ID_2,
          position: 2,
          title: 'Santo Pra Sempre',
          artist: null,
          openingLine: 'As muitas gerações rendidas...',
          musicalKey: null,
          defaultKey: 'G',
          frequentKeys: ['G'],
          referenceUrl: 'https://www.youtube.com/watch?v=abc&si=track123',
          hasLyrics: true,
          hasChordChart: false,
          chartOriginalKey: null,
          notes: null,
          ministerTeamMemberId: MINISTER_ID_1,
          ministerName: 'Ana Paula',
          tags: [],
          recentRepetitions: [],
        },
        {
          id: ITEM_ID_1,
          serviceId: SERVICE_ID,
          songId: SONG_ID_1,
          position: 1,
          title: 'A Casa É Sua',
          artist: 'Casa Worship',
          openingLine: 'Você é bem-vindo aqui...',
          musicalKey: 'G',
          defaultKey: 'G',
          frequentKeys: ['G', 'A'],
          referenceUrl: 'https://www.youtube.com/watch?v=xyz&feature=shared',
          hasLyrics: true,
          hasChordChart: true,
          chartOriginalKey: 'G',
          notes: 'Começar só voz e teclado',
          ministerTeamMemberId: MINISTER_ID_1,
          ministerName: 'Ana Paula',
          tags: [],
          recentRepetitions: [],
        },
      ],
    };

    const output = formatRepertoireForWhatsApp(detail, 'https://comuniva.app/');
    expect(output).toBe(
      [
        '🎶 *Repertório — Culto Domingo Noite (Dom, 03/05 às 19:00)*',
        'Ministro(s): Ana Paula',
        '_Obs. do culto: Santa Ceia_',
        '',
        '1. *A Casa É Sua* — Casa Worship (Tom: G)',
        '   🎧 https://youtu.be/xyz',
        '   _Obs.: Começar só voz e teclado_',
        '',
        '2. *Santo Pra Sempre*',
        '   🎧 https://youtu.be/abc',
        '',
        '📄 *Caderno de cifras:*',
        `https://comuniva.app/worship/repertoire/services/${SERVICE_ID}/charts`,
      ].join('\n'),
    );
    expect(output).not.toContain('/songs/');
    expect(output).not.toContain('LETRA COMPLETA');

    const noChartsOutput = formatRepertoireForWhatsApp(
      {
        ...detail,
        items: detail.items.map((item) => ({ ...item, hasChordChart: false })),
      },
      'https://comuniva.app/',
    );
    expect(noChartsOutput).not.toContain('Caderno de cifras');

    const emptyOutput = formatRepertoireForWhatsApp({
      ...detail,
      ministers: [],
      notes: null,
      items: [],
    });
    expect(emptyOutput).toContain('_Nenhuma música cadastrada ainda._');
    expect(emptyOutput).not.toContain('Caderno de cifras');
  });
});
