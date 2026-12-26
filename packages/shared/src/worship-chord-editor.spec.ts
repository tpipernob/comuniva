import { describe, expect, it } from 'vitest';
import {
  ImportChordChartUrlSchema,
  MAX_CHART_REVISIONS,
  RestoreWorshipSongChartRevisionSchema,
  TimeSignatureSchema,
  UpsertWorshipSongChartSchema,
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
      expectedVersion: 1,
      changeSummary: '  Ajuste no refrão  ',
      syncLyrics: true,
      syncDefaultKey: false,
    });

    expect(parsed.sourceUrl).toBeNull();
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
});
