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

function computeBalancedSplitIndex(heights: number[], maxColHeight: number): number | null {
  if (heights.length < 2) return null;

  let total = 0;
  for (const h of heights) {
    total += h;
  }

  let bestIndex: number | null = null;
  let bestMax = Infinity;
  let leftSum = 0;

  for (let i = 0; i < heights.length - 1; i += 1) {
    leftSum += heights[i] ?? 0;
    const rightSum = total - leftSum;
    if (leftSum <= maxColHeight && rightSum <= maxColHeight) {
      const colMax = Math.max(leftSum, rightSum);
      if (colMax < bestMax) {
        bestMax = colMax;
        bestIndex = i + 1;
      }
    }
  }

  return bestIndex;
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

  const colCount = options.columns;
  const gutter = 8;
  const colWidth = colCount === 2 ? (pageWidth - margin * 2 - gutter) / 2 : pageWidth - margin * 2;
  const usableColWidth = colWidth - 3;
  let colIndex = 0;
  let pageStartY = y;
  const bottomLimit = pageHeight - margin;
  const firstPageColHeight = bottomLimit - pageStartY;

  const switchToNextColumnOrPage = () => {
    if (colCount === 2 && colIndex === 0) {
      colIndex = 1;
      y = pageStartY;
    } else {
      pdf.addPage();
      colIndex = 0;
      pageStartY = 18;
      y = pageStartY;
    }
  };

  const advanceSpace = (needed: number) => {
    if (y + needed <= bottomLimit) return;
    switchToNextColumnOrPage();
  };

  const maybeKeepSectionTogether = (sectionHeight: number) => {
    const colHeight = bottomLimit - pageStartY;
    if (sectionHeight <= colHeight && y > pageStartY && y + sectionHeight > bottomLimit) {
      switchToNextColumnOrPage();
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

    const lyricsFontSize = colCount === 2 ? 9 : 10;
    const lineStep = colCount === 2 ? 4.4 : 4.8;
    const sectionHeights = sections.map((sec) => {
      let h = 3;
      if (sec.section) h += 5.2;
      if (sec.note) h += 4.8;
      for (const line of sec.lines) {
        const lineHl = getHighlightStyle(line.highlight) ?? getHighlightStyle(sec.highlight);
        const wrapped = pdf.splitTextToSize(line.text, colWidth - (lineHl ? 2 : 0)) as string[];
        h += wrapped.length * lineStep;
      }
      return h;
    });

    const splitIndex =
      colCount === 2 ? computeBalancedSplitIndex(sectionHeights, firstPageColHeight) : null;

    sections.forEach((sec, idx) => {
      const secHeight = sectionHeights[idx] ?? 10;
      if (colCount === 2 && colIndex === 0 && splitIndex === idx) {
        switchToNextColumnOrPage();
      } else {
        maybeKeepSectionTogether(secHeight);
      }

      const secHl = getHighlightStyle(sec.highlight);
      if (sec.section) {
        advanceSpace(5.2);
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
        pdf.setFontSize(colCount === 2 ? 8.5 : 9);
        pdf.setTextColor(37, 99, 235);
        pdf.text(`[${sec.section.toUpperCase()}]`, currentX() + (secHl ? 1.5 : 0), y);
        y += 5.2;
      }
      if (sec.note) {
        advanceSpace(5);
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(colCount === 2 ? 8 : 8.5);
        pdf.setTextColor(80, 88, 100);
        pdf.text(sec.note, currentX() + (secHl ? 1.5 : 0), y);
        y += 4.8;
      }
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(lyricsFontSize);
      pdf.setTextColor(25, 30, 38);
      for (const line of sec.lines) {
        const lineHl = getHighlightStyle(line.highlight) ?? secHl;
        const wrapped = pdf.splitTextToSize(line.text, colWidth - (lineHl ? 2 : 0)) as string[];
        for (const textPart of wrapped) {
          advanceSpace(lineStep);
          if (lineHl) {
            renderHighlightRect(
              pdf,
              currentX(),
              y,
              colWidth,
              lineStep + 0.1,
              lineHl.pdfFillRgb,
              lineHl.pdfBorderRgb,
            );
          }
          pdf.text(textPart, currentX() + (lineHl ? 1.5 : 0), y);
          y += lineStep;
        }
      }
      y += 3;
    });
    return;
  }

  if (options.viewMode === 'compact') {
    const sections = extractCompactFromCustomizedChart(customized);
    let maxChars = 0;
    for (const sec of sections) {
      for (const line of sec.chordLines) {
        if (line.length > maxChars) maxChars = line.length;
      }
    }

    const compactFontSize =
      colCount === 2
        ? Number(
            Math.max(
              6.5,
              Math.min(8.8, maxChars > 0 ? usableColWidth / (maxChars * 0.212) : 8.8),
            ).toFixed(1),
          )
        : 10;
    const compactStep = compactFontSize * 0.48;

    const sectionHeights = sections.map((sec) => {
      let h = 3;
      if (sec.section) h += 5;
      if (sec.note) h += 4.8;
      h += sec.chordLines.length * compactStep;
      return h;
    });

    const splitIndex =
      colCount === 2 ? computeBalancedSplitIndex(sectionHeights, firstPageColHeight) : null;

    sections.forEach((sec, idx) => {
      const secHeight = sectionHeights[idx] ?? 12;
      if (colCount === 2 && colIndex === 0 && splitIndex === idx) {
        switchToNextColumnOrPage();
      } else {
        maybeKeepSectionTogether(secHeight);
      }

      const secHl = getHighlightStyle(sec.highlight);
      if (sec.section) {
        advanceSpace(5.2);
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
        pdf.setFontSize(colCount === 2 ? 8.2 : 9);
        pdf.setTextColor(37, 99, 235);
        pdf.text(`[${sec.section.toUpperCase()}]`, currentX() + (secHl ? 1.5 : 0), y);
        y += 5;
      }
      if (sec.note) {
        advanceSpace(5);
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(colCount === 2 ? 7.8 : 8.5);
        pdf.setTextColor(80, 88, 100);
        pdf.text(sec.note, currentX() + (secHl ? 1.5 : 0), y);
        y += 4.8;
      }
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(compactFontSize);
      pdf.setTextColor(20, 24, 31);
      for (const line of sec.chordLines) {
        advanceSpace(compactStep);
        if (secHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            compactStep + 0.1,
            secHl.pdfFillRgb,
            secHl.pdfBorderRgb,
          );
        }
        pdf.text(line, currentX() + (secHl ? 1.5 : 0), y);
        y += compactStep;
      }
      y += 3;
    });
    return;
  }

  // Full chart mode
  const visibleSections = customized.sections.filter((s) => !s.hidden);
  let maxChars = 0;
  for (const section of visibleSections) {
    for (const item of section.lines) {
      if (item.hidden) continue;
      if (item.line.type === 'tab') {
        for (const tabLine of item.line.lines) {
          if (tabLine.length > maxChars) maxChars = tabLine.length;
        }
      } else if (item.line.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(item.line.tokens);
        if (pair.chordLine.length > maxChars) maxChars = pair.chordLine.length;
        if (pair.lyricLine.length > maxChars) maxChars = pair.lyricLine.length;
      }
    }
  }

  const lyricFontSize =
    colCount === 2
      ? Number(
          Math.max(
            6.2,
            Math.min(8.2, maxChars > 0 ? usableColWidth / (maxChars * 0.212) : 8.2),
          ).toFixed(1),
        )
      : 9;
  const chordFontSize =
    colCount === 2 ? Number(Math.max(6.0, lyricFontSize - 0.3).toFixed(1)) : 8.5;
  const scale = lyricFontSize / 9;
  const chordStep = 3.8 * scale;
  const lyricStep = 4.5 * scale;
  const emptyStep = 3 * scale;
  const commentStep = 4.5 * scale;
  const tabStep = 3.5 * scale;
  const sectionGap = 2 * scale;

  const sectionHeights = visibleSections.map((section) => {
    let h = sectionGap;
    if (section.label) h += 5;
    if (section.note) h += 4.8;
    for (const item of section.lines) {
      if (item.hidden) continue;
      if (item.line.type === 'empty') h += emptyStep;
      else if (item.line.type === 'comment') h += commentStep;
      else if (item.line.type === 'tab') h += item.line.lines.length * tabStep + 2;
      else if (item.line.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(item.line.tokens);
        if (pair.hasChords) h += chordStep;
        h += pair.lyricLine.trim().length > 0 ? lyricStep : 1;
      }
    }
    return h;
  });

  const splitIndex =
    colCount === 2 ? computeBalancedSplitIndex(sectionHeights, firstPageColHeight) : null;

  visibleSections.forEach((section, idx) => {
    const secHeight = sectionHeights[idx] ?? 10;
    if (colCount === 2 && colIndex === 0 && splitIndex === idx) {
      switchToNextColumnOrPage();
    } else {
      maybeKeepSectionTogether(secHeight);
    }

    const secHl = getHighlightStyle(section.highlight);
    const padX = secHl ? 1.5 : 0;

    if (section.label) {
      advanceSpace(5.2);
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
      pdf.setFontSize(colCount === 2 ? 8.2 : 9);
      pdf.setTextColor(37, 99, 235);
      pdf.text(`[${section.label.toUpperCase()}]`, currentX() + padX, y);
      y += 5;
    }

    if (section.note) {
      advanceSpace(5);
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
      pdf.setFontSize(colCount === 2 ? 7.8 : 8.5);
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
        y += emptyStep;
        continue;
      }
      if (line.type === 'comment') {
        advanceSpace(commentStep + 0.5);
        if (lineHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            commentStep,
            lineHl.pdfFillRgb,
            lineHl.pdfBorderRgb,
          );
        }
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(colCount === 2 ? 7.6 : 8.5);
        pdf.setTextColor(100, 108, 120);
        pdf.text(line.text, currentX() + linePadX, y);
        y += commentStep;
        continue;
      }
      if (line.type === 'tab') {
        advanceSpace(line.lines.length * tabStep + 3);
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(colCount === 2 ? Math.max(5.8, lyricFontSize - 1) : 7.5);
        pdf.setTextColor(80, 88, 100);
        for (const tabLine of line.lines) {
          pdf.text(tabLine, currentX() + linePadX, y);
          y += tabStep;
        }
        y += 2;
        continue;
      }
      if (line.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(line.tokens);
        const blockHeight = pair.hasChords
          ? pair.lyricLine.length > 0
            ? chordStep + lyricStep
            : chordStep + 1
          : lyricStep;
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
          pdf.setFontSize(chordFontSize);
          pdf.setTextColor(29, 78, 216);
          pdf.text(pair.chordLine, currentX() + linePadX, y);
          y += chordStep;
        }
        if (pair.lyricLine.trim().length > 0) {
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(lyricFontSize);
          pdf.setTextColor(20, 24, 31);
          pdf.text(pair.lyricLine, currentX() + linePadX, y);
          y += lyricStep;
        } else {
          y += 1;
        }
      }
    }
    y += sectionGap;
  });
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
