import { describe, expect, it } from 'vitest';
import {
  TABLATURE_MAX_COLUMNS,
  buildTablatureAsciiBlocks,
  createEmptyTablatureContent,
  formatTabCell,
  formatTablaturePartLabel,
  getTablatureStringCount,
  getTablatureStringLabels,
  isTuningAllowedForInstrument,
  parseAsciiTablature,
  remapTablatureContentForInstrument,
  serializeTablatureToAscii,
  transposeTablature,
  type TablatureContentV1,
} from './worship-tablature-engine';

describe('worship-tablature-engine', () => {
  describe('instrument presets and tunings', () => {
    it('returns expected string counts and labels for all 5 supported instruments', () => {
      expect(getTablatureStringCount('GUITAR_6')).toBe(6);
      expect(getTablatureStringCount('ACOUSTIC_GUITAR_6')).toBe(6);
      expect(getTablatureStringCount('BASS_4')).toBe(4);
      expect(getTablatureStringCount('BASS_5')).toBe(5);
      expect(getTablatureStringCount('UKULELE_4')).toBe(4);

      expect(getTablatureStringLabels('GUITAR_6', 'STANDARD')).toEqual([
        'e',
        'B',
        'G',
        'D',
        'A',
        'E',
      ]);
      expect(getTablatureStringLabels('GUITAR_6', 'DROP_D')).toEqual([
        'e',
        'B',
        'G',
        'D',
        'A',
        'D',
      ]);
      expect(getTablatureStringLabels('BASS_5', 'STANDARD')).toEqual(['G', 'D', 'A', 'E', 'B']);
      expect(getTablatureStringLabels('UKULELE_4', 'STANDARD')).toEqual(['A', 'E', 'C', 'G']);
    });

    it('enforces allowed tunings per instrument (Drop D disallowed for BASS_5 and UKULELE_4)', () => {
      expect(isTuningAllowedForInstrument('GUITAR_6', 'DROP_D')).toBe(true);
      expect(isTuningAllowedForInstrument('ACOUSTIC_GUITAR_6', 'DROP_D')).toBe(true);
      expect(isTuningAllowedForInstrument('BASS_4', 'DROP_D')).toBe(true);
      expect(isTuningAllowedForInstrument('BASS_5', 'DROP_D')).toBe(false);
      expect(isTuningAllowedForInstrument('UKULELE_4', 'DROP_D')).toBe(false);
      expect(isTuningAllowedForInstrument('BASS_5', 'HALF_STEP_DOWN')).toBe(true);
    });

    it('formats part labels and tab cells accurately', () => {
      expect(formatTablaturePartLabel('INTRO')).toBe('Introdução');
      expect(formatTablaturePartLabel('SOLO', 'Solo final')).toBe('Solo · Solo final');
      expect(formatTablaturePartLabel('CUSTOM', 'Tema principal')).toBe('Tema principal');

      expect(formatTabCell({ fret: 7 })).toBe('7');
      expect(formatTabCell({ fret: 9, technique: 'h' })).toBe('h9');
      expect(formatTabCell({ fret: 12, technique: 'b' })).toBe('12b');
      expect(formatTabCell({ fret: 10, technique: '~' })).toBe('10~');
      expect(formatTabCell({ fret: null, muted: true })).toBe('x');
    });
  });

  describe('transposeTablature', () => {
    const sampleRiff: TablatureContentV1 = {
      version: 1,
      columns: [
        {
          type: 'step',
          annotation: 'G',
          notes: {
            '0': { fret: 3 },
            '1': { fret: 0 },
          },
        },
        {
          type: 'step',
          notes: {
            '0': { fret: 5, technique: 'h' },
            '2': { fret: null, muted: true },
          },
        },
        { type: 'bar' },
        {
          type: 'step',
          annotation: '2x',
          notes: {
            '0': { fret: 7, technique: '~' },
          },
        },
      ],
    };

    it('shifts frets up while preserving techniques, muted notes, bars, and transposing chord annotations', () => {
      const result = transposeTablature(sampleRiff, {
        sourceKey: 'G',
        targetKey: 'A',
        accidental: 'sharp',
      });

      expect(result.keySemitones).toBe(2);
      expect(result.effectiveSemitones).toBe(2);
      expect(result.autoOctaveShift).toBe(0);
      expect(result.outOfRangeCount).toBe(0);

      const step0 = result.content.columns[0];
      expect(step0?.type).toBe('step');
      if (step0?.type === 'step') {
        expect(step0.annotation).toBe('A');
        expect(step0.notes['0']?.fret).toBe(5);
        expect(step0.notes['1']?.fret).toBe(2);
      }

      const step1 = result.content.columns[1];
      if (step1?.type === 'step') {
        expect(step1.notes['0']).toEqual({ fret: 7, technique: 'h' });
        expect(step1.notes['2']).toEqual({ fret: null, muted: true });
      }

      expect(result.content.columns[2]).toEqual({ type: 'bar' });

      const step3 = result.content.columns[3];
      if (step3?.type === 'step') {
        expect(step3.annotation).toBe('2x');
        expect(step3.notes['0']).toEqual({ fret: 9, technique: '~' });
      }
    });

    it('auto-shifts +12 frets when downward transposition would produce negative frets', () => {
      const result = transposeTablature(sampleRiff, {
        sourceKey: 'G',
        targetKey: 'F',
      });

      // G -> F is -2 semitones; fret 0 would become -2 -> auto shift +12 -> effective +10
      expect(result.keySemitones).toBe(-2);
      expect(result.autoOctaveShift).toBe(1);
      expect(result.effectiveSemitones).toBe(10);
      expect(result.outOfRangeCount).toBe(0);

      const step0 = result.content.columns[0];
      if (step0?.type === 'step') {
        expect(step0.notes['0']?.fret).toBe(13);
        expect(step0.notes['1']?.fret).toBe(10);
      }
    });

    it('auto-shifts -12 frets when upward transposition exceeds fret 24', () => {
      const highSolo: TablatureContentV1 = {
        version: 1,
        columns: [
          { type: 'step', notes: { '0': { fret: 17 } } },
          { type: 'step', notes: { '0': { fret: 22, technique: 'b' } } },
        ],
      };

      const result = transposeTablature(highSolo, {
        sourceKey: 'C',
        targetKey: 'E', // +4 -> 26 > 24 -> auto -12 -> effective -8 (9 and 14)
      });

      expect(result.autoOctaveShift).toBe(-1);
      expect(result.effectiveSemitones).toBe(-8);
      expect(result.outOfRangeCount).toBe(0);
      const step0 = result.content.columns[0];
      const step1 = result.content.columns[1];
      if (step0?.type === 'step' && step1?.type === 'step') {
        expect(step0.notes['0']?.fret).toBe(9);
        expect(step1.notes['0']?.fret).toBe(14);
      }
    });

    it('ignores capo by default and applies capo only when applyCapo is true', () => {
      const withoutCapo = transposeTablature(sampleRiff, {
        sourceKey: 'G',
        targetKey: 'A',
        capo: 2,
        applyCapo: false,
      });
      expect(withoutCapo.effectiveSemitones).toBe(2);

      const withCapo = transposeTablature(sampleRiff, {
        sourceKey: 'G',
        targetKey: 'A',
        capo: 2,
        applyCapo: true,
      });
      expect(withCapo.effectiveSemitones).toBe(0);
    });

    it('supports manual octave offset and reports outOfRangeCells for extreme >12-fret spans', () => {
      const wideSpan: TablatureContentV1 = {
        version: 1,
        columns: [
          { type: 'step', notes: { '0': { fret: 0 } } },
          { type: 'step', notes: { '0': { fret: 16 } } },
        ],
      };

      const shifted = transposeTablature(wideSpan, {
        sourceKey: 'G',
        targetKey: 'F', // -2 -> -2 and 14; +12 -> 10 and 26 (still 1 error)
      });
      expect(shifted.outOfRangeCount).toBe(1);
      expect(shifted.outOfRangeCells).toHaveLength(1);
    });
  });

  describe('parseAsciiTablature and serializeTablatureToAscii', () => {
    it('parses multi-system Cifra Club ASCII tablature with 2-digit frets, techniques, chords, and bars', () => {
      const ascii = `
e|---5h7---7p5---5/7---|--12~--14b--|
B|---5-----------5-----|--12--------|
G|---------------------|------------|
D|---------------------|-----x------|
A|---------------------|------------|
E|---------------------|------------|

e|--10---12---|
B|--10---12---|
G|------------|
D|------------|
A|------------|
E|------------|
      `;

      const parsed = parseAsciiTablature(ascii, 'GUITAR_6');
      expect(parsed.detectedStrings).toBe(6);
      expect(parsed.warnings).toEqual([]);

      const steps = parsed.content.columns.filter((c) => c.type === 'step');
      const bars = parsed.content.columns.filter((c) => c.type === 'bar');
      expect(bars.length).toBeGreaterThanOrEqual(2);
      expect(steps[0]?.type === 'step' && steps[0].notes['0']?.fret).toBe(5);
      expect(steps[0]?.type === 'step' && steps[0].notes['1']?.fret).toBe(5);
      expect(steps[1]?.type === 'step' && steps[1].notes['0']).toEqual({
        fret: 7,
        muted: false,
        technique: 'h',
      });
      expect(steps[3]?.type === 'step' && steps[3].notes['0']).toEqual({
        fret: 5,
        muted: false,
        technique: 'p',
      });
      expect(steps[5]?.type === 'step' && steps[5].notes['0']).toEqual({
        fret: 7,
        muted: false,
        technique: '/',
      });
      expect(steps[6]?.type === 'step' && steps[6].notes['0']).toEqual({
        fret: 12,
        muted: false,
        technique: '~',
      });
      expect(steps[7]?.type === 'step' && steps[7].notes['3']).toEqual({
        fret: null,
        muted: true,
        technique: null,
      });
      expect(steps[8]?.type === 'step' && steps[8].notes['0']).toEqual({
        fret: 14,
        muted: false,
        technique: 'b',
      });
    });

    it('warns gracefully when pasted string count does not match instrument', () => {
      const guitarTab = `
e|--5--7--|
B|--5--7--|
G|--------|
D|--------|
A|--------|
E|--------|
      `;

      const parsed = parseAsciiTablature(guitarTab, 'BASS_4');
      expect(parsed.detectedStrings).toBe(6);
      expect(parsed.warnings[0]).toContain('6 cordas');
      expect(parsed.warnings[0]).toContain('4');
    });

    it('serializes tablature to aligned ASCII and wraps cleanly at barlines', () => {
      const starter = createEmptyTablatureContent(8, 4);
      const step0 = starter.columns[0];
      if (step0?.type === 'step') {
        step0.annotation = 'G';
        step0.notes['0'] = { fret: 12, technique: '~' };
      }

      const blocks = buildTablatureAsciiBlocks(
        starter,
        getTablatureStringLabels('BASS_4', 'STANDARD'),
        { maxColumnsPerLine: 5 },
      );
      expect(blocks).toHaveLength(2);
      expect(blocks[0]?.annotationLine).toContain('G');
      expect(blocks[0]?.stringLines[0]).toContain('12~');

      const ascii = serializeTablatureToAscii(
        starter,
        getTablatureStringLabels('BASS_4', 'STANDARD'),
      );
      expect(ascii).toContain('G|-12~-');
      expect(ascii).toContain('|');
    });

    it('remaps notes when switching to an instrument with fewer strings', () => {
      const content: TablatureContentV1 = {
        version: 1,
        columns: [
          {
            type: 'step',
            notes: {
              '0': { fret: 5 },
              '4': { fret: 7 },
              '5': { fret: 3 },
            },
          },
        ],
      };

      const remapped = remapTablatureContentForInstrument(content, 4);
      expect(remapped.droppedNotesCount).toBe(2);
      const first = remapped.content.columns[0];
      expect(first?.type === 'step' ? Object.keys(first.notes) : []).toEqual(['0']);
    });

    it('truncates gracefully at TABLATURE_MAX_COLUMNS with a warning', () => {
      const manyNotes = '0-'.repeat(TABLATURE_MAX_COLUMNS + 20);
      const ascii = `e|-${manyNotes}|\nB|-${manyNotes}|`;
      const parsed = parseAsciiTablature(ascii, 'BASS_4');
      expect(parsed.content.columns.length).toBeLessThanOrEqual(TABLATURE_MAX_COLUMNS);
      expect(parsed.warnings.some((w) => w.includes(String(TABLATURE_MAX_COLUMNS)))).toBe(true);
    });
  });
});
