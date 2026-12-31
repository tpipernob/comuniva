import { describe, expect, it } from 'vitest';
import {
  CHART_CUSTOMIZATION_MAX_LINES_PER_SECTION,
  CHART_CUSTOMIZATION_MAX_NOTE_LENGTH,
  CHART_CUSTOMIZATION_MAX_SECTIONS,
  ChartCustomizationConfigSchema,
  CreateWorshipSongTablatureSchema,
  DEFAULT_WORSHIP_CHART_PREFERENCES,
  ImportChordChartUrlSchema,
  MAX_CHART_REVISIONS,
  MAX_TABLATURES_PER_SONG,
  ReorderWorshipSongTablaturesSchema,
  RestoreWorshipSongChartRevisionSchema,
  TimeSignatureSchema,
  UpdateWorshipChartPreferencesSchema,
  UpsertWorshipSongChartCustomizationSchema,
  UpsertWorshipSongChartSchema,
  WorshipServiceChartItemDtoSchema,
  WorshipSongChartDetailResponseSchema,
  mergeWorshipChartPreferences,
  normalizeWorshipChartPreferences,
} from './worship-chord-editor';

describe('worship-chord-editor schemas', () => {
  it('exposes expected revision cap', () => {
    expect(MAX_CHART_REVISIONS).toBe(10);
  });

  it('validates UpsertWorshipSongChartSchema fields and normalizes empty strings', () => {
    const parsed = UpsertWorshipSongChartSchema.parse({
      contentChordPro: '[G]Santo [D]é o Senhor',
      originalKey: 'G',
      bpm: 74,
      timeSignature: '4/4',
      capo: 2,
      sourceUrl: '',
      referenceUrl: 'https://youtube.com/watch?v=abc',
      expectedVersion: 1,
      changeSummary: '  Ajuste no refrão  ',
      syncDefaultKey: false,
    });

    expect(parsed.sourceUrl).toBeNull();
    expect(parsed.referenceUrl).toBe('https://youtube.com/watch?v=abc');
    expect(parsed.changeSummary).toBe('Ajuste no refrão');
    expect(parsed.capo).toBe(2);
    expect(parsed.bpm).toBe(74);
  });

  it('rejects out-of-range bpm, capo, and invalid time signatures', () => {
    expect(
      UpsertWorshipSongChartSchema.safeParse({
        contentChordPro: '[C]Teste',
        bpm: 20,
      }).success,
    ).toBe(false);

    expect(
      UpsertWorshipSongChartSchema.safeParse({
        contentChordPro: '[C]Teste',
        bpm: 320,
      }).success,
    ).toBe(false);

    expect(
      UpsertWorshipSongChartSchema.safeParse({
        contentChordPro: '[C]Teste',
        capo: 13,
      }).success,
    ).toBe(false);

    expect(TimeSignatureSchema.safeParse('6/8').success).toBe(true);
    expect(TimeSignatureSchema.safeParse('invalid').success).toBe(false);
  });

  it('validates URL import protocol', () => {
    expect(
      ImportChordChartUrlSchema.safeParse({ url: 'https://www.cifraclub.com.br/artista/musica/' })
        .success,
    ).toBe(true);
    expect(ImportChordChartUrlSchema.safeParse({ url: 'file:///etc/passwd' }).success).toBe(false);
    expect(ImportChordChartUrlSchema.safeParse({ url: 'javascript:alert(1)' }).success).toBe(false);
  });

  it('validates RestoreWorshipSongChartRevisionSchema', () => {
    expect(RestoreWorshipSongChartRevisionSchema.safeParse({ expectedVersion: 3 }).success).toBe(
      true,
    );
    expect(RestoreWorshipSongChartRevisionSchema.safeParse({ expectedVersion: 0 }).success).toBe(
      false,
    );
  });

  it('validates ChartCustomizationConfigSchema limits and defaults', () => {
    const parsed = UpsertWorshipSongChartCustomizationSchema.parse({
      config: {
        sectionOrder: ['refrao#1'],
        sections: {
          'refrao#1': {
            highlight: 'emerald',
            note: '  Entrar bateria  ',
            lines: {
              'santo#1': { hidden: true },
            },
          },
        },
      },
    });
    expect(parsed.config.sections['refrao#1']?.note).toBe('Entrar bateria');

    const emptyParsed = ChartCustomizationConfigSchema.parse({});
    expect(emptyParsed).toEqual({ sectionOrder: [], sections: {} });

    expect(
      ChartCustomizationConfigSchema.safeParse({
        sectionOrder: [],
        sections: {
          'a#1': { note: 'x'.repeat(CHART_CUSTOMIZATION_MAX_NOTE_LENGTH + 1) },
        },
      }).success,
    ).toBe(false);

    const tooManySections = Object.fromEntries(
      Array.from({ length: CHART_CUSTOMIZATION_MAX_SECTIONS + 1 }, (_, i) => [`s#${i}`, {}]),
    );
    expect(
      ChartCustomizationConfigSchema.safeParse({ sectionOrder: [], sections: tooManySections })
        .success,
    ).toBe(false);

    const tooManyLines = Object.fromEntries(
      Array.from({ length: CHART_CUSTOMIZATION_MAX_LINES_PER_SECTION + 1 }, (_, i) => [
        `l#${i}`,
        { hidden: true },
      ]),
    );
    expect(
      ChartCustomizationConfigSchema.safeParse({
        sectionOrder: [],
        sections: { 'a#1': { lines: tooManyLines } },
      }).success,
    ).toBe(false);
  });

  it('defaults customization to null for backwards compatibility in response schemas', () => {
    const detail = WorshipSongChartDetailResponseSchema.parse({
      song: {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Teste',
        artist: null,
        defaultKey: 'G',
        frequentKeys: ['G'],
        referenceUrl: null,
      },
      chart: null,
    });
    expect(detail.customization).toBeNull();
    expect(detail.tablatures).toEqual([]);

    const serviceItem = WorshipServiceChartItemDtoSchema.parse({
      itemId: '22222222-2222-4222-8222-222222222222',
      songId: '11111111-1111-4111-8111-111111111111',
      position: 1,
      title: 'Teste',
      artist: null,
      musicalKey: 'G',
      notes: null,
      chart: null,
    });
    expect(serviceItem.customization).toBeNull();
    expect(serviceItem.referenceUrl).toBeNull();
    expect(serviceItem.tablatures).toEqual([]);
  });

  it('validates CreateWorshipSongTablatureSchema and ReorderWorshipSongTablaturesSchema', () => {
    expect(MAX_TABLATURES_PER_SONG).toBe(20);

    const parsed = CreateWorshipSongTablatureSchema.parse({
      instrument: 'GUITAR_6',
      tuning: 'DROP_D',
      part: 'SOLO',
      partLabel: '  Solo final  ',
      baseKey: 'G',
      notes: '  Delay pontuado  ',
      content: {
        version: 1,
        columns: [
          { type: 'step', notes: { '0': { fret: 12, technique: '~' } } },
          { type: 'bar' },
          { type: 'step', notes: { '5': { fret: null, muted: true } } },
        ],
      },
    });
    expect(parsed.partLabel).toBe('Solo final');
    expect(parsed.notes).toBe('Delay pontuado');

    // Disallows DROP_D on BASS_5
    expect(
      CreateWorshipSongTablatureSchema.safeParse({
        instrument: 'BASS_5',
        tuning: 'DROP_D',
        part: 'INTRO',
        content: { version: 1, columns: [{ type: 'step', notes: { '0': { fret: 5 } } }] },
      }).success,
    ).toBe(false);

    // Requires partLabel when part is CUSTOM
    expect(
      CreateWorshipSongTablatureSchema.safeParse({
        instrument: 'BASS_4',
        tuning: 'STANDARD',
        part: 'CUSTOM',
        partLabel: '   ',
        content: { version: 1, columns: [{ type: 'step', notes: { '0': { fret: 5 } } }] },
      }).success,
    ).toBe(false);

    // Rejects string index out of bounds for BASS_4 (valid 0..3)
    expect(
      CreateWorshipSongTablatureSchema.safeParse({
        instrument: 'BASS_4',
        tuning: 'STANDARD',
        part: 'RIFF',
        content: { version: 1, columns: [{ type: 'step', notes: { '4': { fret: 5 } } }] },
      }).success,
    ).toBe(false);

    // Rejects duplicate ids on reorder
    expect(
      ReorderWorshipSongTablaturesSchema.safeParse({
        tablatureIds: [
          '11111111-1111-4111-8111-111111111111',
          '11111111-1111-4111-8111-111111111111',
        ],
      }).success,
    ).toBe(false);
  });

  it('normalizes worship chart preferences defensively and reports hasStoredPreferences', () => {
    expect(normalizeWorshipChartPreferences(undefined)).toEqual({
      preferences: DEFAULT_WORSHIP_CHART_PREFERENCES,
      hasStoredPreferences: false,
    });

    expect(normalizeWorshipChartPreferences({ fontSize: 999, unknownKey: true })).toEqual({
      preferences: DEFAULT_WORSHIP_CHART_PREFERENCES,
      hasStoredPreferences: false,
    });

    expect(
      normalizeWorshipChartPreferences({
        accidental: 'flat',
        viewMode: 'compact',
        autoScrollSpeed: 6,
        layouts: {
          compact: { fontSize: 18, columns: 1 },
          wide: { fontSize: 999, columns: 2 },
        },
      }),
    ).toEqual({
      preferences: {
        ...DEFAULT_WORSHIP_CHART_PREFERENCES,
        accidental: 'flat',
        viewMode: 'compact',
        autoScrollSpeed: 6,
        layouts: {
          compact: { fontSize: 18, columns: 1 },
          wide: { fontSize: DEFAULT_WORSHIP_CHART_PREFERENCES.layouts.wide.fontSize, columns: 2 },
        },
      },
      hasStoredPreferences: true,
    });
  });

  it('merges partial chart preference patches without clobbering sibling viewport layout', () => {
    const first = mergeWorshipChartPreferences(DEFAULT_WORSHIP_CHART_PREFERENCES, {
      accidental: 'flat',
      layouts: {
        wide: { fontSize: 14, columns: 2 },
      },
    });

    const second = mergeWorshipChartPreferences(first, {
      layouts: {
        compact: { fontSize: 19 },
      },
    });

    expect(second).toEqual({
      ...DEFAULT_WORSHIP_CHART_PREFERENCES,
      accidental: 'flat',
      layouts: {
        compact: { fontSize: 19, columns: 1 },
        wide: { fontSize: 14, columns: 2 },
      },
    });

    expect(
      UpdateWorshipChartPreferencesSchema.safeParse({
        autoScrollSpeed: 11,
      }).success,
    ).toBe(false);
    expect(
      UpdateWorshipChartPreferencesSchema.safeParse({
        layouts: { compact: { fontSize: 10 } },
      }).success,
    ).toBe(false);
  });
});
