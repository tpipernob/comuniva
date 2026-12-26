import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  MUSICAL_KEYS,
  inferAccidentalForKey,
  mergeMarkedChordLineToChordPro,
  normalizeImportedChordText,
  parseChordPro,
  sanitizeChordText,
  serializeToChordPro,
  transposeChart,
  type ImportChordChartUrlResponseDto,
  type MusicalKey,
} from '@comuniva/shared';
import * as cheerio from 'cheerio';
import { AppException } from '../../common/errors/app.exception';
import { safeFetchHtml, type SafeFetchOptions } from './ssrf-guard';

type CheerioSelection = ReturnType<cheerio.CheerioAPI>;

const START_MARK = '⟦CHORD:';
const END_MARK = '⟧';

function toValidMusicalKey(raw: string | null | undefined): MusicalKey | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[^A-G#bm]/g, '');
  if ((MUSICAL_KEYS as readonly string[]).includes(cleaned)) {
    return cleaned as MusicalKey;
  }
  return null;
}

function isCifraClubUrl(urlString: string): boolean {
  try {
    const hostname = new URL(urlString).hostname.toLowerCase();
    return (
      hostname === 'cifraclub.com.br' ||
      hostname.endsWith('.cifraclub.com.br') ||
      hostname === 'cifraclub.com' ||
      hostname.endsWith('.cifraclub.com')
    );
  } catch {
    return false;
  }
}

/**
 * Converts an HTML `<pre>` block that marks chords with `<b>`/`<strong>` tags
 * directly into inline ChordPro text while keeping exact spacing, section headers,
 * and handling modern `<div class="kvMV">` wrappers and zero-width characters.
 */
function convertTaggedPreToChordPro($: cheerio.CheerioAPI, preEl: CheerioSelection): string {
  const html = preEl.html() ?? '';
  if (!/<(?:b|strong)\b/i.test(html)) {
    return normalizeImportedChordText(sanitizeChordText(preEl.text()));
  }

  // Convert HTML block breaks (`<br>`, `</div>`, `</p>`) and bold chord tags to unambiguous sentinels
  const rawHtml = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p)>/gi, '\n')
    .replace(/<(?:div|p)[^>]*>/gi, '')
    .replace(/<(?:b|strong)[^>]*>([\s\S]*?)<\/(?:b|strong)>/gi, (_match, inner: string) => {
      const chordText = sanitizeChordText(cheerio.load(inner).text()).trim();
      return chordText ? `${START_MARK}${chordText}${END_MARK}` : '';
    });

  const plainWithSentinels = sanitizeChordText(cheerio.load(`<div>${rawHtml}</div>`).text());
  const lines = plainWithSentinels.split('\n');
  const out: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    const line = rawLine.trimEnd();
    const hasSentinel = line.includes(START_MARK);

    if (!hasSentinel) {
      out.push(line);
      continue;
    }

    // Handle inline section prefix on the same line as marked chords, e.g. `[Intro] ⟦CHORD:G⟧  ⟦CHORD:C/G⟧`
    const sectionPrefixMatch = line.match(/^(\s*\[([^\]]+)\])\s+(.*)$/);
    if (
      sectionPrefixMatch &&
      sectionPrefixMatch[2] &&
      sectionPrefixMatch[3]?.includes(START_MARK)
    ) {
      const label = sectionPrefixMatch[2].trim();
      const rest = sectionPrefixMatch[3];
      out.push(`[${label}]`);
      const convertedRest = rest.replace(/⟦CHORD:([^⟧]*)⟧/g, '[$1]').trim();
      out.push(convertedRest);
      continue;
    }

    // Check if the line consists purely of marked chords (+ spaces, bars, repeat hints like `(2x)`)
    const strippedChords = line
      .replace(/⟦CHORD:[^⟧]*⟧/g, '')
      .replace(/\(?[0-9]+x\)?/gi, '')
      .replace(/[|\s/xX\-–·.()]/g, '');
    const nextLine = lines[i + 1];
    const nextTrimmed = nextLine?.trim() ?? '';

    if (
      strippedChords.length === 0 &&
      nextLine !== undefined &&
      nextTrimmed.length > 0 &&
      !nextLine.includes(START_MARK) &&
      !/^\[.*\]$/.test(nextTrimmed)
    ) {
      const merged = mergeMarkedChordLineToChordPro(line, nextLine.trimEnd(), START_MARK, END_MARK);
      out.push(merged);
      i += 1;
    } else {
      // Inline or chord-only line
      const converted = line.replace(/⟦CHORD:([^⟧]*)⟧/g, '[$1]');
      out.push(converted);
    }
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractCifraClubMetadata($: cheerio.CheerioAPI): {
  title: string | null;
  artist: string | null;
  originalKey: MusicalKey | null;
  capo: number;
} {
  let title: string | null = null;
  let artist: string | null = null;

  // Prefer og:title ("A Casa É Sua - Casa Worship - Cifra Club") which avoids sr-only badges & nav H2s
  const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() ?? '';
  if (ogTitle) {
    const cleanedOg = ogTitle.replace(/\s*-\s*Cifra Club\s*$/i, '').trim();
    const parts = cleanedOg.split(/\s+-\s+/);
    if (parts.length >= 2) {
      title = parts[0]?.trim() || null;
      artist = parts.slice(1).join(' - ').trim() || null;
    } else if (cleanedOg) {
      title = cleanedOg;
    }
  }

  if (!title) {
    const h1Clone = $('h1.t1').first().length
      ? $('h1.t1').first().clone()
      : $('h1').first().clone();
    h1Clone.find('.u-srOnly, .sr-only').remove();
    title = h1Clone.text().replace(/\s+/g, ' ').trim() || null;
  }

  if (!artist) {
    const legacyArtist =
      $('h2.t3 a').first().text().trim() || $('h2.t3').first().text().trim() || null;
    if (legacyArtist && !/^menu principal$/i.test(legacyArtist)) {
      artist = legacyArtist;
    }
  }

  // Key: legacy `#cifra_tom a` or modern sibling next to `button[aria-label="Diminuir tom"]`
  let keyRaw =
    $('#cifra_tom a').first().text().trim() ||
    $('[data-cy="song-key"]').first().text().trim() ||
    null;

  if (!keyRaw) {
    const decBtn = $('button[aria-label="Diminuir tom"]').first();
    if (decBtn.length) {
      keyRaw = decBtn.next().text().trim() || null;
    }
  }

  const originalKey = toValidMusicalKey(keyRaw);

  // Capo: legacy `#cifra_capo` or modern `Capotraste` row
  let capo = 0;
  let capoText = $('#cifra_capo').first().text().trim();
  if (!capoText) {
    const capoLabel = $('p')
      .filter((_i, el) => $(el).text().trim().toLowerCase() === 'capotraste')
      .first();
    if (capoLabel.length) {
      capoText =
        capoLabel.closest('button, li, div').parent().text().trim() ||
        capoLabel.parent().parent().text().trim();
    }
  }
  const capoMatch =
    capoText.match(/(\d{1,2})\s*[ªa°]?\s*casa/i) ??
    capoText.match(/capo(?:traste)?(?:\s+na)?\s+(\d{1,2})/i);
  if (capoMatch && capoMatch[1]) {
    const parsedCapo = Number.parseInt(capoMatch[1], 10);
    if (parsedCapo >= 0 && parsedCapo <= 12) {
      capo = parsedCapo;
    }
  }

  return { title, artist, originalKey, capo };
}

@Injectable()
export class UrlImporterService {
  async importFromUrl(
    url: string,
    fetchOptions?: SafeFetchOptions,
  ): Promise<ImportChordChartUrlResponseDto> {
    const { finalUrl, html } = await safeFetchHtml(url, fetchOptions);
    const $ = cheerio.load(html);
    const warnings: string[] = [];

    if (isCifraClubUrl(finalUrl)) {
      const meta = extractCifraClubMetadata($);
      let { originalKey } = meta;

      const pre = $('pre').first();
      if (!pre.length || !pre.text().trim()) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Não encontramos o bloco da cifra nesta página. O site pode exigir JavaScript ou ter bloqueado o acesso — use a aba "Colar Inteligente".',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      let contentChordPro = convertTaggedPreToChordPro($, pre);
      if (!originalKey) {
        const keyInText = sanitizeChordText(pre.text()).match(/tom\s*:\s*([A-G][#b]?m?)/i);
        originalKey = toValidMusicalKey(keyInText?.[1]);
      }

      if (!contentChordPro) {
        throw new AppException(
          ErrorCode.BAD_REQUEST,
          'Não foi possível extrair os acordes da página. Use a aba "Colar Inteligente".',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      // Normalize capo shapes to concert pitch matching `originalKey` so keyboard/bass
      // see concert pitch and guitarists with capo enabled see the exact original shapes.
      if (originalKey && meta.capo > 0) {
        const accidental = inferAccidentalForKey(originalKey);
        const concertDoc = transposeChart(parseChordPro(contentChordPro), meta.capo, accidental);
        contentChordPro = serializeToChordPro(concertDoc);
        warnings.push(
          `Capotraste detectado na ${meta.capo}ª casa: os acordes foram convertidos para o tom real (${originalKey}). Ative o capo ${meta.capo}ª no visualizador para ver as formas originais.`,
        );
      }

      if (!originalKey) {
        warnings.push(
          'Não foi possível detectar o tom original automaticamente. Confira antes de salvar.',
        );
      }

      return {
        sourceUrl: finalUrl,
        provider: 'cifraclub',
        title: meta.title,
        artist: meta.artist,
        originalKey,
        capo: meta.capo,
        contentChordPro,
        warnings,
      };
    }

    // Generic fallback extractor: pick the largest <pre> block on the page
    let largestPre: CheerioSelection | null = null;
    let largestLen = 0;
    $('pre').each((_idx, el) => {
      const node = $(el);
      const len = node.text().trim().length;
      if (len > largestLen) {
        largestLen = len;
        largestPre = node;
      }
    });

    if (!largestPre || largestLen === 0) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Não encontramos nenhum bloco de cifra (<pre>) nesta página. Copie a cifra no navegador e use a aba "Colar Inteligente".',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const title = $('h1').first().text().trim() || $('title').first().text().trim() || null;
    const contentChordPro = convertTaggedPreToChordPro($, largestPre);
    warnings.push(
      'Cifra importada usando o extrator genérico. Revise o alinhamento e os metadados antes de salvar.',
    );

    return {
      sourceUrl: finalUrl,
      provider: 'generic',
      title,
      artist: null,
      originalKey: null,
      capo: 0,
      contentChordPro,
      warnings,
    };
  }
}
