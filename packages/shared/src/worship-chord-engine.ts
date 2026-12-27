import { chordParserFactory, type Chord } from 'chord-symbol/lib/chord-symbol.js';
import { MUSICAL_KEYS, type MusicalKey } from './worship-repertoire';

export type AccidentalPreference = 'sharp' | 'flat';

export type ChordChartViewMode = 'full' | 'compact' | 'lyrics';

export interface ChordToken {
  chord: string | null;
  lyrics: string;
}

export interface ChartMetadata {
  title?: string;
  artist?: string;
  key?: string;
  capo?: number;
  bpm?: number;
  timeSignature?: string;
}

export type ChartLine =
  | { type: 'section'; label: string }
  | { type: 'comment'; text: string }
  | { type: 'tab'; lines: string[] }
  | { type: 'empty' }
  | { type: 'lyric'; tokens: ChordToken[] };

export interface ParsedChordChart {
  metadata: ChartMetadata;
  lines: ChartLine[];
}

export interface CompactChartSection {
  section: string | null;
  chordLines: string[];
}

/**
 * Strips invisible zero-width characters (e.g. U+200B inserted by modern chord sites),
 * normalizes non-breaking spaces, tabs, and line endings so column alignment stays exact.
 */
export function sanitizeChordText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\u266F/g, '#')
    .replace(/\u266D/g, 'b')
    .replace(/\t/g, '  ');
}

const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const NOTE_TO_INDEX: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_KEY_ROOTS = new Set([
  'F',
  'Bb',
  'Eb',
  'Ab',
  'Db',
  'Gb',
  'Dm',
  'Gm',
  'Cm',
  'Fm',
  'Bbm',
  'Ebm',
]);

const parseEnglishChord = chordParserFactory({ notationSystems: ['english'] });

function isParsedChord(value: ReturnType<typeof parseEnglishChord>): value is Chord {
  return 'normalized' in value && !('error' in value);
}

/**
 * Regex matching a Brazilian/international chord root, suffix (allowing `/` inside parens
 * such as `G7(4/9)` or `C7M(9/11)`), and optional slash bass outside parens (`D/F#`, `A7(4/9)/G`).
 */
const CHORD_PARTS_REGEX =
  /^([A-G][#b]?)((?:[^/\s()]|\([^)]*\))*?)(?:\/([A-G][#b]?|4|9|11|13|2|5|6|7|5-|7\+|7M))?$/;

const VALID_SUFFIX_REGEX = /^(?:|m|M|maj|min|dim|aug|sus|add|[0-9()+#b/,\-°ºøØΔmMjaiudsnglt])+$/;

function normalizeBrazilianSuffixForParser(rawSuffix: string): string {
  let suffix = rawSuffix;
  // Normalize Brazilian half-diminished/diminished/major-7 symbols (incl. ABNT2 ordinal º U+00BA)
  suffix = suffix.replace(/[°º]/g, 'dim');
  suffix = suffix.replace(/[øØ]/g, 'm7b5');
  suffix = suffix.replace(/Δ/g, 'maj7');
  suffix = suffix.replace(/\(5-\)/g, '(b5)');
  suffix = suffix.replace(/5-/g, 'b5');
  suffix = suffix.replace(/-5/g, 'b5');
  suffix = suffix.replace(/\(5\+\)/g, '(#5)');
  suffix = suffix.replace(/5\+/g, '#5');
  suffix = suffix.replace(/13-/g, 'b13');
  suffix = suffix.replace(/13\+/g, '#13');
  suffix = suffix.replace(/11\+/g, '#11');
  suffix = suffix.replace(/7M/g, 'maj7');
  suffix = suffix.replace(/7\+/g, 'maj7');
  suffix = suffix.replace(/9-/g, 'b9');
  suffix = suffix.replace(/-9/g, 'b9');
  suffix = suffix.replace(/9\+/g, '#9');
  // Bare Brazilian "4" suspension (e.g., A4 -> Asus4, D7/4 -> D7sus4, G7(4/9) -> G7sus4add9)
  suffix = suffix.replace(/^4$/, 'sus4');
  suffix = suffix.replace(/\(4\/9\)/g, 'sus4add9');
  suffix = suffix.replace(/7\/4/g, '7sus4');
  suffix = suffix.replace(/\((\d+)\/(\d+)\)/g, 'add$1add$2');
  suffix = suffix.replace(/,/g, ' ');
  // Compact parenthesized extensions used in BR charts, e.g. m7(9) -> m7add9 / m9
  suffix = suffix.replace(/\(9\)/g, 'add9');
  suffix = suffix.replace(/\(11\)/g, 'add11');
  suffix = suffix.replace(/\(13\)/g, 'add13');
  suffix = suffix.replace(/\(4\)/g, 'add4');
  suffix = suffix.replace(/\(6\)/g, 'add6');
  return suffix;
}

function splitChordParts(
  token: string,
): { root: string; suffix: string; bass: string | null } | null {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 24) {
    return null;
  }

  // Handle Brazilian slash-extension notation like D7/4 or A7/9
  const slashExtMatch = trimmed.match(
    /^([A-G][#b]?)([A-Za-z0-9()+#b,\-°ºøØΔ]*\/(?:4|9|11|13|2|5|6|7|5-|7\+|7M))$/,
  );
  if (slashExtMatch) {
    const [, root, suffix] = slashExtMatch;
    if (!root || suffix === undefined) {
      return null;
    }
    return { root, suffix, bass: null };
  }

  const match = trimmed.match(CHORD_PARTS_REGEX);
  if (!match) {
    return null;
  }

  const [, root, rawSuffix = '', rawBass] = match;
  if (!root || !VALID_SUFFIX_REGEX.test(rawSuffix)) {
    return null;
  }

  if (rawBass && /^[0-9]+/.test(rawBass)) {
    return { root, suffix: `${rawSuffix}/${rawBass}`, bass: null };
  }

  return {
    root,
    suffix: rawSuffix,
    bass: rawBass ?? null,
  };
}

function parseBrazilianChordViaChordSymbol(token: string): {
  root: string;
  suffix: string;
  bass: string | null;
  normalized: Chord['normalized'];
} | null {
  // Handle wrappers like (G) or *C
  const parts = splitChordParts(token);
  if (!parts) {
    return null;
  }

  const normalizedSuffix = normalizeBrazilianSuffixForParser(parts.suffix);
  const candidate = `${parts.root}${normalizedSuffix}${parts.bass ? `/${parts.bass}` : ''}`;
  const parsed = parseEnglishChord(candidate);

  if (isParsedChord(parsed)) {
    return {
      root: parts.root,
      suffix: parts.suffix,
      bass: parts.bass,
      normalized: parsed.normalized,
    };
  }

  // Fallback for valid Brazilian chord combos that chord-symbol rejects (e.g. G/B with custom paren list like G(7M/9))
  const simplifiedSuffix = normalizedSuffix.replace(/\([^)]*\)/g, '').replace(/\/[0-9]+/g, '');
  const fallbackCandidate = `${parts.root}${simplifiedSuffix}${parts.bass ? `/${parts.bass}` : ''}`;
  const fallbackParsed = parseEnglishChord(fallbackCandidate);
  if (
    isParsedChord(fallbackParsed) &&
    VALID_SUFFIX_REGEX.test(parts.suffix.replace(/\/[0-9]+/g, ''))
  ) {
    return {
      root: parts.root,
      suffix: parts.suffix,
      bass: parts.bass,
      normalized: fallbackParsed.normalized,
    };
  }

  return null;
}

export function isChordToken(token: string): boolean {
  let cleaned = sanitizeChordText(token)
    .trim()
    .replace(/^[[\]]+|[\].,:;!?]+$/g, '');
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    cleaned = cleaned.slice(1, -1);
  }
  if (!cleaned) {
    return false;
  }
  return parseBrazilianChordViaChordSymbol(cleaned) !== null;
}

function transposeNoteName(
  note: string,
  semitones: number,
  accidental: AccidentalPreference,
): string {
  const index = NOTE_TO_INDEX[note];
  if (index === undefined) {
    return note;
  }
  const shifted = (((index + semitones) % 12) + 12) % 12;
  const scale = accidental === 'flat' ? FLAT_NOTES : SHARP_NOTES;
  return scale[shifted] ?? note;
}

export function inferAccidentalForKey(key: string | null | undefined): AccidentalPreference {
  if (!key) {
    return 'sharp';
  }
  return FLAT_KEY_ROOTS.has(key.trim()) ? 'flat' : 'sharp';
}

export function getSemitoneDistance(fromKey: string, toKey: string): number {
  const fromRoot = fromKey.trim().replace(/m$/, '');
  const toRoot = toKey.trim().replace(/m$/, '');
  const fromIdx = NOTE_TO_INDEX[fromRoot];
  const toIdx = NOTE_TO_INDEX[toRoot];
  if (fromIdx === undefined || toIdx === undefined) {
    return 0;
  }
  const diff = (toIdx - fromIdx + 12) % 12;
  return diff > 6 ? diff - 12 : diff;
}

export function transposeMusicalKey(
  key: string,
  semitones: number,
  accidental?: AccidentalPreference,
): MusicalKey {
  const trimmed = key.trim();
  const isMinor = trimmed.endsWith('m');
  const root = isMinor ? trimmed.slice(0, -1) : trimmed;
  const pref = accidental ?? inferAccidentalForKey(trimmed);
  const nextRoot = transposeNoteName(root, semitones, pref);
  const candidate = `${nextRoot}${isMinor ? 'm' : ''}`;
  if ((MUSICAL_KEYS as readonly string[]).includes(candidate)) {
    return candidate as MusicalKey;
  }
  const fallbackScale = pref === 'flat' ? SHARP_NOTES : FLAT_NOTES;
  const index = NOTE_TO_INDEX[root];
  if (index === undefined) {
    return 'C';
  }
  const shifted = (((index + semitones) % 12) + 12) % 12;
  return `${fallbackScale[shifted]}${isMinor ? 'm' : ''}` as MusicalKey;
}

export function computeEffectiveSemitones(
  originalKey: string | null,
  targetKey: string | null,
  capo: number,
): number {
  const keyShift = originalKey && targetKey ? getSemitoneDistance(originalKey, targetKey) : 0;
  return keyShift - capo;
}

export function transposeChordSymbol(
  symbol: string,
  semitones: number,
  accidental: AccidentalPreference = 'sharp',
): string {
  if (semitones === 0) {
    // Still allow enharmonic preference conversion if chord parses cleanly
    const parsed = parseBrazilianChordViaChordSymbol(symbol);
    if (!parsed) {
      return symbol;
    }
    const root = transposeNoteName(parsed.root, 0, accidental);
    const bass = parsed.bass ? transposeNoteName(parsed.bass, 0, accidental) : null;
    return `${root}${parsed.suffix}${bass ? `/${bass}` : ''}`;
  }

  const parsed = parseBrazilianChordViaChordSymbol(symbol);
  if (!parsed) {
    return symbol;
  }

  const nextRoot = transposeNoteName(parsed.root, semitones, accidental);
  const nextBass = parsed.bass ? transposeNoteName(parsed.bass, semitones, accidental) : null;
  return `${nextRoot}${parsed.suffix}${nextBass ? `/${nextBass}` : ''}`;
}

export function detectKeyFromChordChart(doc: ParsedChordChart): MusicalKey | null {
  if (doc.metadata.key) {
    const cleaned = doc.metadata.key.trim();
    if ((MUSICAL_KEYS as readonly string[]).includes(cleaned)) {
      return cleaned as MusicalKey;
    }
  }

  for (const line of doc.lines) {
    if (line.type !== 'lyric') continue;
    for (const token of line.tokens) {
      if (!token.chord) continue;
      const parsed = parseBrazilianChordViaChordSymbol(token.chord);
      if (!parsed) continue;
      const isMinor = parsed.suffix.startsWith('m') && !parsed.suffix.startsWith('maj');
      const candidate = `${parsed.root}${isMinor ? 'm' : ''}`;
      if ((MUSICAL_KEYS as readonly string[]).includes(candidate)) {
        return candidate as MusicalKey;
      }
    }
  }

  return null;
}

function isTabLine(line: string): boolean {
  const trimmed = line.trim();
  // Matches e|---0---2---|, E|---|, B|---|, G|---|, D|---|, A|---|
  return /^[eEADGB]#?\|[-0-9hbp/\\~xs().\s|]+/.test(trimmed) && trimmed.includes('-');
}

const NON_CHORD_BAR_TOKENS = new Set(['|', '||', '|:', ':|', 'x', 'X', '-', '–', '.', '·', '/']);

function isChordLine(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return false;
  }

  // Reject lines ending in sentence punctuation unless clearly section/chord notation
  if (/[?!;]$/.test(trimmed)) {
    return false;
  }

  const rawTokens = trimmed
    .split(/\s+/)
    .map((t) => {
      let cleaned = t.replace(/^[[\]]+|[\].,]+$/g, '');
      if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
        cleaned = cleaned.slice(1, -1);
      }
      return cleaned;
    })
    .filter(Boolean);

  if (rawTokens.length === 0) {
    return false;
  }

  let chordCount = 0;
  let nonBarCount = 0;

  for (const token of rawTokens) {
    if (NON_CHORD_BAR_TOKENS.has(token) || /^\(?[0-9]+x\)?$/i.test(token)) {
      continue;
    }
    nonBarCount += 1;
    if (isChordToken(token)) {
      chordCount += 1;
    } else {
      return false;
    }
  }

  if (chordCount === 0 || nonBarCount === 0) {
    return false;
  }

  return chordCount === nonBarCount;
}

function isSectionHeader(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  // [Intro], [Primeira Parte], [Refrão], etc. (but NOT single chord like [G])
  const bracketMatch = trimmed.match(/^\[([^\]]+)\]$/);
  if (bracketMatch) {
    const inner = bracketMatch[1]?.trim() ?? '';
    if (!inner || isChordToken(inner)) {
      return null;
    }
    return inner;
  }

  // Common PT-BR / EN section labels like "Refrão:", "Verso 1:", "Intro:"
  const labelMatch = trimmed.match(
    /^(intro(?:dução|ducao)?|verso(?:\s+\d+)?|primeira parte|segunda parte|terceira parte|pré[- ]?refrão|pre[- ]?refrao|refrão|refrao|coro|ponte|solo|interlúdio|interludio|instrumental|final|outro|tag|espontâneo|espontaneo|ministração|ministracao|parte\s+\d+|verse(?:\s+\d+)?|pre[- ]?chorus|chorus|bridge|ending)\s*:?\s*$/i,
  );
  if (labelMatch) {
    return trimmed.replace(/:$/, '').trim();
  }

  return null;
}

/**
 * Splits a line that starts with a section label followed by chords/content on the same line,
 * e.g. `[Intro] G  C/G  Em7  G/B  C9` or `Intro: G  C/G  Em7`.
 */
function splitInlineSectionPrefix(rawLine: string): { label: string; rest: string } | null {
  const trimmed = rawLine.trim();
  const bracketMatch = trimmed.match(/^\[([^\]]+)\]\s+(.+)$/);
  if (bracketMatch) {
    const label = bracketMatch[1]?.trim() ?? '';
    const rest = bracketMatch[2] ?? '';
    if (label && !isChordToken(label) && rest.trim().length > 0) {
      return { label, rest };
    }
  }

  const colonMatch = trimmed.match(
    /^(intro(?:dução|ducao)?|verso(?:\s+\d+)?|primeira parte|segunda parte|terceira parte|pré[- ]?refrão|pre[- ]?refrao|refrão|refrao|coro|ponte|solo|interlúdio|interludio|instrumental|final|outro|tag|espontâneo|espontaneo|ministração|ministracao|parte\s+\d+|verse(?:\s+\d+)?|pre[- ]?chorus|chorus|bridge|ending)\s*:\s+(.+)$/i,
  );
  if (colonMatch) {
    const label = colonMatch[1]?.trim() ?? '';
    const rest = colonMatch[2] ?? '';
    if (label && rest.trim().length > 0) {
      return { label, rest };
    }
  }

  return null;
}

function parseMetadataDirective(
  directiveName: string,
  value: string,
  metadata: ChartMetadata,
): ChartLine | null {
  const key = directiveName.toLowerCase();
  const trimmedValue = value.trim();

  if (key === 'title' || key === 't') {
    metadata.title = trimmedValue;
    return null;
  }
  if (key === 'artist' || key === 'subtitle' || key === 'st' || key === 'a') {
    metadata.artist = trimmedValue;
    return null;
  }
  if (key === 'key') {
    metadata.key = trimmedValue;
    return null;
  }
  if (key === 'capo') {
    const parsed = Number.parseInt(trimmedValue, 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 12) {
      metadata.capo = parsed;
    }
    return null;
  }
  if (key === 'tempo' || key === 'bpm') {
    const parsed = Number.parseInt(trimmedValue, 10);
    if (!Number.isNaN(parsed) && parsed >= 30 && parsed <= 300) {
      metadata.bpm = parsed;
    }
    return null;
  }
  if (key === 'time' || key === 'timesignature') {
    if (/^[0-9]{1,2}\/[0-9]{1,2}$/.test(trimmedValue)) {
      metadata.timeSignature = trimmedValue;
    }
    return null;
  }
  if (key === 'comment' || key === 'c' || key === 'ci' || key === 'cb') {
    return { type: 'comment', text: trimmedValue };
  }
  if (key === 'start_of_chorus' || key === 'soc') {
    return { type: 'section', label: trimmedValue || 'Refrão' };
  }
  if (key === 'start_of_verse' || key === 'sov') {
    return { type: 'section', label: trimmedValue || 'Verso' };
  }
  if (key === 'start_of_bridge' || key === 'sob') {
    return { type: 'section', label: trimmedValue || 'Ponte' };
  }
  if (
    key === 'end_of_chorus' ||
    key === 'eoc' ||
    key === 'end_of_verse' ||
    key === 'eov' ||
    key === 'end_of_bridge' ||
    key === 'eob'
  ) {
    return null;
  }

  return null;
}

function parseInlineChordProLine(rawLine: string): ChordToken[] {
  const tokens: ChordToken[] = [];
  const regex = /\[([^\]]+)\]/g;
  let lastIndex = 0;
  let currentChord: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawLine)) !== null) {
    const textBefore = rawLine.slice(lastIndex, match.index);
    if (textBefore.length > 0 || currentChord !== null) {
      tokens.push({ chord: currentChord, lyrics: textBefore });
    }
    currentChord = match[1]?.trim() ?? null;
    lastIndex = regex.lastIndex;
  }

  const remaining = rawLine.slice(lastIndex);
  if (remaining.length > 0 || currentChord !== null) {
    tokens.push({ chord: currentChord, lyrics: remaining });
  }

  return tokens.length > 0 ? tokens : [{ chord: null, lyrics: rawLine }];
}

export function parseChordPro(input: string): ParsedChordChart {
  const metadata: ChartMetadata = {};
  const lines: ChartLine[] = [];
  const rawLines = sanitizeChordText(input).split('\n');

  let insideTab = false;
  let tabBuffer: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (insideTab) {
      if (/^\{(?:end_of_tab|eot)\}$/i.test(trimmed)) {
        if (tabBuffer.length > 0) {
          lines.push({ type: 'tab', lines: tabBuffer });
        }
        tabBuffer = [];
        insideTab = false;
      } else {
        tabBuffer.push(rawLine);
      }
      continue;
    }

    if (/^\{(?:start_of_tab|sot)(?::[^}]*)?\}$/i.test(trimmed)) {
      insideTab = true;
      tabBuffer = [];
      continue;
    }

    if (!trimmed) {
      lines.push({ type: 'empty' });
      continue;
    }

    const directiveMatch = trimmed.match(/^\{([a-zA-Z_]+)(?::\s*(.*?))?\}$/);
    if (directiveMatch) {
      const directiveName = directiveMatch[1] ?? '';
      const directiveValue = directiveMatch[2] ?? '';
      const directiveLine = parseMetadataDirective(directiveName, directiveValue, metadata);
      if (directiveLine) {
        lines.push(directiveLine);
      }
      continue;
    }

    const section = isSectionHeader(trimmed);
    if (section) {
      lines.push({ type: 'section', label: section });
      continue;
    }

    const inlineSection = splitInlineSectionPrefix(rawLine);
    if (inlineSection) {
      lines.push({ type: 'section', label: inlineSection.label });
      if (inlineSection.rest.includes('[') && inlineSection.rest.includes(']')) {
        lines.push({ type: 'lyric', tokens: parseInlineChordProLine(inlineSection.rest) });
      } else {
        lines.push({ type: 'lyric', tokens: [{ chord: null, lyrics: inlineSection.rest }] });
      }
      continue;
    }

    if (rawLine.includes('[') && rawLine.includes(']')) {
      lines.push({ type: 'lyric', tokens: parseInlineChordProLine(rawLine) });
    } else {
      lines.push({ type: 'lyric', tokens: [{ chord: null, lyrics: rawLine }] });
    }
  }

  if (insideTab && tabBuffer.length > 0) {
    lines.push({ type: 'tab', lines: tabBuffer });
  }

  return { metadata, lines };
}

export function serializeToChordPro(doc: ParsedChordChart): string {
  const out: string[] = [];

  if (doc.metadata.title) out.push(`{title: ${doc.metadata.title}}`);
  if (doc.metadata.artist) out.push(`{artist: ${doc.metadata.artist}}`);
  if (doc.metadata.key) out.push(`{key: ${doc.metadata.key}}`);
  if (doc.metadata.capo && doc.metadata.capo > 0) out.push(`{capo: ${doc.metadata.capo}}`);
  if (doc.metadata.bpm) out.push(`{tempo: ${doc.metadata.bpm}}`);
  if (doc.metadata.timeSignature) out.push(`{time: ${doc.metadata.timeSignature}}`);

  if (out.length > 0 && doc.lines.length > 0) {
    out.push('');
  }

  for (const line of doc.lines) {
    switch (line.type) {
      case 'empty':
        out.push('');
        break;
      case 'section':
        out.push(`[${line.label}]`);
        break;
      case 'comment':
        out.push(`{comment: ${line.text}}`);
        break;
      case 'tab':
        out.push('{start_of_tab}');
        out.push(...line.lines);
        out.push('{end_of_tab}');
        break;
      case 'lyric': {
        const rendered = line.tokens
          .map((token) => `${token.chord ? `[${token.chord}]` : ''}${token.lyrics}`)
          .join('');
        out.push(rendered);
        break;
      }
    }
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function mergeChordsAndLyricByPositions(
  chords: Array<{ col: number; chord: string }>,
  lyricLine: string,
): ChordToken[] {
  if (chords.length === 0) {
    return [{ chord: null, lyrics: lyricLine }];
  }

  const lastChordCol = chords[chords.length - 1]!.col;
  const paddedLyric =
    lyricLine.length < lastChordCol ? lyricLine.padEnd(lastChordCol, ' ') : lyricLine;

  const tokens: ChordToken[] = [];
  if (chords[0]!.col > 0) {
    const prefix = paddedLyric.slice(0, chords[0]!.col);
    if (prefix.length > 0) {
      tokens.push({ chord: null, lyrics: prefix });
    }
  }

  for (let i = 0; i < chords.length; i += 1) {
    const current = chords[i]!;
    const next = chords[i + 1];
    const start = current.col;
    const end = next ? next.col : paddedLyric.length;
    const slice = paddedLyric.slice(start, end);
    tokens.push({ chord: current.chord, lyrics: slice });
  }

  return tokens;
}

function mergeChordAndLyricLines(chordLine: string, lyricLine: string): ChordToken[] {
  const chords: Array<{ col: number; chord: string }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(chordLine)) !== null) {
    chords.push({ col: match.index, chord: match[0] });
  }

  return mergeChordsAndLyricByPositions(chords, lyricLine);
}

/**
 * Merges a chord line containing explicit marker sentinels (e.g. from HTML `<b>` tags)
 * directly into the lyric line below, preserving exact column alignment and avoiding
 * heuristic false negatives on complex Brazilian chord extensions.
 */
export function mergeMarkedChordLineToChordPro(
  markedChordLine: string,
  lyricLine: string,
  startMark = '⟦CHORD:',
  endMark = '⟧',
): string {
  const chords: Array<{ col: number; chord: string }> = [];
  let cursor = 0;
  let visualCol = 0;

  while (cursor < markedChordLine.length) {
    const markStart = markedChordLine.indexOf(startMark, cursor);
    if (markStart === -1) {
      break;
    }
    visualCol += markStart - cursor;
    const markEnd = markedChordLine.indexOf(endMark, markStart + startMark.length);
    if (markEnd === -1) {
      break;
    }
    const chord = markedChordLine.slice(markStart + startMark.length, markEnd).trim();
    if (chord) {
      chords.push({ col: visualCol, chord });
      visualCol += chord.length;
    }
    cursor = markEnd + endMark.length;
  }

  if (chords.length === 0) {
    return lyricLine;
  }

  return mergeChordsAndLyricByPositions(chords, lyricLine)
    .map((token) => `${token.chord ? `[${token.chord}]` : ''}${token.lyrics}`)
    .join('');
}

/**
 * Converts a parsed lyric line's tokens into two aligned monospaced rows
 * (`chordLine` above `lyricLine`) so words are never broken across spans.
 */
export function serializeLineToChordAndLyricPair(tokens: ChordToken[]): {
  chordLine: string;
  lyricLine: string;
  hasChords: boolean;
} {
  const hasChords = tokens.some((t) => Boolean(t.chord));
  const hasLyrics = tokens.some((t) => t.lyrics.trim().length > 0);

  if (!hasChords) {
    return {
      chordLine: '',
      lyricLine: tokens.map((t) => t.lyrics).join(''),
      hasChords: false,
    };
  }

  if (!hasLyrics) {
    return {
      chordLine: tokens
        .map((t) => (t.chord ? t.chord : t.lyrics.trim()))
        .filter(Boolean)
        .join('  '),
      lyricLine: '',
      hasChords: true,
    };
  }

  let chordLine = '';
  let lyricLine = '';

  for (const token of tokens) {
    if (token.chord) {
      if (chordLine.length < lyricLine.length) {
        chordLine += ' '.repeat(lyricLine.length - chordLine.length);
      } else if (chordLine.length > 0 && !chordLine.endsWith(' ')) {
        chordLine += ' ';
        lyricLine += ' '.repeat(chordLine.length - lyricLine.length);
      }
      chordLine += token.chord;
    }
    lyricLine += token.lyrics;
  }

  return {
    chordLine: chordLine.trimEnd(),
    lyricLine: lyricLine.trimEnd(),
    hasChords: true,
  };
}

export function parseChordsOverWords(input: string): ParsedChordChart {
  const metadata: ChartMetadata = {};
  const lines: ChartLine[] = [];
  const rawLines = sanitizeChordText(input).split('\n');

  let i = 0;
  while (i < rawLines.length) {
    const rawLine = rawLines[i] ?? '';
    const trimmed = rawLine.trim();

    if (!trimmed) {
      lines.push({ type: 'empty' });
      i += 1;
      continue;
    }

    // Handle tab blocks
    if (isTabLine(rawLine)) {
      const tabLines: string[] = [];
      while (i < rawLines.length && isTabLine(rawLines[i] ?? '')) {
        tabLines.push(rawLines[i] ?? '');
        i += 1;
      }
      lines.push({ type: 'tab', lines: tabLines });
      continue;
    }

    // Handle metadata lines like "Tom: G" or "Capotraste na 2ª casa"
    const keyMeta = trimmed.match(/^tom\s*:\s*([A-G][#b]?m?)/i);
    if (keyMeta && keyMeta[1]) {
      metadata.key = keyMeta[1];
      i += 1;
      continue;
    }
    const capoMeta = trimmed.match(/^capo(?:traste)?(?:\s+na)?\s+(\d{1,2})/i);
    if (capoMeta && capoMeta[1]) {
      const capoVal = Number.parseInt(capoMeta[1], 10);
      if (capoVal >= 0 && capoVal <= 12) {
        metadata.capo = capoVal;
      }
      i += 1;
      continue;
    }

    const section = isSectionHeader(trimmed);
    if (section) {
      lines.push({ type: 'section', label: section });
      i += 1;
      continue;
    }

    const inlineSection = splitInlineSectionPrefix(rawLine);
    if (inlineSection) {
      lines.push({ type: 'section', label: inlineSection.label });
      rawLines[i] = inlineSection.rest;
      continue;
    }

    if (isChordLine(rawLine)) {
      const nextLine = rawLines[i + 1];
      const nextTrimmed = nextLine?.trim() ?? '';
      if (
        nextLine !== undefined &&
        nextTrimmed.length > 0 &&
        !isChordLine(nextLine) &&
        !isSectionHeader(nextTrimmed) &&
        !isTabLine(nextLine)
      ) {
        lines.push({ type: 'lyric', tokens: mergeChordAndLyricLines(rawLine, nextLine) });
        i += 2;
      } else {
        // Chord-only line (e.g. Intro: | G | D | Em | C |)
        const chordTokens: ChordToken[] = [];
        const matches = trimmed.match(/\S+/g) ?? [];
        for (let idx = 0; idx < matches.length; idx += 1) {
          const item = matches[idx]!;
          if (NON_CHORD_BAR_TOKENS.has(item)) {
            chordTokens.push({
              chord: null,
              lyrics: `${item}${idx < matches.length - 1 ? ' ' : ''}`,
            });
          } else {
            chordTokens.push({ chord: item, lyrics: idx < matches.length - 1 ? ' ' : '' });
          }
        }
        lines.push({ type: 'lyric', tokens: chordTokens });
        i += 1;
      }
      continue;
    }

    lines.push({ type: 'lyric', tokens: [{ chord: null, lyrics: rawLine }] });
    i += 1;
  }

  return { metadata, lines };
}

export function serializeToChordsOverWords(doc: ParsedChordChart): string {
  const out: string[] = [];

  for (const line of doc.lines) {
    switch (line.type) {
      case 'empty':
        out.push('');
        break;
      case 'section':
        out.push(`[${line.label}]`);
        break;
      case 'comment':
        out.push(`(${line.text})`);
        break;
      case 'tab':
        out.push(...line.lines);
        break;
      case 'lyric': {
        const pair = serializeLineToChordAndLyricPair(line.tokens);
        if (pair.hasChords) {
          out.push(pair.chordLine);
        }
        if (pair.lyricLine.length > 0) {
          out.push(pair.lyricLine);
        }
        break;
      }
    }
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function transposeChart(
  doc: ParsedChordChart,
  semitones: number,
  accidental: AccidentalPreference = 'sharp',
): ParsedChordChart {
  const nextKey = doc.metadata.key
    ? transposeMusicalKey(doc.metadata.key, semitones, accidental)
    : doc.metadata.key;

  return {
    metadata: {
      ...doc.metadata,
      ...(nextKey ? { key: nextKey } : {}),
    },
    lines: doc.lines.map((line) => {
      if (line.type !== 'lyric') {
        return line;
      }
      return {
        type: 'lyric',
        tokens: line.tokens.map((token) => ({
          chord: token.chord ? transposeChordSymbol(token.chord, semitones, accidental) : null,
          lyrics: token.lyrics,
        })),
      };
    }),
  };
}

export function stripTabBlocks(doc: ParsedChordChart): ParsedChordChart {
  return {
    metadata: doc.metadata,
    lines: doc.lines.filter((line) => line.type !== 'tab'),
  };
}

function cleanLyricLine(raw: string): string {
  const cleaned = sanitizeChordText(raw)
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
  if (!cleaned || !/\p{L}/u.test(cleaned)) {
    return '';
  }
  if (/^(?:\(?[0-9]+x\)?|x[0-9]+)$/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

export function extractPlainLyrics(
  doc: ParsedChordChart,
  options?: { includeSectionHeaders?: boolean },
): string {
  const includeSectionHeaders = options?.includeSectionHeaders ?? true;
  const sectioned = buildSectionedChart(doc);
  const blocks: string[] = [];

  for (const sec of sectioned) {
    const cleanedLines: string[] = [];
    for (const item of sec.lines) {
      if (item.line.type !== 'lyric') {
        continue;
      }
      const text = cleanLyricLine(item.line.tokens.map((t) => t.lyrics).join(''));
      if (text.length > 0) {
        cleanedLines.push(text);
      }
    }
    if (cleanedLines.length === 0) {
      continue;
    }
    if (includeSectionHeaders && sec.label) {
      blocks.push(`[${sec.label}]\n${cleanedLines.join('\n')}`);
    } else {
      blocks.push(cleanedLines.join('\n'));
    }
  }

  return blocks.join('\n\n').trim();
}

export interface PlainLyricsSection {
  label: string | null;
  lines: string[];
}

export function parsePlainLyricsSections(lyrics: string): PlainLyricsSection[] {
  const normalized = sanitizeChordText(lyrics).trim();
  if (!normalized) {
    return [];
  }

  const rawBlocks = normalized.split(/\n\s*\n+/);
  const sections: PlainLyricsSection[] = [];

  for (const block of rawBlocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      continue;
    }

    const first = lines[0] ?? '';
    const headerMatch = first.match(/^\[([^\]]+)\]$/);
    if (headerMatch && headerMatch[1]) {
      const bodyLines = lines.slice(1);
      if (bodyLines.length > 0) {
        sections.push({
          label: headerMatch[1].trim(),
          lines: bodyLines,
        });
      }
    } else {
      sections.push({
        label: null,
        lines,
      });
    }
  }

  return sections;
}

export function stripSectionHeadersFromLyrics(lyrics: string): string {
  return parsePlainLyricsSections(lyrics)
    .map((sec) => sec.lines.join('\n'))
    .filter((block) => block.length > 0)
    .join('\n\n')
    .trim();
}

export function extractCompactChart(doc: ParsedChordChart): CompactChartSection[] {
  const sections: CompactChartSection[] = [];
  let current: CompactChartSection | null = null;

  const ensureSection = (label: string | null) => {
    if (!current || (label !== null && current.section !== label)) {
      current = { section: label, chordLines: [] };
      sections.push(current);
    }
  };

  for (const line of doc.lines) {
    if (line.type === 'section') {
      current = { section: line.label, chordLines: [] };
      sections.push(current);
      continue;
    }
    if (line.type !== 'lyric') {
      continue;
    }
    const chords = line.tokens
      .map((t) => t.chord)
      .filter((c): c is string => Boolean(c && c.trim().length > 0));
    if (chords.length === 0) {
      continue;
    }
    ensureSection(current ? current.section : null);
    current!.chordLines.push(chords.join('  '));
  }

  return sections.filter((s) => s.chordLines.length > 0);
}

export function normalizeImportedChordText(raw: string): string {
  const trimmed = sanitizeChordText(raw).trim();
  if (!trimmed) {
    return '';
  }

  // Heuristic: detect if input already uses ChordPro directives or inline chords
  const hasDirective =
    /\{(?:title|t|artist|st|key|capo|tempo|bpm|time|comment|c|start_of_|end_of_|soc|eoc|sov|eov|sot|eot)/i.test(
      trimmed,
    );
  const inlineChordMatches = trimmed.match(/\[[A-G][#b]?[^\]\s]{0,12}\]/g) ?? [];

  if (hasDirective || inlineChordMatches.length >= 2) {
    return serializeToChordPro(parseChordPro(trimmed));
  }

  return serializeToChordPro(parseChordsOverWords(trimmed));
}

export type ChartHighlightColor = 'amber' | 'emerald' | 'sky' | 'rose';

export interface ChartLineCustomization {
  hidden?: boolean;
  highlight?: ChartHighlightColor | null;
}

export interface ChartSectionCustomization {
  hidden?: boolean;
  highlight?: ChartHighlightColor | null;
  note?: string | null;
  lines?: Record<string, ChartLineCustomization>;
}

export interface ChartCustomizationConfig {
  sectionOrder: string[];
  sections: Record<string, ChartSectionCustomization>;
}

export interface SectionedChartLine {
  lineKey: string;
  line: ChartLine;
}

export interface SectionedChartSection {
  sectionKey: string;
  label: string | null;
  originalIndex: number;
  lines: SectionedChartLine[];
}

export interface CustomizedChartLine {
  lineKey: string;
  line: ChartLine;
  hidden: boolean;
  highlight: ChartHighlightColor | null;
}

export interface CustomizedChartSection {
  sectionKey: string;
  label: string | null;
  originalIndex: number;
  hidden: boolean;
  highlight: ChartHighlightColor | null;
  note: string | null;
  lines: CustomizedChartLine[];
}

export interface CustomizedChordChart {
  sections: CustomizedChartSection[];
  orphanedSectionKeys: string[];
  orphanedLineCount: number;
  hasCustomOrder: boolean;
}

export interface CustomizedCompactChartSection {
  sectionKey: string;
  section: string | null;
  highlight: ChartHighlightColor | null;
  note: string | null;
  chordLines: string[];
}

export interface CustomizedPlainLyricsSection {
  sectionKey: string;
  section: string | null;
  highlight: ChartHighlightColor | null;
  note: string | null;
  lines: Array<{
    lineKey: string;
    text: string;
    highlight: ChartHighlightColor | null;
  }>;
}

export function normalizeAnchorText(input: string): string {
  return sanitizeChordText(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSectionedChart(doc: ParsedChordChart): SectionedChartSection[] {
  const rawSections: Array<{ label: string | null; lines: ChartLine[] }> = [];
  let current: { label: string | null; lines: ChartLine[] } = {
    label: null,
    lines: [],
  };

  for (const line of doc.lines) {
    if (line.type === 'section') {
      if (current.label !== null || current.lines.length > 0) {
        rawSections.push(current);
      }
      current = { label: line.label, lines: [] };
    } else {
      current.lines.push(line);
    }
  }

  if (current.label !== null || current.lines.length > 0) {
    rawSections.push(current);
  }

  const sectionOccurrences = new Map<string, number>();

  return rawSections.map((sec, originalIndex) => {
    const baseSectionKey = normalizeAnchorText(sec.label ?? '') || '__intro__';
    const nextSectionOcc = (sectionOccurrences.get(baseSectionKey) ?? 0) + 1;
    sectionOccurrences.set(baseSectionKey, nextSectionOcc);
    const sectionKey = `${baseSectionKey}#${nextSectionOcc}`;

    const lineOccurrences = new Map<string, number>();
    const lines: SectionedChartLine[] = sec.lines.map((line) => {
      if (line.type === 'empty') {
        return { lineKey: '', line };
      }

      let baseLineKey = '__line__';
      if (line.type === 'tab') {
        baseLineKey = '__tab__';
      } else if (line.type === 'comment') {
        baseLineKey = `__comment__:${normalizeAnchorText(line.text).slice(0, 48) || 'note'}`;
      } else if (line.type === 'lyric') {
        const lyricOnly = normalizeAnchorText(line.tokens.map((t) => t.lyrics).join(''));
        baseLineKey = lyricOnly.length > 0 ? lyricOnly.slice(0, 64) : '__inst__';
      }

      const nextLineOcc = (lineOccurrences.get(baseLineKey) ?? 0) + 1;
      lineOccurrences.set(baseLineKey, nextLineOcc);
      return { lineKey: `${baseLineKey}#${nextLineOcc}`, line };
    });

    return {
      sectionKey,
      label: sec.label,
      originalIndex,
      lines,
    };
  });
}

export function hasActiveChartCustomization(config?: ChartCustomizationConfig | null): boolean {
  if (!config) {
    return false;
  }

  if (config.sectionOrder.length > 0) {
    return true;
  }

  for (const section of Object.values(config.sections)) {
    if (section.hidden === true) {
      return true;
    }
    if (section.highlight) {
      return true;
    }
    if (section.note && section.note.trim().length > 0) {
      return true;
    }
    if (section.lines) {
      for (const line of Object.values(section.lines)) {
        if (line.hidden === true || line.highlight) {
          return true;
        }
      }
    }
  }

  return false;
}

export function applyChartCustomization(
  doc: ParsedChordChart,
  config?: ChartCustomizationConfig | null,
): CustomizedChordChart {
  const sectioned = buildSectionedChart(doc);
  const sectionByKey = new Map<string, SectionedChartSection>();
  for (const sec of sectioned) {
    sectionByKey.set(sec.sectionKey, sec);
  }

  const orderedSections: SectionedChartSection[] = [];
  const seenKeys = new Set<string>();
  const orphanedSet = new Set<string>();

  if (config) {
    for (const key of config.sectionOrder) {
      if (seenKeys.has(key)) {
        continue;
      }
      const match = sectionByKey.get(key);
      if (match) {
        orderedSections.push(match);
        seenKeys.add(key);
      } else {
        orphanedSet.add(key);
      }
    }

    for (const key of Object.keys(config.sections)) {
      if (!sectionByKey.has(key)) {
        orphanedSet.add(key);
      }
    }
  }

  for (const sec of sectioned) {
    if (!seenKeys.has(sec.sectionKey)) {
      orderedSections.push(sec);
      seenKeys.add(sec.sectionKey);
    }
  }

  const hasCustomOrder = orderedSections.some((sec, index) => sec.originalIndex !== index);
  let orphanedLineCount = 0;

  const sections: CustomizedChartSection[] = orderedSections.map((sec) => {
    const secConfig = config?.sections[sec.sectionKey];
    const lineConfigs = secConfig?.lines ?? {};
    const validLineKeys = new Set(sec.lines.map((l) => l.lineKey).filter(Boolean));

    for (const configuredLineKey of Object.keys(lineConfigs)) {
      if (!validLineKeys.has(configuredLineKey)) {
        const lineCfg = lineConfigs[configuredLineKey];
        if (lineCfg && (lineCfg.hidden === true || Boolean(lineCfg.highlight))) {
          orphanedLineCount += 1;
        }
      }
    }

    const lines: CustomizedChartLine[] = sec.lines.map(({ lineKey, line }) => {
      const lineCfg = lineKey ? lineConfigs[lineKey] : undefined;
      return {
        lineKey,
        line,
        hidden: Boolean(lineCfg?.hidden),
        highlight: lineCfg?.highlight ?? null,
      };
    });

    const trimmedNote = secConfig?.note?.trim();

    return {
      sectionKey: sec.sectionKey,
      label: sec.label,
      originalIndex: sec.originalIndex,
      hidden: Boolean(secConfig?.hidden),
      highlight: secConfig?.highlight ?? null,
      note: trimmedNote && trimmedNote.length > 0 ? trimmedNote : null,
      lines,
    };
  });

  return {
    sections,
    orphanedSectionKeys: Array.from(orphanedSet),
    orphanedLineCount,
    hasCustomOrder,
  };
}

export function extractCompactFromCustomizedChart(
  customized: CustomizedChordChart,
): CustomizedCompactChartSection[] {
  const result: CustomizedCompactChartSection[] = [];

  for (const sec of customized.sections) {
    if (sec.hidden) {
      continue;
    }

    const chordLines: string[] = [];
    for (const item of sec.lines) {
      if (item.hidden || item.line.type !== 'lyric') {
        continue;
      }
      const chords = item.line.tokens
        .map((t) => t.chord)
        .filter((c): c is string => Boolean(c && c.trim().length > 0));
      if (chords.length > 0) {
        chordLines.push(chords.join('  '));
      }
    }

    if (chordLines.length > 0 || sec.note) {
      result.push({
        sectionKey: sec.sectionKey,
        section: sec.label,
        highlight: sec.highlight,
        note: sec.note,
        chordLines,
      });
    }
  }

  return result;
}

export function extractPlainLyricsFromCustomizedChart(
  customized: CustomizedChordChart,
): CustomizedPlainLyricsSection[] {
  const result: CustomizedPlainLyricsSection[] = [];

  for (const sec of customized.sections) {
    if (sec.hidden) {
      continue;
    }

    const lines: CustomizedPlainLyricsSection['lines'] = [];
    for (const item of sec.lines) {
      if (item.hidden || item.line.type !== 'lyric') {
        continue;
      }
      const text = cleanLyricLine(item.line.tokens.map((t) => t.lyrics).join(''));
      if (text.length > 0) {
        lines.push({
          lineKey: item.lineKey,
          text,
          highlight: item.highlight,
        });
      }
    }

    if (lines.length > 0 || sec.note) {
      result.push({
        sectionKey: sec.sectionKey,
        section: sec.label,
        highlight: sec.highlight,
        note: sec.note,
        lines,
      });
    }
  }

  return result;
}
