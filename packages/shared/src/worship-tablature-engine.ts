import {
  getSemitoneDistance,
  isChordToken,
  transposeChordSymbol,
  type AccidentalPreference,
} from './worship-chord-engine';

export const WORSHIP_TABLATURE_INSTRUMENTS = [
  'GUITAR_6',
  'ACOUSTIC_GUITAR_6',
  'BASS_4',
  'BASS_5',
  'UKULELE_4',
] as const;

export type WorshipTablatureInstrument = (typeof WORSHIP_TABLATURE_INSTRUMENTS)[number];

export const WORSHIP_TABLATURE_TUNINGS = [
  'STANDARD',
  'DROP_D',
  'HALF_STEP_DOWN',
  'FULL_STEP_DOWN',
] as const;

export type WorshipTablatureTuning = (typeof WORSHIP_TABLATURE_TUNINGS)[number];

export const WORSHIP_TABLATURE_PARTS = [
  'INTRO',
  'RIFF',
  'VERSE',
  'PRE_CHORUS',
  'CHORUS',
  'BRIDGE',
  'SOLO',
  'INTERLUDE',
  'OUTRO',
  'CUSTOM',
] as const;

export type WorshipTablaturePart = (typeof WORSHIP_TABLATURE_PARTS)[number];

export const TAB_TECHNIQUES = ['h', 'p', '/', '\\', 'b', '~'] as const;
export type TabTechnique = (typeof TAB_TECHNIQUES)[number];

export const TABLATURE_MIN_FRET = 0;
export const TABLATURE_MAX_FRET = 24;
export const TABLATURE_MAX_COLUMNS = 256;
export const TABLATURE_MAX_ANNOTATION_LENGTH = 16;

export interface TabCell {
  /** Fret number 0..24, or null when muted ('x') */
  fret: number | null;
  /** Muted / dead note ('x') */
  muted?: boolean;
  /** Articulation / connector technique */
  technique?: TabTechnique | null;
}

export type TabColumn =
  | { type: 'bar' }
  | {
      type: 'step';
      /** Sparse map keyed by 0-based string index (0 = top / highest-pitched string) */
      notes: Record<string, TabCell>;
      /** Optional short cue or chord above this step */
      annotation?: string | null;
    };

export interface TablatureContentV1 {
  version: 1;
  columns: TabColumn[];
}

export interface InstrumentPresetDefinition {
  id: WorshipTablatureInstrument;
  label: string;
  shortLabel: string;
  stringCount: number;
  allowedTunings: readonly WorshipTablatureTuning[];
  stringLabelsByTuning: Partial<Record<WorshipTablatureTuning, readonly string[]>>;
}

export const TABLATURE_INSTRUMENT_PRESETS: Record<
  WorshipTablatureInstrument,
  InstrumentPresetDefinition
> = {
  GUITAR_6: {
    id: 'GUITAR_6',
    label: 'Guitarra (6 cordas)',
    shortLabel: 'Guitarra',
    stringCount: 6,
    allowedTunings: ['STANDARD', 'DROP_D', 'HALF_STEP_DOWN', 'FULL_STEP_DOWN'],
    stringLabelsByTuning: {
      STANDARD: ['e', 'B', 'G', 'D', 'A', 'E'],
      DROP_D: ['e', 'B', 'G', 'D', 'A', 'D'],
      HALF_STEP_DOWN: ['eb', 'Bb', 'Gb', 'Db', 'Ab', 'Eb'],
      FULL_STEP_DOWN: ['d', 'A', 'F', 'C', 'G', 'D'],
    },
  },
  ACOUSTIC_GUITAR_6: {
    id: 'ACOUSTIC_GUITAR_6',
    label: 'Violão (6 cordas)',
    shortLabel: 'Violão',
    stringCount: 6,
    allowedTunings: ['STANDARD', 'DROP_D', 'HALF_STEP_DOWN', 'FULL_STEP_DOWN'],
    stringLabelsByTuning: {
      STANDARD: ['e', 'B', 'G', 'D', 'A', 'E'],
      DROP_D: ['e', 'B', 'G', 'D', 'A', 'D'],
      HALF_STEP_DOWN: ['eb', 'Bb', 'Gb', 'Db', 'Ab', 'Eb'],
      FULL_STEP_DOWN: ['d', 'A', 'F', 'C', 'G', 'D'],
    },
  },
  BASS_4: {
    id: 'BASS_4',
    label: 'Baixo (4 cordas)',
    shortLabel: 'Baixo 4c',
    stringCount: 4,
    allowedTunings: ['STANDARD', 'DROP_D', 'HALF_STEP_DOWN', 'FULL_STEP_DOWN'],
    stringLabelsByTuning: {
      STANDARD: ['G', 'D', 'A', 'E'],
      DROP_D: ['G', 'D', 'A', 'D'],
      HALF_STEP_DOWN: ['Gb', 'Db', 'Ab', 'Eb'],
      FULL_STEP_DOWN: ['F', 'C', 'G', 'D'],
    },
  },
  BASS_5: {
    id: 'BASS_5',
    label: 'Baixo (5 cordas)',
    shortLabel: 'Baixo 5c',
    stringCount: 5,
    allowedTunings: ['STANDARD', 'HALF_STEP_DOWN', 'FULL_STEP_DOWN'],
    stringLabelsByTuning: {
      STANDARD: ['G', 'D', 'A', 'E', 'B'],
      HALF_STEP_DOWN: ['Gb', 'Db', 'Ab', 'Eb', 'Bb'],
      FULL_STEP_DOWN: ['F', 'C', 'G', 'D', 'A'],
    },
  },
  UKULELE_4: {
    id: 'UKULELE_4',
    label: 'Ukulele (4 cordas)',
    shortLabel: 'Ukulele',
    stringCount: 4,
    allowedTunings: ['STANDARD', 'HALF_STEP_DOWN', 'FULL_STEP_DOWN'],
    stringLabelsByTuning: {
      STANDARD: ['A', 'E', 'C', 'G'],
      HALF_STEP_DOWN: ['Ab', 'Eb', 'B', 'Gb'],
      FULL_STEP_DOWN: ['G', 'D', 'Bb', 'F'],
    },
  },
};

export const TABLATURE_TUNING_LABELS: Record<WorshipTablatureTuning, string> = {
  STANDARD: 'Padrão',
  DROP_D: 'Drop D',
  HALF_STEP_DOWN: 'Meio tom abaixo (Eb)',
  FULL_STEP_DOWN: '1 tom abaixo (D)',
};

export const TABLATURE_PART_LABELS: Record<WorshipTablaturePart, string> = {
  INTRO: 'Introdução',
  RIFF: 'Riff',
  VERSE: 'Verso',
  PRE_CHORUS: 'Pré-Refrão',
  CHORUS: 'Refrão',
  BRIDGE: 'Ponte',
  SOLO: 'Solo',
  INTERLUDE: 'Interlúdio',
  OUTRO: 'Final',
  CUSTOM: 'Personalizada',
};

export const TAB_TECHNIQUE_LABELS: Record<TabTechnique, string> = {
  h: 'Hammer-on (h)',
  p: 'Pull-off (p)',
  '/': 'Slide ascendente (/)',
  '\\': 'Slide descendente (\\)',
  b: 'Bend (b)',
  '~': 'Vibrato (~)',
};

export function getTablatureStringCount(instrument: WorshipTablatureInstrument): number {
  return TABLATURE_INSTRUMENT_PRESETS[instrument].stringCount;
}

export function isTuningAllowedForInstrument(
  instrument: WorshipTablatureInstrument,
  tuning: WorshipTablatureTuning,
): boolean {
  return TABLATURE_INSTRUMENT_PRESETS[instrument].allowedTunings.includes(tuning);
}

export function getTablatureStringLabels(
  instrument: WorshipTablatureInstrument,
  tuning: WorshipTablatureTuning = 'STANDARD',
): readonly string[] {
  const preset = TABLATURE_INSTRUMENT_PRESETS[instrument];
  return (
    preset.stringLabelsByTuning[tuning] ??
    preset.stringLabelsByTuning.STANDARD ?? ['e', 'B', 'G', 'D', 'A', 'E']
  );
}

export function formatTablaturePartLabel(
  part: WorshipTablaturePart,
  partLabel?: string | null,
): string {
  const trimmed = partLabel?.trim() ?? '';
  if (part === 'CUSTOM') {
    return trimmed || TABLATURE_PART_LABELS.CUSTOM;
  }
  const presetLabel = TABLATURE_PART_LABELS[part];
  return trimmed ? `${presetLabel} · ${trimmed}` : presetLabel;
}

export function formatTabCell(cell: TabCell): string {
  if (cell.muted) {
    return 'x';
  }
  if (cell.fret === null || Number.isNaN(cell.fret)) {
    return '';
  }
  const fretStr = String(cell.fret);
  if (!cell.technique) {
    return fretStr;
  }
  if (cell.technique === 'b' || cell.technique === '~') {
    return `${fretStr}${cell.technique}`;
  }
  return `${cell.technique}${fretStr}`;
}

export function createEmptyTablatureContent(stepCount = 16, barEvery = 4): TablatureContentV1 {
  const clampedSteps = Math.max(1, Math.min(stepCount, TABLATURE_MAX_COLUMNS));
  const columns: TabColumn[] = [];
  for (let i = 0; i < clampedSteps; i += 1) {
    columns.push({ type: 'step', notes: {} });
    if (barEvery > 0 && (i + 1) % barEvery === 0 && i < clampedSteps - 1) {
      columns.push({ type: 'bar' });
    }
  }
  return { version: 1, columns };
}

export function remapTablatureContentForInstrument(
  content: TablatureContentV1,
  targetStringCount: number,
): { content: TablatureContentV1; droppedNotesCount: number } {
  let droppedNotesCount = 0;
  const columns: TabColumn[] = content.columns.map((col) => {
    if (col.type === 'bar') {
      return { type: 'bar' };
    }
    const nextNotes: Record<string, TabCell> = {};
    for (const [key, cell] of Object.entries(col.notes)) {
      const idx = Number.parseInt(key, 10);
      if (Number.isInteger(idx) && idx >= 0 && idx < targetStringCount) {
        nextNotes[String(idx)] = { ...cell };
      } else {
        droppedNotesCount += 1;
      }
    }
    return {
      type: 'step',
      notes: nextNotes,
      ...(col.annotation !== undefined ? { annotation: col.annotation } : {}),
    };
  });

  return {
    content: { version: 1, columns },
    droppedNotesCount,
  };
}

export interface TransposeTablatureOptions {
  sourceKey: string | null;
  targetKey: string | null;
  capo?: number;
  applyCapo?: boolean;
  manualOctaveOffset?: -1 | 0 | 1;
  accidental?: AccidentalPreference;
}

export interface OutOfRangeTabCell {
  columnIndex: number;
  stringIndex: number;
  fret: number;
}

export interface TransposedTablatureResult {
  content: TablatureContentV1;
  keySemitones: number;
  effectiveSemitones: number;
  autoOctaveShift: -1 | 0 | 1;
  outOfRangeCount: number;
  outOfRangeCells: OutOfRangeTabCell[];
}

function countOutOfRange(frets: number[], delta: number): number {
  let count = 0;
  for (const fret of frets) {
    const shifted = fret + delta;
    if (shifted < TABLATURE_MIN_FRET || shifted > TABLATURE_MAX_FRET) {
      count += 1;
    }
  }
  return count;
}

export function transposeTablature(
  content: TablatureContentV1,
  options: TransposeTablatureOptions,
): TransposedTablatureResult {
  const keyShift =
    options.sourceKey && options.targetKey
      ? getSemitoneDistance(options.sourceKey, options.targetKey)
      : 0;
  const capoShift = options.applyCapo && options.capo && options.capo > 0 ? options.capo : 0;
  const harmonicDelta = keyShift - capoShift;
  const manualOctave = options.manualOctaveOffset ?? 0;
  const baseDelta = harmonicDelta + manualOctave * 12;
  const accidental = options.accidental ?? 'sharp';

  const numericFrets: number[] = [];
  for (const col of content.columns) {
    if (col.type !== 'step') continue;
    for (const cell of Object.values(col.notes)) {
      if (!cell.muted && cell.fret !== null) {
        numericFrets.push(cell.fret);
      }
    }
  }

  let autoOctaveShift: -1 | 0 | 1 = 0;
  let effectiveSemitones = baseDelta;

  if (numericFrets.length > 0) {
    const baseErrors = countOutOfRange(numericFrets, baseDelta);
    if (baseErrors > 0) {
      const upErrors = countOutOfRange(numericFrets, baseDelta + 12);
      const downErrors = countOutOfRange(numericFrets, baseDelta - 12);

      if (upErrors === 0) {
        autoOctaveShift = 1;
        effectiveSemitones = baseDelta + 12;
      } else if (downErrors === 0) {
        autoOctaveShift = -1;
        effectiveSemitones = baseDelta - 12;
      } else if (upErrors < baseErrors && upErrors <= downErrors) {
        autoOctaveShift = 1;
        effectiveSemitones = baseDelta + 12;
      } else if (downErrors < baseErrors) {
        autoOctaveShift = -1;
        effectiveSemitones = baseDelta - 12;
      }
    }
  }

  const outOfRangeCells: OutOfRangeTabCell[] = [];
  const columns: TabColumn[] = content.columns.map((col, colIndex) => {
    if (col.type === 'bar') {
      return { type: 'bar' };
    }

    const nextNotes: Record<string, TabCell> = {};
    for (const [stringKey, cell] of Object.entries(col.notes)) {
      if (cell.muted || cell.fret === null) {
        nextNotes[stringKey] = { ...cell };
        continue;
      }
      const nextFret = cell.fret + effectiveSemitones;
      if (nextFret < TABLATURE_MIN_FRET || nextFret > TABLATURE_MAX_FRET) {
        outOfRangeCells.push({
          columnIndex: colIndex,
          stringIndex: Number.parseInt(stringKey, 10),
          fret: nextFret,
        });
      }
      nextNotes[stringKey] = {
        ...cell,
        fret: nextFret,
      };
    }

    let nextAnnotation = col.annotation;
    if (nextAnnotation && isChordToken(nextAnnotation)) {
      nextAnnotation = transposeChordSymbol(nextAnnotation, harmonicDelta, accidental);
    }

    return {
      type: 'step',
      notes: nextNotes,
      ...(nextAnnotation !== undefined ? { annotation: nextAnnotation } : {}),
    };
  });

  return {
    content: { version: 1, columns },
    keySemitones: harmonicDelta,
    effectiveSemitones,
    autoOctaveShift,
    outOfRangeCount: outOfRangeCells.length,
    outOfRangeCells,
  };
}

// --- ASCII Parser & Serializer ---

const TAB_LINE_REGEX = /^\s*([A-Ga-g][#b]?)?\s*\|(.*)$/;
const PREFIX_TECHNIQUE_SET = new Set<string>(['h', 'p', '/', '\\']);
const SUFFIX_TECHNIQUE_SET = new Set<string>(['b', '~']);

function looksLikeAsciiTabLine(rawLine: string): { label: string | null; body: string } | null {
  const trimmed = rawLine.trim();
  if (!trimmed || !trimmed.includes('|')) {
    return null;
  }
  const match = rawLine.match(TAB_LINE_REGEX);
  if (!match) {
    return null;
  }
  const label = match[1] ? match[1].trim() : null;
  const body = match[2] ?? '';
  if (!body.includes('-')) {
    return null;
  }
  // Ensure body consists mostly of tab characters (digits, dashes, techniques, bars, spaces, parens)
  const validChars = body.replace(/[-0-9hHpPbBxX/\\~|().\s*]/g, '');
  if (validChars.length > 2) {
    return null;
  }
  return { label, body };
}

function readTokenAt(body: string, pos: number): { cell: TabCell; width: number } | null {
  if (pos >= body.length) {
    return null;
  }

  const ch = body[pos]!;
  const lower = ch.toLowerCase();

  // Muted note ('x' or 'X')
  if (lower === 'x') {
    return {
      cell: { fret: null, muted: true, technique: null },
      width: 1,
    };
  }

  // Prefix technique followed by 1-2 digits (e.g. h7, p5, /12, \5)
  if (PREFIX_TECHNIQUE_SET.has(lower)) {
    const rest = body.slice(pos + 1);
    const digitMatch = rest.match(/^(\d{1,2})/);
    if (digitMatch) {
      const fret = Number.parseInt(digitMatch[1]!, 10);
      if (fret >= TABLATURE_MIN_FRET && fret <= TABLATURE_MAX_FRET) {
        return {
          cell: { fret, muted: false, technique: lower as TabTechnique },
          width: 1 + digitMatch[1]!.length,
        };
      }
    }
    return null;
  }

  // Digits (1-2 digits), optionally followed by suffix technique ('b' or '~')
  if (ch >= '0' && ch <= '9') {
    const digitMatch = body.slice(pos).match(/^(\d{1,2})/);
    if (!digitMatch) {
      return null;
    }
    let digits = digitMatch[1]!;
    let fret = Number.parseInt(digits, 10);
    if (fret > TABLATURE_MAX_FRET && digits.length === 2) {
      digits = digits.slice(0, 1);
      fret = Number.parseInt(digits, 10);
    }
    let width = digits.length;
    let technique: TabTechnique | null = null;
    const afterChar = body[pos + width]?.toLowerCase();
    if (afterChar && SUFFIX_TECHNIQUE_SET.has(afterChar)) {
      technique = afterChar as TabTechnique;
      width += 1;
    }
    return {
      cell: { fret, muted: false, technique },
      width,
    };
  }

  return null;
}

export interface ParseAsciiTablatureResult {
  content: TablatureContentV1;
  detectedStrings: number;
  warnings: string[];
}

export function parseAsciiTablature(
  rawText: string,
  instrument: WorshipTablatureInstrument,
): ParseAsciiTablatureResult {
  const expectedStrings = getTablatureStringCount(instrument);
  const warnings: string[] = [];
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  type ParsedLine = { label: string | null; body: string };
  const systems: ParsedLine[][] = [];
  let currentSystem: ParsedLine[] = [];

  for (const line of lines) {
    const parsed = looksLikeAsciiTabLine(line);
    if (!parsed) {
      if (currentSystem.length >= 2) {
        systems.push(currentSystem);
      }
      currentSystem = [];
      continue;
    }

    // If we already collected expectedStrings lines and the next line repeats the first label, start a new system
    if (
      currentSystem.length >= expectedStrings &&
      parsed.label !== null &&
      currentSystem[0]?.label !== null &&
      parsed.label === currentSystem[0]?.label
    ) {
      systems.push(currentSystem);
      currentSystem = [parsed];
      continue;
    }

    currentSystem.push(parsed);
  }
  if (currentSystem.length >= 2) {
    systems.push(currentSystem);
  }

  if (systems.length === 0) {
    warnings.push('Nenhuma linha de tablatura ASCII válida foi reconhecida (ex.: e|---5---7---|).');
    return {
      content: createEmptyTablatureContent(8, 4),
      detectedStrings: 0,
      warnings,
    };
  }

  const detectedStrings = systems[0]!.length;
  if (detectedStrings > expectedStrings) {
    warnings.push(
      `A tablatura colada tem ${detectedStrings} cordas, mas o instrumento selecionado tem ${expectedStrings}. As cordas extras foram ignoradas.`,
    );
  } else if (detectedStrings < expectedStrings) {
    warnings.push(
      `A tablatura colada tem ${detectedStrings} cordas, enquanto o instrumento selecionado tem ${expectedStrings}. As cordas restantes ficaram vazias.`,
    );
  }

  const columns: TabColumn[] = [];
  let truncated = false;

  for (let sysIdx = 0; sysIdx < systems.length; sysIdx += 1) {
    const system = systems[sysIdx]!;
    const mappedBodies = system.slice(0, expectedStrings).map((item) => {
      // Trim trailing whitespace and a single trailing barline for cleaner system joining
      return item.body.replace(/\s+$/, '');
    });

    const maxLen = Math.max(...mappedBodies.map((b) => b.length), 0);

    // Insert a bar separator between stacked systems if previous system didn't end with one
    if (
      sysIdx > 0 &&
      columns.length > 0 &&
      columns[columns.length - 1]?.type !== 'bar' &&
      columns.length < TABLATURE_MAX_COLUMNS
    ) {
      columns.push({ type: 'bar' });
    }

    let pos = 0;
    while (pos < maxLen) {
      if (columns.length >= TABLATURE_MAX_COLUMNS) {
        truncated = true;
        break;
      }

      // Check if this column is a barline
      let barCount = 0;
      let tokenAtPos = false;
      for (const body of mappedBodies) {
        if (body[pos] === '|') {
          barCount += 1;
        } else if (readTokenAt(body, pos) !== null) {
          tokenAtPos = true;
        }
      }

      if (!tokenAtPos && barCount >= Math.ceil(mappedBodies.length / 2)) {
        // Skip leading barline and duplicate consecutive barlines
        if (columns.length > 0 && columns[columns.length - 1]?.type !== 'bar') {
          columns.push({ type: 'bar' });
        }
        pos += 1;
        continue;
      }

      if (!tokenAtPos) {
        pos += 1;
        continue;
      }

      // Collect simultaneous notes at pos
      const notes: Record<string, TabCell> = {};
      let maxWidth = 1;
      for (let strIdx = 0; strIdx < mappedBodies.length; strIdx += 1) {
        const body = mappedBodies[strIdx]!;
        const token = readTokenAt(body, pos);
        if (token) {
          notes[String(strIdx)] = token.cell;
          if (token.width > maxWidth) {
            maxWidth = token.width;
          }
        }
      }

      // Handle right-aligned single-digit note in a 2-char column (e.g. "12" on string 0 and "-5" on string 1)
      if (maxWidth >= 2) {
        for (let strIdx = 0; strIdx < mappedBodies.length; strIdx += 1) {
          if (notes[String(strIdx)]) continue;
          const body = mappedBodies[strIdx]!;
          if (body[pos] === '-') {
            const shifted = readTokenAt(body, pos + 1);
            if (shifted && shifted.width <= maxWidth - 1) {
              notes[String(strIdx)] = shifted.cell;
            }
          }
        }
      }

      columns.push({ type: 'step', notes });
      pos += maxWidth;
    }

    if (truncated) {
      break;
    }
  }

  // Remove trailing barline for clean storage
  while (columns.length > 0 && columns[columns.length - 1]?.type === 'bar') {
    columns.pop();
  }

  if (truncated) {
    warnings.push(
      `A tablatura excedeu o limite de ${TABLATURE_MAX_COLUMNS} colunas e foi cortada automaticamente.`,
    );
  }

  const hasAnyStep = columns.some((c) => c.type === 'step');
  if (!hasAnyStep) {
    warnings.push('Nenhuma nota foi encontrada na tablatura colada.');
    return {
      content: createEmptyTablatureContent(8, 4),
      detectedStrings,
      warnings,
    };
  }

  return {
    content: { version: 1, columns },
    detectedStrings,
    warnings,
  };
}

export interface SerializeTablatureAsciiOptions {
  /** Break output into wrapped systems every ~N columns (prefers breaking at barlines) */
  maxColumnsPerLine?: number;
}

export interface TablatureAsciiBlock {
  annotationLine: string | null;
  stringLines: string[];
}

function splitColumnsIntoBlocks(columns: TabColumn[], maxColumnsPerLine?: number): TabColumn[][] {
  if (!maxColumnsPerLine || maxColumnsPerLine <= 0 || columns.length <= maxColumnsPerLine) {
    return [columns];
  }

  const blocks: TabColumn[][] = [];
  let start = 0;

  while (start < columns.length) {
    if (columns.length - start <= maxColumnsPerLine) {
      blocks.push(columns.slice(start));
      break;
    }

    const hardEnd = start + maxColumnsPerLine;
    // Look backwards for a barline within the second half of the block so measures stay intact
    let splitAt = -1;
    const minBarSearch = start + Math.max(1, Math.floor(maxColumnsPerLine / 2));
    for (let i = hardEnd; i >= minBarSearch; i -= 1) {
      if (columns[i]?.type === 'bar') {
        splitAt = i;
        break;
      }
    }

    if (splitAt > start) {
      blocks.push(columns.slice(start, splitAt));
      start = splitAt + 1; // Skip the barline that becomes the right border of this block
    } else {
      blocks.push(columns.slice(start, hardEnd));
      start = hardEnd;
    }
  }

  return blocks.filter((b) => b.length > 0);
}

export function buildTablatureAsciiBlocks(
  content: TablatureContentV1,
  stringLabels: readonly string[],
  options?: SerializeTablatureAsciiOptions,
): TablatureAsciiBlock[] {
  const labelWidth = Math.max(...stringLabels.map((l) => l.length), 1);
  const paddedLabels = stringLabels.map((l) => l.padEnd(labelWidth, ' '));
  const rawBlocks = splitColumnsIntoBlocks(content.columns, options?.maxColumnsPerLine);

  return rawBlocks.map((blockCols) => {
    const stringBuffers = paddedLabels.map((label) => `${label}|-`);
    let annotationBuffer = ' '.repeat(labelWidth + 2);
    let hasAnnotation = false;

    for (const col of blockCols) {
      if (col.type === 'bar') {
        for (let s = 0; s < stringBuffers.length; s += 1) {
          stringBuffers[s] += '|-';
        }
        annotationBuffer += '  ';
        continue;
      }

      const renderedCells = stringLabels.map((_, idx) => {
        const cell = col.notes[String(idx)];
        return cell ? formatTabCell(cell) : '';
      });

      const ann = col.annotation?.trim() ?? '';
      if (ann.length > 0) {
        hasAnnotation = true;
      }

      const colWidth = Math.max(
        2,
        ...renderedCells.map((text) => text.length),
        ann.length > 0 ? Math.min(ann.length, TABLATURE_MAX_ANNOTATION_LENGTH) : 0,
      );

      for (let s = 0; s < stringBuffers.length; s += 1) {
        const text = renderedCells[s] ?? '';
        stringBuffers[s] += `${text.padEnd(colWidth, '-')}-`;
      }
      annotationBuffer += `${ann.slice(0, colWidth).padEnd(colWidth, ' ')} `;
    }

    for (let s = 0; s < stringBuffers.length; s += 1) {
      stringBuffers[s] += '|';
    }

    return {
      annotationLine: hasAnnotation ? annotationBuffer.trimEnd() : null,
      stringLines: stringBuffers,
    };
  });
}

export function serializeTablatureToAscii(
  content: TablatureContentV1,
  stringLabels: readonly string[],
  options?: SerializeTablatureAsciiOptions,
): string {
  const blocks = buildTablatureAsciiBlocks(content, stringLabels, options);
  return blocks
    .map((block) =>
      block.annotationLine
        ? [block.annotationLine, ...block.stringLines].join('\n')
        : block.stringLines.join('\n'),
    )
    .join('\n\n');
}
