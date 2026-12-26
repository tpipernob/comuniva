import {
  detectKeyFromChordChart,
  mergeMarkedChordLineToChordPro,
  normalizeImportedChordText,
  parseChordPro,
  sanitizeChordText,
  serializeToChordPro,
  type MusicalKey,
} from '@comuniva/shared';

export interface SmartImportResult {
  contentChordPro: string;
  detectedKey: MusicalKey | null;
  source: 'html' | 'text' | 'file';
  warnings: string[];
}

const START_MARK = '⟦CHORD:';
const END_MARK = '⟧';

function convertHtmlPreToChordPro(preElement: Element): string {
  const clone = preElement.cloneNode(true) as HTMLElement;
  const boldNodes = clone.querySelectorAll('b, strong');
  if (boldNodes.length === 0) {
    return normalizeImportedChordText(sanitizeChordText(clone.textContent ?? ''));
  }

  // Wrap bold chord nodes in unambiguous sentinel markers
  for (const node of Array.from(boldNodes)) {
    const chordText = sanitizeChordText(node.textContent ?? '').trim();
    const replacement = document.createTextNode(
      chordText ? `${START_MARK}${chordText}${END_MARK}` : '',
    );
    node.replaceWith(replacement);
  }

  // Convert <br> tags to newline text nodes
  for (const br of Array.from(clone.querySelectorAll('br'))) {
    br.replaceWith(document.createTextNode('\n'));
  }

  // Ensure block containers (`<div>`, `<p>`) terminate with a newline
  for (const block of Array.from(clone.querySelectorAll('div, p'))) {
    block.appendChild(document.createTextNode('\n'));
  }

  const rawText = sanitizeChordText(clone.textContent ?? '');
  const lines = rawText.split('\n');
  const out: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = (lines[i] ?? '').trimEnd();
    if (!line.includes(START_MARK)) {
      out.push(line);
      continue;
    }

    // Handle inline section prefix on the same line as marked chords, e.g. `[Intro] <b>G</b> <b>C/G</b>`
    const sectionPrefixMatch = line.match(/^(\s*\[([^\]]+)\])\s+(.*)$/);
    if (
      sectionPrefixMatch &&
      sectionPrefixMatch[2] &&
      sectionPrefixMatch[3]?.includes(START_MARK)
    ) {
      out.push(`[${sectionPrefixMatch[2].trim()}]`);
      out.push(sectionPrefixMatch[3].replace(/⟦CHORD:([^⟧]*)⟧/g, '[$1]').trim());
      continue;
    }

    const withoutChordMarkers = line
      .replace(/⟦CHORD:[^⟧]*⟧/g, '')
      .replace(/\(?[0-9]+x\)?/gi, '')
      .replace(/[|\s/xX\-–·.()]/g, '');
    const nextLine = lines[i + 1];
    const nextTrimmed = nextLine?.trim() ?? '';

    if (
      withoutChordMarkers.length === 0 &&
      nextLine !== undefined &&
      nextTrimmed.length > 0 &&
      !nextLine.includes(START_MARK) &&
      !/^\[.*\]$/.test(nextTrimmed)
    ) {
      out.push(mergeMarkedChordLineToChordPro(line, nextLine.trimEnd(), START_MARK, END_MARK));
      i += 1;
    } else {
      out.push(line.replace(/⟦CHORD:([^⟧]*)⟧/g, '[$1]'));
    }
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function importFromClipboardData(html: string | null, plainText: string): SmartImportResult {
  const warnings: string[] = [];

  if (html && /<(?:b|strong)\b/i.test(html) && typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const pre = doc.querySelector('pre') ?? doc.body;
    const contentChordPro = convertHtmlPreToChordPro(pre);

    if (contentChordPro.trim().length > 0) {
      const parsed = parseChordPro(contentChordPro);
      const detectedKey = detectKeyFromChordChart(parsed);
      return {
        contentChordPro,
        detectedKey,
        source: 'html',
        warnings,
      };
    }
  }

  const contentChordPro = normalizeImportedChordText(plainText);
  const parsed = parseChordPro(contentChordPro);
  const detectedKey = detectKeyFromChordChart(parsed);

  if (!detectedKey && contentChordPro.trim().length > 0) {
    warnings.push('Não foi possível identificar o tom automaticamente.');
  }

  return {
    contentChordPro,
    detectedKey,
    source: 'text',
    warnings,
  };
}

export function importFromUploadedFile(content: string, filename: string): SmartImportResult {
  const lower = filename.toLowerCase();
  const isChordProExt =
    lower.endsWith('.cho') || lower.endsWith('.pro') || lower.endsWith('.chordpro');
  const contentChordPro = isChordProExt
    ? serializeToChordPro(parseChordPro(content))
    : normalizeImportedChordText(content);

  const parsed = parseChordPro(contentChordPro);
  return {
    contentChordPro,
    detectedKey: detectKeyFromChordChart(parsed),
    source: 'file',
    warnings: [],
  };
}
