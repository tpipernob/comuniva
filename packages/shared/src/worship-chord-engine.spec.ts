import { describe, expect, it } from 'vitest';
import {
  applyChartCustomization,
  buildSectionedChart,
  computeEffectiveSemitones,
  detectKeyFromChordChart,
  extractCompactChart,
  extractCompactFromCustomizedChart,
  extractPlainLyrics,
  extractPlainLyricsFromCustomizedChart,
  getSemitoneDistance,
  hasActiveChartCustomization,
  isChordToken,
  mergeMarkedChordLineToChordPro,
  normalizeAnchorText,
  normalizeImportedChordText,
  parseChordPro,
  parseChordsOverWords,
  parsePlainLyricsSections,
  sanitizeChordText,
  serializeLineToChordAndLyricPair,
  serializeToChordPro,
  serializeToChordsOverWords,
  stripSectionHeadersFromLyrics,
  stripTabBlocks,
  transposeChart,
  transposeChordSymbol,
  transposeMusicalKey,
} from './worship-chord-engine';

describe('worship-chord-engine', () => {
  describe('isChordToken & Brazilian chord recognition', () => {
    it('recognizes standard and Brazilian chords', () => {
      const validChords = [
        'C',
        'G',
        'Am',
        'F#m',
        'Bb',
        'C7M',
        'G7+',
        'A4',
        'D7/4',
        'Dm7(b5)',
        'Dm7(5-)',
        'F#°',
        'D#º',
        'Bº',
        'Bdim',
        'Caug',
        'Em7(9)',
        'D/F#',
        'Bbm7(9)/Ab',
        'G7(4/9)',
        'C7M(9/11)',
        'A7(4/9)/G',
      ];
      for (const chord of validChords) {
        expect(isChordToken(chord), `expected ${chord} to be recognized`).toBe(true);
      }
    });

    it('rejects regular Portuguese words', () => {
      for (const word of ['casa', 'Senhor', 'Jesus', 'Refrão', 'Verso', 'amor', 'glória']) {
        expect(isChordToken(word), `expected ${word} to be rejected`).toBe(false);
      }
    });
  });

  describe('transposeChordSymbol & key math', () => {
    it('transposes Brazilian chords preserving suffix style and bass', () => {
      expect(transposeChordSymbol('C7M', 2, 'sharp')).toBe('D7M');
      expect(transposeChordSymbol('G7+', 2, 'sharp')).toBe('A7+');
      expect(transposeChordSymbol('A4', 2, 'sharp')).toBe('B4');
      expect(transposeChordSymbol('Dm7(b5)', 2, 'sharp')).toBe('Em7(b5)');
      expect(transposeChordSymbol('F#°', 2, 'sharp')).toBe('G#°');
      expect(transposeChordSymbol('D#º', 2, 'sharp')).toBe('Fº');
      expect(transposeChordSymbol('D/F#', 2, 'sharp')).toBe('E/G#');
      expect(transposeChordSymbol('Em7(9)', 2, 'sharp')).toBe('F#m7(9)');
      expect(transposeChordSymbol('G7(4/9)', 2, 'sharp')).toBe('A7(4/9)');
    });

    it('respects sharp vs flat accidental preference', () => {
      expect(transposeChordSymbol('G', 1, 'sharp')).toBe('G#');
      expect(transposeChordSymbol('G', 1, 'flat')).toBe('Ab');
      expect(transposeChordSymbol('F', 1, 'flat')).toBe('Gb');
      expect(transposeChordSymbol('D/F#', 1, 'flat')).toBe('Eb/G');
    });

    it('computes semitone distance and effective capo transposition', () => {
      expect(getSemitoneDistance('G', 'A')).toBe(2);
      expect(getSemitoneDistance('C', 'B')).toBe(-1);
      expect(transposeMusicalKey('G', 2, 'sharp')).toBe('A');
      expect(transposeMusicalKey('C', -2, 'flat')).toBe('Bb');
      expect(computeEffectiveSemitones('G', 'A', 2)).toBe(0);
    });
  });

  describe('ChordPro & Chords-over-Words parsing and round-trip', () => {
    it('parses ChordPro metadata, sections, inline chords and tabs', () => {
      const input = [
        '{title: A Casa É Sua}',
        '{artist: Casa Worship}',
        '{key: G}',
        '{capo: 2}',
        '{tempo: 72}',
        '{time: 4/4}',
        '',
        '[Refrão]',
        '[G]Essa casa é [D/F#]sua casa',
        'Nós dei[Em7]xamos ela pra Vo[C7M]cê',
        '',
        '{start_of_tab}',
        'e|---3---2---|',
        'B|---3---3---|',
        '{end_of_tab}',
      ].join('\n');

      const doc = parseChordPro(input);
      expect(doc.metadata).toEqual({
        title: 'A Casa É Sua',
        artist: 'Casa Worship',
        key: 'G',
        capo: 2,
        bpm: 72,
        timeSignature: '4/4',
      });
      expect(doc.lines.some((line) => line.type === 'section' && line.label === 'Refrão')).toBe(
        true,
      );
      expect(doc.lines.some((line) => line.type === 'tab')).toBe(true);

      const serialized = serializeToChordPro(doc);
      expect(serialized).toContain('[G]Essa casa é [D/F#]sua casa');
      expect(serialized).toContain('{start_of_tab}');
      expect(detectKeyFromChordChart(doc)).toBe('G');
    });

    it('converts Cifra Club chords-over-words to ChordPro and back cleanly', () => {
      const cifraClubText = [
        'Tom: G',
        '',
        '[Intro] ',
        'G  D/F#  Em7  C7M',
        '',
        '[Refrão]',
        'G           D/F#',
        'Essa casa é sua casa',
        'Em7                   C7M',
        'A paz e a graça vêm aqui',
      ].join('\n');

      const doc = parseChordsOverWords(cifraClubText);
      expect(doc.metadata.key).toBe('G');

      const chordPro = serializeToChordPro(doc);
      expect(chordPro).toContain('[Refrão]');
      expect(chordPro).toContain('[G]Essa casa é [D/F#]sua casa');

      const overWords = serializeToChordsOverWords(doc);
      expect(overWords).toContain('Essa casa é sua casa');
      expect(overWords).toContain('G');
      expect(overWords).toContain('D/F#');
    });

    it('does not misclassify Portuguese lyric lines starting with A/E as chords', () => {
      const text = ['A verdadeira paz só tem aquele', 'E saltar as muralhas'].join('\n');
      const doc = parseChordsOverWords(text);
      const plain = extractPlainLyrics(doc);
      expect(plain).toContain('A verdadeira paz só tem aquele');
      expect(plain).toContain('E saltar as muralhas');
      expect(extractCompactChart(doc)).toHaveLength(0);
    });

    it('recognizes standalone column-0 A chord and ABNT2 D#º diminished chord above lyrics', () => {
      const text = [
        'A',
        'A verdadeira paz só tem aquele',
        '    D             D#º',
        'Que vem do nosso Senhor',
      ].join('\n');

      const doc = parseChordsOverWords(text);
      const compact = extractCompactChart(doc);
      expect(compact).toEqual([{ section: null, chordLines: ['A', 'D  D#º'] }]);

      const transposed = transposeChart(doc, 2, 'sharp');
      expect(extractCompactChart(transposed)).toEqual([
        { section: null, chordLines: ['B', 'E  Fº'] },
      ]);
    });

    it('extracts compact chord chart, plain lyrics, transposed chart and strips tabs', () => {
      const input = [
        '[Intro]',
        '[G] [D/F#] [Em7] [C7M]',
        '',
        '[Verso]',
        '[G]Você é bem-[D/F#]vindo aqui',
        '{comment: Só violão}',
        '{start_of_tab}',
        'e|--3--2--|',
        '{end_of_tab}',
      ].join('\n');

      const doc = parseChordPro(input);
      const transposed = transposeChart(doc, 2, 'sharp');
      expect(serializeToChordPro(transposed)).toContain('[A]Você é bem-[E/G#]vindo aqui');

      const withoutTabs = stripTabBlocks(doc);
      expect(withoutTabs.lines.some((l) => l.type === 'tab')).toBe(false);

      const compact = extractCompactChart(doc);
      expect(compact).toEqual([
        { section: 'Intro', chordLines: ['G  D/F#  Em7  C7M'] },
        { section: 'Verso', chordLines: ['G  D/F#'] },
      ]);

      const lyrics = extractPlainLyrics(doc);
      expect(lyrics).toBe('[Verso]\nVocê é bem-vindo aqui');
    });

    it('cleans excess blank lines, omits instrumental sections, and strips headers for copying', () => {
      const input = [
        '[Intro]',
        '[G] [D] [Em] [C]',
        '',
        '[Verso]',
        '',
        '[G]A   alegria   está  no coração ,',
        '',
        '[D]De quem   já conhece a Jesus',
        '|  |',
        '(2x)',
        '',
        '[Solo]',
        '[Em] [C]',
        '',
        '[Refrão]',
        '[G]Aleluia ,  aleluia',
        '',
        '[Fim da repetição]',
      ].join('\n');

      const doc = parseChordPro(input);
      const formatted = extractPlainLyrics(doc);
      expect(formatted).toBe(
        '[Verso]\nA alegria está no coração,\nDe quem já conhece a Jesus\n\n[Refrão]\nAleluia, aleluia',
      );

      expect(extractPlainLyrics(doc, { includeSectionHeaders: false })).toBe(
        'A alegria está no coração,\nDe quem já conhece a Jesus\n\nAleluia, aleluia',
      );

      expect(parsePlainLyricsSections(formatted)).toEqual([
        {
          label: 'Verso',
          lines: ['A alegria está no coração,', 'De quem já conhece a Jesus'],
        },
        {
          label: 'Refrão',
          lines: ['Aleluia, aleluia'],
        },
      ]);

      expect(stripSectionHeadersFromLyrics(formatted)).toBe(
        'A alegria está no coração,\nDe quem já conhece a Jesus\n\nAleluia, aleluia',
      );
    });

    it('detects input format in normalizeImportedChordText', () => {
      const chordPro = normalizeImportedChordText('[G]Santo [D]é o [Em]Senhor');
      expect(chordPro).toBe('[G]Santo [D]é o [Em]Senhor');

      const overWords = normalizeImportedChordText('G       D\nSanto é o Senhor');
      expect(overWords).toContain('[G]Santo');
      expect(overWords).toContain('[D]o Senhor');
    });

    it('sanitizes zero-width chars, handles inline [Intro] chords, and preserves trailing chords', () => {
      const realSnippet = [
        '\u200B[Intro] G  C/G  Em7  G/B  C9',
        '',
        '\u200B[Primeira Parte]',
        '',
        '\u200B               G  C/G',
        '\u200BMe esvazio de mim',
      ].join('\n');

      expect(sanitizeChordText(realSnippet)).not.toContain('\u200B');

      const doc = parseChordsOverWords(realSnippet);
      expect(doc.lines.some((l) => l.type === 'section' && l.label === 'Intro')).toBe(true);
      expect(doc.lines.some((l) => l.type === 'section' && l.label === 'Primeira Parte')).toBe(
        true,
      );

      const chordPro = serializeToChordPro(doc);
      expect(chordPro).toContain('[Intro]\n[G] [C/G] [Em7] [G/B] [C9]');
      expect(chordPro).toContain('[G]');
      expect(chordPro).toContain('[C/G]');

      const reparsed = parseChordPro(chordPro);
      const lyricLine = reparsed.lines.find(
        (l) => l.type === 'lyric' && l.tokens.some((t) => t.lyrics.includes('Me esvazio')),
      );
      expect(lyricLine?.type).toBe('lyric');
      if (lyricLine?.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(lyricLine.tokens);
        expect(pair.hasChords).toBe(true);
        expect(pair.lyricLine).toBe('Me esvazio de mim');
        expect(pair.chordLine).toContain('G  C/G');
      }

      const merged = mergeMarkedChordLineToChordPro(
        '               ⟦CHORD:G⟧  ⟦CHORD:C/G⟧',
        'Me esvazio de mim',
      );
      expect(merged).toContain('[G]');
      expect(merged).toContain('[C/G]');
    });
  });

  describe('section anchoring & personal chart customizations', () => {
    it('builds stable keys invariant to transposition and handles repeated labels', () => {
      const input = [
        '[G]Intro sem titulo',
        '',
        '[Refrão]',
        '[G]Santo é o Senhor',
        '[D]Santo é o Senhor',
        '',
        '[Refrão]',
        '[G]Santo é o Senhor',
        '[C] [D]',
        '{comment: Só voz}',
        '{start_of_tab}',
        'e|--3--|',
        '{end_of_tab}',
      ].join('\n');

      const originalDoc = parseChordPro(input);
      const transposedDoc = transposeChart(originalDoc, 3, 'flat');

      const origSections = buildSectionedChart(originalDoc);
      const transSections = buildSectionedChart(transposedDoc);

      expect(origSections.map((s) => s.sectionKey)).toEqual([
        '__intro__#1',
        'refrao#1',
        'refrao#2',
      ]);
      expect(transSections.map((s) => s.sectionKey)).toEqual(origSections.map((s) => s.sectionKey));
      expect(origSections[1]?.lines.map((l) => l.lineKey)).toEqual([
        'santo e o senhor#1',
        'santo e o senhor#2',
        '',
      ]);
      expect(transSections[1]?.lines.map((l) => l.lineKey)).toEqual(
        origSections[1]?.lines.map((l) => l.lineKey),
      );
      expect(origSections[2]?.lines.map((l) => l.lineKey)).toEqual([
        'santo e o senhor#1',
        '__inst__#1',
        '__comment__:so voz#1',
        '__tab__#1',
      ]);
      expect(normalizeAnchorText('  Pré-Refrão  ')).toBe('pre-refrao');
    });

    it('applies hiding, highlights, notes, reordering, appends new sections, and counts orphans', () => {
      const input = [
        '[Intro]',
        '[G] [D]',
        '[Verso]',
        '[G]Primeira linha',
        '[D]Segunda linha',
        '[Refrão]',
        '[Em]Glória a Deus',
        '[Ponte]',
        '[C]Nova ponte adicionada',
      ].join('\n');

      const doc = parseChordPro(input);
      const config = {
        sectionOrder: ['refrao#1', 'intro#1', 'secao_removida#1'],
        sections: {
          'refrao#1': {
            highlight: 'amber' as const,
            note: 'Repetir 2x',
          },
          'verso#1': {
            hidden: true,
            lines: {
              'linha removida#1': { hidden: true },
            },
          },
          'intro#1': {
            lines: {
              '__inst__#1': { highlight: 'sky' as const },
            },
          },
          'secao_removida#1': {
            hidden: true,
          },
        },
      };

      expect(hasActiveChartCustomization(null)).toBe(false);
      expect(hasActiveChartCustomization({ sectionOrder: [], sections: {} })).toBe(false);
      expect(hasActiveChartCustomization(config)).toBe(true);

      const customized = applyChartCustomization(doc, config);
      expect(customized.hasCustomOrder).toBe(true);
      expect(customized.sections.map((s) => s.sectionKey)).toEqual([
        'refrao#1',
        'intro#1',
        'verso#1',
        'ponte#1',
      ]);
      expect(customized.sections[0]?.highlight).toBe('amber');
      expect(customized.sections[0]?.note).toBe('Repetir 2x');
      expect(customized.sections[1]?.lines[0]?.highlight).toBe('sky');
      expect(customized.sections[2]?.hidden).toBe(true);
      expect(customized.orphanedSectionKeys).toEqual(['secao_removida#1']);
      expect(customized.orphanedLineCount).toBe(1);

      const compact = extractCompactFromCustomizedChart(customized);
      expect(compact.map((s) => s.section)).toEqual(['Refrão', 'Intro', 'Ponte']);
      expect(compact[0]?.note).toBe('Repetir 2x');

      const lyrics = extractPlainLyricsFromCustomizedChart(customized);
      expect(lyrics.map((s) => s.section)).toEqual(['Refrão', 'Ponte']);
      expect(lyrics[0]?.lines[0]?.text).toBe('Glória a Deus');
    });
  });
});
