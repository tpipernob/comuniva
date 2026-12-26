import { describe, expect, it } from 'vitest';
import { importFromClipboardData, importFromUploadedFile } from './clipboard-importer';

describe('clipboard-importer', () => {
  it('extracts chords accurately from Cifra Club HTML <b>/<pre> tags without confusing A/E lyrics', () => {
    const html = `<pre>[Refrão]
<b>G</b>           <b>D/F#</b>
A casa é s<b>u</b>a e todo ser
<b>Em7</b>         <b>C7M</b>
E nós cantamos a Ti</pre>`;

    const result = importFromClipboardData(html, 'fallback');
    expect(result.source).toBe('html');
    expect(result.detectedKey).toBe('G');
    expect(result.contentChordPro).toContain('[Refrão]');
    expect(result.contentChordPro).toContain('[G]');
    expect(result.contentChordPro).toContain('[D/F#]');
    expect(result.contentChordPro).toContain('A casa é');
    expect(result.contentChordPro).not.toContain('[A] casa');
  });

  it('falls back to plain text conversion when HTML has no bold chord tags', () => {
    const plain = `Tom: C\n\nC       G\nSanto é o Senhor`;
    const result = importFromClipboardData('<p>Santo</p>', plain);
    expect(result.source).toBe('text');
    expect(result.detectedKey).toBe('C');
    expect(result.contentChordPro).toContain('[C]Santo');
  });

  it('imports .cho ChordPro files preserving directives and chords', () => {
    const fileContent = `{title: Teste}\n{key: D}\n\n[D]Grande é o Se[A]nhor`;
    const result = importFromUploadedFile(fileContent, 'grande.cho');
    expect(result.source).toBe('file');
    expect(result.detectedKey).toBe('D');
    expect(result.contentChordPro).toContain('[D]Grande é o Se[A]nhor');
  });

  it('handles modern div-wrapped HTML with zero-width spaces, inline [Intro], and trailing chords', () => {
    const html = `<pre><div class="kvMV">\u200B[Intro] <b>G</b>  <b>C/G</b>  <b>Em7</b>

\u200B[Primeira Parte]

</div><div class="kvMV">\u200B               <b>G</b>  <b>C/G</b>
\u200BMe esvazio de mim
</div></pre>`;

    const result = importFromClipboardData(html, '');
    expect(result.source).toBe('html');
    expect(result.detectedKey).toBe('G');
    expect(result.contentChordPro).not.toContain('\u200B');
    expect(result.contentChordPro).toContain('[Intro]\n[G]  [C/G]  [Em7]');
    expect(result.contentChordPro).toContain('[Primeira Parte]');
    expect(result.contentChordPro).toContain('[G]');
    expect(result.contentChordPro).toContain('[C/G]');
  });
});
