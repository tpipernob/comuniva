import { describe, expect, it, vi } from 'vitest';
import { exportServiceChartsPdf, exportSongChartPdf } from './pdf-exporter';

const mockSave = vi.fn();
const mockAddPage = vi.fn();
const mockText = vi.fn();
const mockLine = vi.fn();
const mockSetFillColor = vi.fn();
const mockRect = vi.fn();
const mockSetFontSize = vi.fn();

vi.mock('jspdf', () => ({
  jsPDF: class MockJsPdf {
    internal = {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297,
      },
    };
    setFont = vi.fn();
    setFontSize = mockSetFontSize;
    setTextColor = vi.fn();
    setDrawColor = vi.fn();
    setFillColor = mockSetFillColor;
    rect = mockRect;
    splitTextToSize = (text: string) => text.split('\n');
    text = mockText;
    line = mockLine;
    addPage = mockAddPage;
    save = mockSave;
  },
}));

describe('pdf-exporter', () => {
  it('exports a single song PDF with sanitized filename', async () => {
    mockSave.mockClear();
    const filename = await exportSongChartPdf({
      title: 'A Casa É Sua',
      artist: 'Casa Worship',
      contentChordPro: '[Refrão]\n[G]Essa casa é [D/F#]sua casa',
      originalKey: 'G',
      targetKey: 'A',
      capo: 2,
      bpm: 72,
      timeSignature: '4/4',
      viewMode: 'full',
      columns: 2,
      accidental: 'sharp',
      showTabs: true,
    });

    expect(filename).toBe('a-casa-e-sua-a.pdf');
    expect(mockSave).toHaveBeenCalledWith('a-casa-e-sua-a.pdf');
  });

  it('exports a service booklet PDF with index page and 1 page per song', async () => {
    mockSave.mockClear();
    mockAddPage.mockClear();

    const filename = await exportServiceChartsPdf({
      service: {
        serviceId: 'svc-1',
        title: 'Culto Domingo',
        serviceDate: '2026-12-27',
        startTime: '19:00',
        scheduleStatus: 'PUBLISHED',
        ministers: [{ teamMemberId: 'tm-1', personId: 'p-1', memberName: 'Ana Paula' }],
        items: [
          {
            itemId: 'i-1',
            songId: 's-1',
            position: 1,
            title: 'Música 1',
            artist: null,
            musicalKey: 'A',
            notes: null,
            referenceUrl: null,
            chart: {
              id: 'c-1',
              churchId: 'ch-1',
              songId: 's-1',
              contentChordPro: '[G]Teste',
              originalKey: 'G',
              bpm: null,
              timeSignature: null,
              capo: 0,
              sourceUrl: null,
              version: 1,
              updatedByUserId: null,
              updatedByName: null,
              createdAt: '2026-12-26T12:00:00.000Z',
              updatedAt: '2026-12-26T12:00:00.000Z',
            },
            customization: null,
            tablatures: [],
          },
        ],
      },
      viewMode: 'compact',
      columns: 1,
      accidental: 'sharp',
      showTabs: false,
    });

    expect(filename).toBe('repertorio-2026-12-27-culto-domingo.pdf');
    expect(mockAddPage).toHaveBeenCalledTimes(1);
    expect(mockSave).toHaveBeenCalledWith('repertorio-2026-12-27-culto-domingo.pdf');
  });

  it('applies personal customization (hidden sections, highlights, notes) when provided', async () => {
    mockText.mockClear();
    mockSetFillColor.mockClear();
    mockRect.mockClear();

    await exportSongChartPdf({
      title: 'Teste Custom',
      artist: null,
      contentChordPro: '[Verso]\n[G]Parte oculta\n[Refrão]\n[D]Parte destacada',
      originalKey: 'G',
      targetKey: 'G',
      capo: 0,
      bpm: null,
      timeSignature: null,
      viewMode: 'full',
      columns: 1,
      accidental: 'sharp',
      showTabs: true,
      customizationConfig: {
        sectionOrder: ['refrao#1'],
        sections: {
          'verso#1': { hidden: true },
          'refrao#1': { highlight: 'amber', note: 'Repetir 2x' },
        },
      },
    });

    const printedTexts = mockText.mock.calls.map((c) => String(c[0]));
    expect(printedTexts.some((t) => t.includes('Parte oculta'))).toBe(false);
    expect(printedTexts.some((t) => t.includes('Repetir 2x'))).toBe(true);
    expect(printedTexts.some((t) => t.includes('Parte destacada'))).toBe(true);
    expect(mockSetFillColor).toHaveBeenCalled();
    expect(mockRect).toHaveBeenCalled();
  });

  it('balances 4 sections across left and right columns on a single page in 2-column mode', async () => {
    mockText.mockClear();
    mockAddPage.mockClear();

    await exportSongChartPdf({
      title: 'Música Balanceada',
      artist: null,
      contentChordPro: [
        '[Verso 1]',
        '[G]Linha 1 do verso 1',
        '[D]Linha 2 do verso 1',
        '[Refrão]',
        '[Em]Linha 1 do refrão',
        '[C]Linha 2 do refrão',
        '[Verso 2]',
        '[G]Linha 1 do verso 2',
        '[D]Linha 2 do verso 2',
        '[Ponte]',
        '[Am]Linha 1 da ponte',
        '[D]Linha 2 da ponte',
      ].join('\n'),
      originalKey: 'G',
      targetKey: 'G',
      capo: 0,
      bpm: null,
      timeSignature: null,
      viewMode: 'full',
      columns: 2,
      accidental: 'sharp',
      showTabs: true,
    });

    expect(mockAddPage).not.toHaveBeenCalled();
    const xs = mockText.mock.calls.map((c) => Number(c[1]));
    expect(xs.some((x) => x < 50)).toBe(true);
    expect(xs.some((x) => x > 100)).toBe(true);
  });

  it('supports 2 columns in lyrics mode as well', async () => {
    mockText.mockClear();
    mockAddPage.mockClear();

    await exportSongChartPdf({
      title: 'Somente Letra 2 Col',
      artist: null,
      contentChordPro: ['[Verso 1]', '[G]Primeira estrofe', '[Refrão]', '[D]Segunda estrofe'].join(
        '\n',
      ),
      originalKey: 'G',
      targetKey: 'G',
      capo: 0,
      bpm: null,
      timeSignature: null,
      viewMode: 'lyrics',
      columns: 2,
      accidental: 'sharp',
      showTabs: true,
    });

    expect(mockAddPage).not.toHaveBeenCalled();
    const xs = mockText.mock.calls.map((c) => Number(c[1]));
    expect(xs.some((x) => x > 100)).toBe(true);
  });

  it('auto-scales font size down for long lines in 2-column mode', async () => {
    mockSetFontSize.mockClear();
    const longLine = 'A'.repeat(65);

    await exportSongChartPdf({
      title: 'Linhas Longas',
      artist: null,
      contentChordPro: `[Verso]\n[G]${longLine}`,
      originalKey: 'G',
      targetKey: 'G',
      capo: 0,
      bpm: null,
      timeSignature: null,
      viewMode: 'full',
      columns: 2,
      accidental: 'sharp',
      showTabs: true,
    });

    const fontSizes = mockSetFontSize.mock.calls.map((c) => Number(c[0]));
    expect(fontSizes.some((size) => size > 0 && size < 7.5)).toBe(true);
  });

  it('uses larger readable font sizes when content fits comfortably', async () => {
    mockSetFontSize.mockClear();
    await exportSongChartPdf({
      title: 'Música Curta 1 Col',
      artist: null,
      contentChordPro: '[Verso]\n[G]Essa casa é sua casa',
      originalKey: 'G',
      targetKey: 'G',
      capo: 0,
      bpm: null,
      timeSignature: null,
      viewMode: 'full',
      columns: 1,
      accidental: 'sharp',
      showTabs: true,
    });

    const singleColSizes = mockSetFontSize.mock.calls.map((c) => Number(c[0]));
    expect(singleColSizes.some((size) => size === 11.5)).toBe(true);

    mockSetFontSize.mockClear();
    await exportSongChartPdf({
      title: 'Música Curta 2 Col',
      artist: null,
      contentChordPro: '[Verso 1]\n[G]Essa casa é sua\n[Refrão]\n[D]Glória ao Senhor',
      originalKey: 'G',
      targetKey: 'G',
      capo: 0,
      bpm: null,
      timeSignature: null,
      viewMode: 'full',
      columns: 2,
      accidental: 'sharp',
      showTabs: true,
    });

    const twoColSizes = mockSetFontSize.mock.calls.map((c) => Number(c[0]));
    expect(twoColSizes.some((size) => size >= 10 && size <= 10.5)).toBe(true);
  });

  it('exports tablatures-only PDF and appends transposed tablatures when includeTablatures is enabled', async () => {
    const sampleTab = {
      id: 'tab-1',
      churchId: 'ch-1',
      songId: 's-1',
      instrument: 'GUITAR_6' as const,
      tuning: 'STANDARD' as const,
      part: 'INTRO' as const,
      partLabel: null,
      baseKey: 'G' as const,
      notes: 'Delay pontuado',
      displayOrder: 0,
      content: {
        version: 1 as const,
        columns: [{ type: 'step' as const, notes: { '0': { fret: 3 } } }],
      },
      createdByUserId: null,
      updatedByUserId: null,
      updatedByName: null,
      createdAt: '2026-12-31T10:00:00.000Z',
      updatedAt: '2026-12-31T10:00:00.000Z',
    };

    mockText.mockClear();
    mockSave.mockClear();
    mockAddPage.mockClear();

    const tabOnlyFile = await exportSongChartPdf({
      title: 'A Casa É Sua',
      artist: 'Casa Worship',
      contentChordPro: '[G]Essa casa',
      originalKey: 'G',
      targetKey: 'A',
      capo: 0,
      bpm: 72,
      timeSignature: '4/4',
      viewMode: 'full',
      columns: 1,
      accidental: 'sharp',
      showTabs: true,
      tablatures: [sampleTab],
      tablaturesOnly: true,
    });

    expect(tabOnlyFile).toBe('a-casa-e-sua-a-tablaturas.pdf');
    expect(mockAddPage).not.toHaveBeenCalled();
    const tabOnlyTexts = mockText.mock.calls.map((c) => String(c[0]));
    expect(tabOnlyTexts.some((t) => t.includes('A Casa É Sua — Tablaturas'))).toBe(true);
    expect(tabOnlyTexts.some((t) => t.includes('e|-5--|'))).toBe(true);

    mockText.mockClear();
    mockAddPage.mockClear();

    await exportSongChartPdf({
      title: 'A Casa É Sua',
      artist: 'Casa Worship',
      contentChordPro: '[G]Essa casa',
      originalKey: 'G',
      targetKey: 'A',
      capo: 0,
      bpm: 72,
      timeSignature: '4/4',
      viewMode: 'full',
      columns: 1,
      accidental: 'sharp',
      showTabs: true,
      tablatures: [sampleTab],
      includeTablatures: true,
    });

    expect(mockAddPage).toHaveBeenCalledTimes(1);
    const combinedTexts = mockText.mock.calls.map((c) => String(c[0]));
    expect(combinedTexts.some((t) => t.includes('Essa casa'))).toBe(true);
    expect(combinedTexts.some((t) => t.includes('e|-5--|'))).toBe(true);
  });
});
