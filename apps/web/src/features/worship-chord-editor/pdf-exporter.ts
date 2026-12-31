import {
  TABLATURE_INSTRUMENT_PRESETS,
  TABLATURE_TUNING_LABELS,
  applyChartCustomization,
  buildTablatureAsciiBlocks,
  computeEffectiveSemitones,
  extractCompactFromCustomizedChart,
  extractPlainLyricsFromCustomizedChart,
  formatTablaturePartLabel,
  getTablatureStringLabels,
  parseChordPro,
  serializeLineToChordAndLyricPair,
  stripTabBlocks,
  transposeChart,
  transposeMusicalKey,
  transposeTablature,
  type AccidentalPreference,
  type ChartCustomizationConfig,
  type ChordChartViewMode,
  type CustomizedChartSection,
  type MusicalKey,
  type WorshipServiceChartsResponseDto,
  type WorshipSongTablatureDto,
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
  tablatures?: WorshipSongTablatureDto[];
  includeTablatures?: boolean;
  tablaturesOnly?: boolean;
}

type JsPdfInstance = InstanceType<(typeof import('jspdf'))['jsPDF']>;

const COURIER_MM_PER_PT = 0.212;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function renderHighlightRect(
  pdf: JsPdfInstance,
  x: number,
  y: number,
  width: number,
  height: number,
  fillRgb: [number, number, number],
  borderRgb: [number, number, number],
  ascent = 3.8,
): void {
  pdf.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  pdf.rect(x - 1, y - ascent, width + 1, height, 'F');
  pdf.setFillColor(borderRgb[0], borderRgb[1], borderRgb[2]);
  pdf.rect(x - 1, y - ascent, 1.2, height, 'F');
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

function computeFullLayoutMetrics(lyricFontSize: number) {
  const chordFontSize = Number(Math.max(6.2, lyricFontSize - 0.3).toFixed(1));
  const sectionTitleSize = Number(Math.max(8.5, lyricFontSize * 0.95).toFixed(1));
  const noteFontSize = Number(Math.max(8.0, lyricFontSize * 0.88).toFixed(1));
  const scale = lyricFontSize / 9.5;
  return {
    lyricFontSize: Number(lyricFontSize.toFixed(1)),
    chordFontSize,
    sectionTitleSize,
    noteFontSize,
    chordStep: 4.0 * scale,
    lyricStep: 4.7 * scale,
    emptyStep: 2.8 * scale,
    commentStep: 4.5 * scale,
    tabStep: 3.5 * scale,
    sectionGap: 2.2 * scale,
    sectionTitleStep: Math.max(5.0, sectionTitleSize * 0.56),
    noteStep: Math.max(4.6, noteFontSize * 0.56),
  };
}

function estimateFullSectionHeights(
  sections: CustomizedChartSection[],
  metrics: ReturnType<typeof computeFullLayoutMetrics>,
): number[] {
  return sections.map((section) => {
    let h = metrics.sectionGap;
    if (section.label) h += metrics.sectionTitleStep;
    if (section.note) h += metrics.noteStep;
    for (const item of section.lines) {
      if (item.hidden) continue;
      if (item.line.type === 'empty') h += metrics.emptyStep;
      else if (item.line.type === 'comment') h += metrics.commentStep;
      else if (item.line.type === 'tab') h += item.line.lines.length * metrics.tabStep + 2;
      else if (item.line.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(item.line.tokens);
        if (pair.hasChords) h += metrics.chordStep;
        h += pair.lyricLine.trim().length > 0 ? metrics.lyricStep : 1;
      }
    }
    return h;
  });
}

function renderSongOntoPdf(pdf: JsPdfInstance, options: ExportSongChartPdfOptions): void {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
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
  pdf.text(options.title, margin, 15);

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

  let y = 20.5;
  if (metaParts.length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(90, 98, 112);
    pdf.text(metaParts.join(' · '), margin, y);
    y += 3;
  }

  pdf.setDrawColor(210, 215, 224);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 5.5;

  const colCount = options.columns;
  const gutter = 6;
  const colWidth = colCount === 2 ? (pageWidth - margin * 2 - gutter) / 2 : pageWidth - margin * 2;
  const usableColWidth = colWidth - 2.5;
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
      pageStartY = 14;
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
      pdf.setFontSize(11);
      pdf.setTextColor(25, 30, 38);
      pdf.text('Sem letra disponível.', currentX(), y);
      return;
    }

    const lyricsFontSize = colCount === 2 ? 10.5 : 11.5;
    const sectionTitleSize = colCount === 2 ? 9.5 : 10;
    const noteFontSize = colCount === 2 ? 8.8 : 9.2;
    const lineStep = colCount === 2 ? 4.9 : 5.4;
    const titleStep = colCount === 2 ? 5.2 : 5.6;
    const noteStep = colCount === 2 ? 4.8 : 5.2;
    const ascent = lyricsFontSize * 0.36;

    const sectionHeights = sections.map((sec) => {
      let h = 3;
      if (sec.section) h += titleStep;
      if (sec.note) h += noteStep;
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
        advanceSpace(titleStep);
        if (secHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            titleStep,
            secHl.pdfFillRgb,
            secHl.pdfBorderRgb,
            sectionTitleSize * 0.36,
          );
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(sectionTitleSize);
        pdf.setTextColor(37, 99, 235);
        pdf.text(`[${sec.section.toUpperCase()}]`, currentX() + (secHl ? 1.5 : 0), y);
        y += titleStep;
      }
      if (sec.note) {
        advanceSpace(noteStep);
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(noteFontSize);
        pdf.setTextColor(80, 88, 100);
        pdf.text(sec.note, currentX() + (secHl ? 1.5 : 0), y);
        y += noteStep;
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
              ascent,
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

    const compactTargetMax = colCount === 2 ? 10.5 : 11.5;
    const compactWidthCap =
      maxChars > 0 ? usableColWidth / (maxChars * COURIER_MM_PER_PT) : compactTargetMax;
    const compactFontSize = Number(
      clamp(compactWidthCap, colCount === 2 ? 6.8 : 9.0, compactTargetMax).toFixed(1),
    );
    const compactStep = compactFontSize * 0.48;
    const titleSize = Number(Math.max(8.5, compactFontSize * 0.92).toFixed(1));
    const titleStep = Math.max(5.0, titleSize * 0.56);
    const noteSize = Number(Math.max(8.0, compactFontSize * 0.85).toFixed(1));
    const noteStep = Math.max(4.6, noteSize * 0.56);

    const sectionHeights = sections.map((sec) => {
      let h = 3;
      if (sec.section) h += titleStep;
      if (sec.note) h += noteStep;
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
        advanceSpace(titleStep);
        if (secHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            titleStep,
            secHl.pdfFillRgb,
            secHl.pdfBorderRgb,
            titleSize * 0.36,
          );
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(titleSize);
        pdf.setTextColor(37, 99, 235);
        pdf.text(`[${sec.section.toUpperCase()}]`, currentX() + (secHl ? 1.5 : 0), y);
        y += titleStep;
      }
      if (sec.note) {
        advanceSpace(noteStep);
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(noteSize);
        pdf.setTextColor(80, 88, 100);
        pdf.text(sec.note, currentX() + (secHl ? 1.5 : 0), y);
        y += noteStep;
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
            compactFontSize * 0.36,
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

  const targetMax = colCount === 2 ? 10.5 : 11.5;
  const minFont = colCount === 2 ? 6.5 : 8.5;
  const widthCap = maxChars > 0 ? usableColWidth / (maxChars * COURIER_MM_PER_PT) : targetMax;
  let chosenFontSize = clamp(widthCap, minFont, targetMax);
  let metrics = computeFullLayoutMetrics(chosenFontSize);
  let sectionHeights = estimateFullSectionHeights(visibleSections, metrics);
  let splitIndex =
    colCount === 2 ? computeBalancedSplitIndex(sectionHeights, firstPageColHeight) : null;

  // Step down slightly when a medium-long song is close to fitting on 1 crisp 2-column page.
  if (colCount === 2 && splitIndex === null) {
    const initialTotal = sectionHeights.reduce((acc, h) => acc + h, 0);
    if (initialTotal <= firstPageColHeight * 2.35) {
      for (let candidate = chosenFontSize - 0.3; candidate >= 7.8; candidate -= 0.3) {
        const candMetrics = computeFullLayoutMetrics(candidate);
        const candHeights = estimateFullSectionHeights(visibleSections, candMetrics);
        const candSplit = computeBalancedSplitIndex(candHeights, firstPageColHeight);
        if (candSplit !== null) {
          chosenFontSize = candidate;
          metrics = candMetrics;
          sectionHeights = candHeights;
          splitIndex = candSplit;
          break;
        }
      }
    }
  }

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
      advanceSpace(metrics.sectionTitleStep);
      if (secHl) {
        renderHighlightRect(
          pdf,
          currentX(),
          y,
          colWidth,
          metrics.sectionTitleStep,
          secHl.pdfFillRgb,
          secHl.pdfBorderRgb,
          metrics.sectionTitleSize * 0.36,
        );
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(metrics.sectionTitleSize);
      pdf.setTextColor(37, 99, 235);
      pdf.text(`[${section.label.toUpperCase()}]`, currentX() + padX, y);
      y += metrics.sectionTitleStep;
    }

    if (section.note) {
      advanceSpace(metrics.noteStep);
      if (secHl) {
        renderHighlightRect(
          pdf,
          currentX(),
          y,
          colWidth,
          metrics.noteStep,
          secHl.pdfFillRgb,
          secHl.pdfBorderRgb,
          metrics.noteFontSize * 0.36,
        );
      }
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(metrics.noteFontSize);
      pdf.setTextColor(80, 88, 100);
      pdf.text(section.note, currentX() + padX, y);
      y += metrics.noteStep;
    }

    for (const item of section.lines) {
      if (item.hidden) continue;
      const line = item.line;
      const lineHl = getHighlightStyle(item.highlight) ?? secHl;
      const linePadX = lineHl ? 1.5 : 0;

      if (line.type === 'empty') {
        y += metrics.emptyStep;
        continue;
      }
      if (line.type === 'comment') {
        advanceSpace(metrics.commentStep + 0.5);
        if (lineHl) {
          renderHighlightRect(
            pdf,
            currentX(),
            y,
            colWidth,
            metrics.commentStep,
            lineHl.pdfFillRgb,
            lineHl.pdfBorderRgb,
            metrics.noteFontSize * 0.36,
          );
        }
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(metrics.noteFontSize);
        pdf.setTextColor(100, 108, 120);
        pdf.text(line.text, currentX() + linePadX, y);
        y += metrics.commentStep;
        continue;
      }
      if (line.type === 'tab') {
        advanceSpace(line.lines.length * metrics.tabStep + 3);
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(
          colCount === 2
            ? Math.max(5.8, metrics.lyricFontSize - 1)
            : Math.max(7.5, metrics.lyricFontSize - 1.5),
        );
        pdf.setTextColor(80, 88, 100);
        for (const tabLine of line.lines) {
          pdf.text(tabLine, currentX() + linePadX, y);
          y += metrics.tabStep;
        }
        y += 2;
        continue;
      }
      if (line.type === 'lyric') {
        const pair = serializeLineToChordAndLyricPair(line.tokens);
        const blockHeight = pair.hasChords
          ? pair.lyricLine.length > 0
            ? metrics.chordStep + metrics.lyricStep
            : metrics.chordStep + 1
          : metrics.lyricStep;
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
            (pair.hasChords ? metrics.chordFontSize : metrics.lyricFontSize) * 0.36,
          );
        }

        if (pair.hasChords) {
          pdf.setFont('courier', 'bold');
          pdf.setFontSize(metrics.chordFontSize);
          pdf.setTextColor(29, 78, 216);
          pdf.text(pair.chordLine, currentX() + linePadX, y);
          y += metrics.chordStep;
        }
        if (pair.lyricLine.trim().length > 0) {
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(metrics.lyricFontSize);
          pdf.setTextColor(20, 24, 31);
          pdf.text(pair.lyricLine, currentX() + linePadX, y);
          y += metrics.lyricStep;
        } else {
          y += 1;
        }
      }
    }
    y += metrics.sectionGap;
  });
}

function renderTablaturesOntoPdf(
  pdf: JsPdfInstance,
  tablatures: WorshipSongTablatureDto[],
  options: {
    title: string;
    artist: string | null;
    originalKey: MusicalKey | null;
    targetKey: MusicalKey | null;
    capo: number;
    accidental: AccidentalPreference;
    startOnNewPage: boolean;
  },
): void {
  if (tablatures.length === 0) return;

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const maxY = pageHeight - 12;
  const effectiveKey = options.targetKey ?? options.originalKey;

  if (options.startOnNewPage) {
    pdf.addPage();
  }

  let y = 15;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(20, 24, 31);
  pdf.text(`${options.title} — Tablaturas`, margin, y);
  y += 6;

  const subParts: string[] = [];
  if (options.artist) subParts.push(options.artist);
  if (effectiveKey) subParts.push(`Tom: ${effectiveKey}`);
  if (subParts.length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(90, 98, 112);
    pdf.text(subParts.join(' · '), margin, y);
    y += 5;
  }

  pdf.setDrawColor(210, 214, 222);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 7;

  const ensureSpace = (needed: number) => {
    if (y + needed > maxY) {
      pdf.addPage();
      y = 15;
    }
  };

  for (const tab of tablatures) {
    const sourceKey = tab.baseKey ?? options.originalKey;
    const transposed = transposeTablature(tab.content, {
      sourceKey,
      targetKey: effectiveKey,
      capo: options.capo,
      applyCapo: false,
      accidental: options.accidental,
    });
    const stringLabels = getTablatureStringLabels(tab.instrument, tab.tuning);
    const blocks = buildTablatureAsciiBlocks(transposed.content, stringLabels, {
      maxColumnsPerLine: 22,
    });

    const headerLabel = `${formatTablaturePartLabel(tab.part, tab.partLabel)} — ${
      TABLATURE_INSTRUMENT_PRESETS[tab.instrument].label
    }${tab.tuning !== 'STANDARD' ? ` (${TABLATURE_TUNING_LABELS[tab.tuning]})` : ''}${
      transposed.autoOctaveShift !== 0
        ? transposed.autoOctaveShift > 0
          ? ' [+1 oitava auto]'
          : ' [-1 oitava auto]'
        : ''
    }`;

    ensureSpace(16);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(29, 78, 216);
    pdf.text(headerLabel, margin, y);
    y += 5;

    if (tab.notes) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8.5);
      pdf.setTextColor(90, 98, 112);
      const wrappedNotes = pdf.splitTextToSize(tab.notes, pageWidth - margin * 2) as string[];
      ensureSpace(wrappedNotes.length * 4 + 2);
      for (const noteLine of wrappedNotes) {
        pdf.text(noteLine, margin, y);
        y += 4;
      }
      y += 1;
    }

    for (const block of blocks) {
      const lineCount = block.stringLines.length + (block.annotationLine ? 1 : 0);
      ensureSpace(lineCount * 3.8 + 4);
      pdf.setFont('courier', 'bold');
      pdf.setFontSize(8.5);
      if (block.annotationLine) {
        pdf.setTextColor(29, 78, 216);
        pdf.text(block.annotationLine, margin, y);
        y += 3.8;
      }
      pdf.setFont('courier', 'normal');
      pdf.setTextColor(20, 24, 31);
      for (const strLine of block.stringLines) {
        pdf.text(strLine, margin, y);
        y += 3.8;
      }
      y += 3;
    }

    y += 3;
  }
}

export async function exportSongChartPdf(options: ExportSongChartPdfOptions): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const tablatures = options.tablatures ?? [];

  if (options.tablaturesOnly && tablatures.length > 0) {
    renderTablaturesOntoPdf(pdf, tablatures, {
      title: options.title,
      artist: options.artist,
      originalKey: options.originalKey,
      targetKey: options.targetKey,
      capo: options.capo,
      accidental: options.accidental,
      startOnNewPage: false,
    });
  } else {
    renderSongOntoPdf(pdf, options);
    if (options.includeTablatures && tablatures.length > 0) {
      renderTablaturesOntoPdf(pdf, tablatures, {
        title: options.title,
        artist: options.artist,
        originalKey: options.originalKey,
        targetKey: options.targetKey,
        capo: options.capo,
        accidental: options.accidental,
        startOnNewPage: true,
      });
    }
  }

  const keySuffix = options.targetKey ?? options.originalKey ?? '';
  const tabSuffix = options.tablaturesOnly ? '-tablaturas' : '';
  const filename = `${sanitizeFilename(options.title)}${keySuffix ? `-${sanitizeFilename(keySuffix)}` : ''}${tabSuffix}.pdf`;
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
  includeTablatures?: boolean;
}

export async function exportServiceChartsPdf(
  options: ExportServiceChartsPdfOptions,
): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 10;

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
    if (options.includeTablatures && item.tablatures && item.tablatures.length > 0) {
      renderTablaturesOntoPdf(pdf, item.tablatures, {
        title: `${item.position}. ${item.title}`,
        artist: item.artist,
        originalKey: item.chart.originalKey,
        targetKey: item.musicalKey ?? item.chart.originalKey,
        capo: item.chart.capo,
        accidental: options.accidental,
        startOnNewPage: true,
      });
    }
  }

  const filename = `repertorio-${options.service.serviceDate}-${sanitizeFilename(options.service.title)}.pdf`;
  pdf.save(filename);
  return filename;
}
