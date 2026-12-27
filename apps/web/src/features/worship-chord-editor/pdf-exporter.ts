import {
  applyChartCustomization,
  computeEffectiveSemitones,
  extractCompactFromCustomizedChart,
  extractPlainLyricsFromCustomizedChart,
  parseChordPro,
  serializeLineToChordAndLyricPair,
  stripTabBlocks,
  transposeChart,
  transposeMusicalKey,
  type AccidentalPreference,
  type ChartCustomizationConfig,
  type ChordChartViewMode,
  type MusicalKey,
  type WorshipServiceChartsResponseDto,
} from '@comuniva/shared';
import { getHighlightStyle } from './chart-customization-styles';

function sanitizeFilename(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'cifra'
  );
}

export interface ExportSongChartPdfOptions {
  title: string;
  artist: string | null;
  contentChordPro: string;
  originalKey: MusicalKey | null;
  targetKey: MusicalKey | null;
  capo: number;
  bpm: number | null;
  timeSignature: string | null;
  viewMode: ChordChartViewMode;
  columns: 1 | 2;
  accidental: AccidentalPreference;
  showTabs: boolean;
  customizationConfig?: ChartCustomizationConfig | null;
}

type JsPdfInstance = InstanceType<(typeof import('jspdf'))['jsPDF']>;

function renderHighlightRect(
  pdf: JsPdfInstance,
  x: number,
  y: number,
  width: number,
  height: number,
  fillRgb: [number, number, number],
  borderRgb: [number, number, number],
): void {
  pdf.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  pdf.rect(x - 1, y - 3.6, width + 1, height, 'F');
  pdf.setFillColor(borderRgb[0], borderRgb[1], borderRgb[2]);
  pdf.rect(x - 1, y - 3.6, 1.2, height, 'F');
}

function renderSongOntoPdf(pdf: JsPdfInstance, options: ExportSongChartPdfOptions): void {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const effectiveKey = options.targetKey ?? options.originalKey;
  const semitones = computeEffectiveSemitones(options.originalKey, effectiveKey, options.capo);
  const parsed = parseChordPro(options.contentChordPro);
  const transposed = transposeChart(parsed, semitones, options.accidental);
  const processed = options.showTabs ? transposed : stripTabBlocks(transposed);
  const customized = applyChartCustomization(processed, options.customizationConfig ?? null);

  // Header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(20, 24, 31);
  pdf.text(options.title, margin, 18);

  const metaParts: string[] = [];
  if (options.artist) metaParts.push(options.artist);
  if (effectiveKey) {
    if (options.capo > 0) {
      const shape = transposeMusicalKey(effectiveKey, -options.capo, options.accidental);
      metaParts.push(`Tom: ${effectiveKey} (forma de ${shape}, capo ${options.capo}ª)`);
    } else {
      metaParts.push(`Tom: ${effectiveKey}`);
    }
  }
  if (options.bpm) metaParts.push(`${options.bpm} BPM`);
  if (options.timeSignature) metaParts.push(options.timeSignature);

  let y = 24;
  if (metaParts.length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(90, 98, 112);
    pdf.text(metaParts.join(' · '), margin, y);
    y += 4;
  }

  pdf.setDrawColor(210, 215, 224);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 7;

  const colCount = options.viewMode === 'lyrics' ? 1 : options.columns;
  const gutter = 8;
  const colWidth = colCount === 2 ? (pageWidth - margin * 2 - gutter) / 2 : pageWidth - margin * 2;
  let colIndex = 0;
  const startY = y;
  const bottomLimit = pageHeight - margin;

  const advanceSpace = (needed: number) => {
    if (y + needed <= bottomLimit) return;
    if (colCount === 2 && colIndex === 0) {
      colIndex = 1;
      y = startY;
    } else {
      pdf.addPage();
      colIndex = 0;
      y = 18;
    }
  };

  const currentX = () => margin + (colCount === 2 && colIndex === 1 ? colWidth + gutter : 0);

  if (options.viewMode === 'lyrics') {
    const sections = extractPlainLyricsFromCustomizedChart(customized);
    if (sections.length === 0) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(25, 30, 38);
      pdf.text('Sem letra disponível.', currentX(), y);
      return;
    }

    for (const sec of sections) {
      advanceSpace(10);
      const secHl = getHighlightStyle(sec.highlight);
      if (sec.section) {
        if (secHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            5.2,
            secHl.pdfFillRgb,
            secHl.pdfBorderRgb,
          );
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(37, 99, 235);
        pdf.text(`[${sec.section.toUpperCase()}]`, currentX() + (secHl ? 1.5 : 0), y);
        y += 5.2;
      }
      if (sec.note) {
        advanceSpace(5.5);
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(8.5);
        pdf.setTextColor(80, 88, 100);
        pdf.text(sec.note, currentX() + (secHl ? 1.5 : 0), y);
        y += 4.8;
      }
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(25, 30, 38);
      for (const line of sec.lines) {
        const lineHl = getHighlightStyle(line.highlight) ?? secHl;
        const wrapped = pdf.splitTextToSize(line.text, colWidth - (lineHl ? 2 : 0)) as string[];
        for (const textPart of wrapped) {
          advanceSpace(5);
          if (lineHl) {
            renderHighlightRect(
              pdf,
              currentX(),
              y,
              colWidth,
              4.9,
              lineHl.pdfFillRgb,
              lineHl.pdfBorderRgb,
            );
          }
          pdf.text(textPart, currentX() + (lineHl ? 1.5 : 0), y);
          y += 4.8;
        }
      }
      y += 3;
    }
    return;
  }

  if (options.viewMode === 'compact') {
    const sections = extractCompactFromCustomizedChart(customized);
    for (const sec of sections) {
      advanceSpace(12);
      const secHl = getHighlightStyle(sec.highlight);
      if (sec.section) {
        if (secHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            5.2,
            secHl.pdfFillRgb,
            secHl.pdfBorderRgb,
          );
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(37, 99, 235);
        pdf.text(`[${sec.section.toUpperCase()}]`, currentX() + (secHl ? 1.5 : 0), y);
        y += 5;
      }
      if (sec.note) {
        advanceSpace(5.5);
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(8.5);
        pdf.setTextColor(80, 88, 100);
        pdf.text(sec.note, currentX() + (secHl ? 1.5 : 0), y);
        y += 4.8;
      }
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(20, 24, 31);
      for (const line of sec.chordLines) {
        advanceSpace(5);
        if (secHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            4.9,
            secHl.pdfFillRgb,
            secHl.pdfBorderRgb,
          );
        }
        pdf.text(line, currentX() + (secHl ? 1.5 : 0), y);
        y += 4.8;
      }
      y += 3;
    }
    return;
  }

  // Full chart mode
  for (const section of customized.sections) {
    if (section.hidden) continue;
    const secHl = getHighlightStyle(section.highlight);
    const padX = secHl ? 1.5 : 0;

    if (section.label) {
      advanceSpace(10);
      if (secHl) {
        renderHighlightRect(
          pdf,
          currentX(),
          y,
          colWidth,
          5.2,
          secHl.pdfFillRgb,
          secHl.pdfBorderRgb,
        );
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(37, 99, 235);
      pdf.text(`[${section.label.toUpperCase()}]`, currentX() + padX, y);
      y += 5;
    }

    if (section.note) {
      advanceSpace(5.5);
      if (secHl) {
        renderHighlightRect(
          pdf,
          currentX(),
          y,
          colWidth,
          4.8,
          secHl.pdfFillRgb,
          secHl.pdfBorderRgb,
        );
      }
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(80, 88, 100);
      pdf.text(section.note, currentX() + padX, y);
      y += 4.8;
    }

    for (const item of section.lines) {
      if (item.hidden) continue;
      const line = item.line;
      const lineHl = getHighlightStyle(item.highlight) ?? secHl;
      const linePadX = lineHl ? 1.5 : 0;

      if (line.type === 'empty') {
        y += 3;
        continue;
      }
      if (line.type === 'comment') {
        advanceSpace(5);
        if (lineHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            4.5,
            lineHl.pdfFillRgb,
            lineHl.pdfBorderRgb,
          );
        }
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(8.5);
        pdf.setTextColor(100, 108, 120);
        pdf.text(line.text, currentX() + linePadX, y);
        y += 4.5;
        continue;
      }
      if (line.type === 'tab') {
        advanceSpace(line.lines.length * 3.5 + 3);
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(80, 88, 100);
        for (const tabLine of line.lines) {
          pdf.text(tabLine, currentX() + linePadX, y);
          y += 3.5;
        }
        y += 2;
        continue;
      }
      if (line.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(line.tokens);
        const blockHeight = pair.hasChords ? (pair.lyricLine.length > 0 ? 8.6 : 4.8) : 4.8;
        advanceSpace(blockHeight + 0.5);

        if (lineHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            blockHeight,
            lineHl.pdfFillRgb,
            lineHl.pdfBorderRgb,
          );
        }

        if (pair.hasChords) {
          pdf.setFont('courier', 'bold');
          pdf.setFontSize(8.5);
          pdf.setTextColor(29, 78, 216);
          pdf.text(pair.chordLine, currentX() + linePadX, y);
          y += 3.8;
        }
        if (pair.lyricLine.trim().length > 0) {
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(9);
          pdf.setTextColor(20, 24, 31);
          pdf.text(pair.lyricLine, currentX() + linePadX, y);
          y += 4.5;
        } else {
          y += 1;
        }
      }
    }
    y += 2;
  }
}

export async function exportSongChartPdf(options: ExportSongChartPdfOptions): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderSongOntoPdf(pdf, options);

  const keySuffix = options.targetKey ?? options.originalKey ?? '';
  const filename = `${sanitizeFilename(options.title)}${keySuffix ? `-${sanitizeFilename(keySuffix)}` : ''}.pdf`;
  pdf.save(filename);
  return filename;
}

export interface ExportServiceChartsPdfOptions {
  service: WorshipServiceChartsResponseDto;
  viewMode: ChordChartViewMode;
  columns: 1 | 2;
  accidental: AccidentalPreference;
  showTabs: boolean;
  includeCustomizations?: boolean;
}

export async function exportServiceChartsPdf(
  options: ExportServiceChartsPdfOptions,
): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 14;

  // Cover / Index page
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.setTextColor(20, 24, 31);
  pdf.text(`Repertório — ${options.service.title}`, margin, 26);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.setTextColor(90, 98, 112);
  pdf.text(`${options.service.serviceDate} · ${options.service.startTime}`, margin, 34);

  if (options.service.ministers.length > 0) {
    pdf.text(
      `Ministro(s): ${options.service.ministers.map((m) => m.memberName).join(', ')}`,
      margin,
      41,
    );
  }

  let y = 54;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(20, 24, 31);
  pdf.text('Ordem das músicas', margin, y);
  y += 8;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5);
  for (const item of options.service.items) {
    const keyLabel = item.musicalKey ?? item.chart?.originalKey ?? '—';
    const chartStatus = item.chart ? '' : ' (sem cifra interna)';
    pdf.text(`${item.position}. ${item.title} — Tom: ${keyLabel}${chartStatus}`, margin, y);
    y += 7;
  }

  for (const item of options.service.items) {
    if (!item.chart) continue;
    pdf.addPage();
    renderSongOntoPdf(pdf, {
      title: `${item.position}. ${item.title}`,
      artist: item.artist,
      contentChordPro: item.chart.contentChordPro,
      originalKey: item.chart.originalKey,
      targetKey: item.musicalKey ?? item.chart.originalKey,
      capo: item.chart.capo,
      bpm: item.chart.bpm,
      timeSignature: item.chart.timeSignature,
      viewMode: options.viewMode,
      columns: options.columns,
      accidental: options.accidental,
      showTabs: options.showTabs,
      customizationConfig: options.includeCustomizations
        ? (item.customization?.config ?? null)
        : null,
    });
  }

  const filename = `repertorio-${options.service.serviceDate}-${sanitizeFilename(options.service.title)}.pdf`;
  pdf.save(filename);
  return filename;
}
