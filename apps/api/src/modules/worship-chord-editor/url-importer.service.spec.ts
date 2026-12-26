import { UrlImporterService } from './url-importer.service';

describe('UrlImporterService', () => {
  const service = new UrlImporterService();
  const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

  it('extracts title, artist, key, capo, and chords from legacy Cifra Club HTML', async () => {
    const html = `
      <html>
        <body>
          <h1 class="t1">A Casa É Sua</h1>
          <h2 class="t3"><a href="/casa-worship/">Casa Worship</a></h2>
          <span id="cifra_tom"><a>G</a></span>
          <span id="cifra_capo">Capotraste na 2ª casa</span>
          <pre>[Refrão]
<b>G</b>           <b>D/F#</b>
Essa casa é sua casa
<b>Em7</b>                 <b>C7M</b>
A paz e a graça vêm aqui</pre>
        </body>
      </html>
    `;

    const result = await service.importFromUrl(
      'https://www.cifraclub.com.br/casa-worship/a-casa-e-sua/',
      {
        lookupFn: publicLookup,
        fetchFn: async () => new Response(html, { status: 200 }),
      },
    );

    expect(result.provider).toBe('cifraclub');
    expect(result.title).toBe('A Casa É Sua');
    expect(result.artist).toBe('Casa Worship');
    expect(result.originalKey).toBe('G');
    expect(result.capo).toBe(2);
    // Normalized by +capo (+2) to concert pitch matching originalKey G
    expect(result.contentChordPro).toContain('[Refrão]');
    expect(result.contentChordPro).toContain('[A]Essa casa é [E/G#]sua casa');
  });

  it('extracts modern 2026 Cifra Club HTML with kvMV divs, zero-width chars, og:title, and capo', async () => {
    const html = `
      <html>
        <head>
          <meta property="og:title" content="A Casa É Sua - Casa Worship - Cifra Club" />
        </head>
        <body>
          <h1><span>A Casa É </span><span>Sua</span><span class="u-srOnly"> (Cifra verificada)</span></h1>
          <h2>Menu principal</h2>
          <div>
            <button aria-label="Diminuir tom">-</button>
            <span><p>Ab</p></span>
            <button aria-label="Aumentar tom">+</button>
          </div>
          <ul>
            <li><button><div><p>Capotraste</p></div><span><p>1ª casa</p></span></button></li>
          </ul>
          <pre class="_crVx"><div class="kvMV">\u200B[Intro] <b data-chord-name="G">G</b>  <b data-chord-name="C/G">C/G</b>  <b data-chord-name="Em7">Em7</b>

\u200B[Primeira Parte]

</div><div class="kvMV">\u200B            <b data-chord-name="G">G</b>
\u200BVocê é bem-vindo aqui
</div><div class="kvMV">\u200B               <b data-chord-name="G">G</b>  <b data-chord-name="C/G">C/G</b>
\u200BMe esvazio de mim
</div></pre>
        </body>
      </html>
    `;

    const result = await service.importFromUrl(
      'https://www.cifraclub.com.br/casa-worship/a-casa-e-sua/',
      {
        lookupFn: publicLookup,
        fetchFn: async () => new Response(html, { status: 200 }),
      },
    );

    expect(result.provider).toBe('cifraclub');
    expect(result.title).toBe('A Casa É Sua');
    expect(result.artist).toBe('Casa Worship');
    expect(result.originalKey).toBe('Ab');
    expect(result.capo).toBe(1);
    expect(result.contentChordPro).not.toContain('\u200B');
    expect(result.contentChordPro).toContain('[Intro]');
    expect(result.contentChordPro).toContain('[Ab]  [Db/Ab]  [Fm7]');
    expect(result.contentChordPro).toContain('[Primeira Parte]');
    expect(result.contentChordPro).toContain('[Ab]');
    expect(result.contentChordPro).toContain('[Db/Ab]');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('falls back to generic <pre> extractor for other websites', async () => {
    const html = `
      <html>
        <head><title>Cântico Simples</title></head>
        <body>
          <h1>Cântico Simples</h1>
          <pre>C        G
Santo é o Senhor</pre>
        </body>
      </html>
    `;

    const result = await service.importFromUrl('https://example.org/cantico', {
      lookupFn: publicLookup,
      fetchFn: async () => new Response(html, { status: 200 }),
    });

    expect(result.provider).toBe('generic');
    expect(result.title).toBe('Cântico Simples');
    expect(result.contentChordPro).toContain('[C]Santo');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('returns friendly error when page has no <pre> block', async () => {
    const html = '<html><body><p>Sem cifra</p></body></html>';

    await expect(
      service.importFromUrl('https://example.org/sem-cifra', {
        lookupFn: publicLookup,
        fetchFn: async () => new Response(html, { status: 200 }),
      }),
    ).rejects.toThrow(/Colar Inteligente/i);
  });
});
