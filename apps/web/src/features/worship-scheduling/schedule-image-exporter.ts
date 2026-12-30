import {
  APP_BRAND,
  WorshipFunctionCategory,
  type WorshipScheduleDetailDto,
  type WorshipScheduleDiagnosticsDto,
  type WorshipScheduleServiceDto,
} from '@comuniva/shared';
import { formatMonthYearPtBr, formatServiceDatePtBr } from './worship-scheduling-helpers';

export type ScheduleImageLayout = 'cards' | 'table';
export type ScheduleImageTheme = 'light' | 'dark';

export interface ScheduleImageOptions {
  layout: ScheduleImageLayout;
  theme: ScheduleImageTheme;
  showOpenSlots: boolean;
  churchName?: string;
}

export interface ScheduleImageRow {
  functionId: string;
  label: string;
  category: WorshipFunctionCategory;
  displayOrder: number;
  names: string[];
  missingCount: number;
}

export interface ScheduleImageServiceCardModel {
  serviceId: string;
  title: string;
  dateLabel: string;
  shortDateLabel: string;
  startTime: string;
  notes: string | null;
  rows: ScheduleImageRow[];
  hasOpenSlots: boolean;
}

export interface ScheduleImageTableColumn {
  serviceId: string;
  title: string;
  shortDate: string;
  startTime: string;
  notes: string | null;
}

export interface ScheduleImageTableCell {
  names: string[];
  missingCount: number;
}

export interface ScheduleImageTableRow {
  functionId: string;
  label: string;
  category: WorshipFunctionCategory;
  displayOrder: number;
  cells: ScheduleImageTableCell[];
}

export interface ScheduleImageTableChunk {
  columns: ScheduleImageTableColumn[];
  rows: ScheduleImageTableRow[];
}

export interface RenderedScheduleImage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
}

interface MissingFunctionEntry {
  functionId: string;
  label: string;
  category: WorshipFunctionCategory;
  displayOrder: number;
  missingCount: number;
}

function slugifyFilenamePart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function sortServicesChronologically(
  services: WorshipScheduleServiceDto[],
): WorshipScheduleServiceDto[] {
  return [...services].sort((a, b) => {
    const dateCmp = a.serviceDate.localeCompare(b.serviceDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) {
      return timeCmp;
    }
    return a.title.localeCompare(b.title, 'pt-BR');
  });
}

export function computeServiceMissingByFunction(
  service: WorshipScheduleServiceDto,
  diagnostics: WorshipScheduleDiagnosticsDto | null,
): Map<string, MissingFunctionEntry> {
  const result = new Map<string, MissingFunctionEntry>();

  const slotMetaByFn = new Map<
    string,
    { label: string; category: WorshipFunctionCategory; displayOrder: number; required: number }
  >();

  for (const slot of service.slots) {
    const prev = slotMetaByFn.get(slot.functionId);
    if (prev) {
      prev.required += slot.requiredCount;
    } else {
      slotMetaByFn.set(slot.functionId, {
        label: slot.functionName,
        category: slot.functionCategory,
        displayOrder: slot.functionDisplayOrder,
        required: slot.requiredCount,
      });
    }
  }

  if (diagnostics) {
    for (const unfilled of diagnostics.unfilledSlots) {
      if (unfilled.serviceId !== service.id || unfilled.missingCount <= 0) {
        continue;
      }
      const meta = slotMetaByFn.get(unfilled.functionId);
      const existing = result.get(unfilled.functionId);
      if (existing) {
        existing.missingCount += unfilled.missingCount;
      } else {
        result.set(unfilled.functionId, {
          functionId: unfilled.functionId,
          label: meta?.label ?? unfilled.functionName,
          category: meta?.category ?? WorshipFunctionCategory.SUPPORT,
          displayOrder: meta?.displayOrder ?? 999,
          missingCount: unfilled.missingCount,
        });
      }
    }
    return result;
  }

  // Fallback calculation when diagnostics is null (e.g. member published view)
  const assignedCountByFn = new Map<string, number>();
  let ministerAssignedCount = 0;

  for (const assignment of service.assignments) {
    assignedCountByFn.set(
      assignment.functionId,
      (assignedCountByFn.get(assignment.functionId) ?? 0) + 1,
    );
    if (assignment.functionCategory === WorshipFunctionCategory.MINISTER) {
      ministerAssignedCount += 1;
    }
  }

  let remainingMinisterCredit = ministerAssignedCount;

  for (const [functionId, meta] of slotMetaByFn.entries()) {
    const assigned = assignedCountByFn.get(functionId) ?? 0;
    let effectiveRequired = meta.required;
    if (meta.category === WorshipFunctionCategory.VOCAL && remainingMinisterCredit > 0) {
      const deducted = Math.min(remainingMinisterCredit, Math.max(0, effectiveRequired - assigned));
      effectiveRequired -= deducted;
      remainingMinisterCredit -= deducted;
    }
    const missing = Math.max(0, effectiveRequired - assigned);
    if (missing > 0) {
      result.set(functionId, {
        functionId,
        label: meta.label,
        category: meta.category,
        displayOrder: meta.displayOrder,
        missingCount: missing,
      });
    }
  }

  return result;
}

export function hasAnyOpenSlots(
  detail: WorshipScheduleDetailDto,
  service?: WorshipScheduleServiceDto | null,
): boolean {
  const targets = service ? [service] : detail.services;
  for (const svc of targets) {
    const missing = computeServiceMissingByFunction(svc, detail.diagnostics);
    if (missing.size > 0) {
      return true;
    }
  }
  return false;
}

export function buildServiceCardModel(
  service: WorshipScheduleServiceDto,
  diagnostics: WorshipScheduleDiagnosticsDto | null,
  showOpenSlots: boolean,
): ScheduleImageServiceCardModel {
  const missingMap = computeServiceMissingByFunction(service, diagnostics);
  const rowsMap = new Map<string, ScheduleImageRow>();

  for (const assignment of service.assignments) {
    const existing = rowsMap.get(assignment.functionId);
    if (existing) {
      existing.names.push(assignment.memberName);
    } else {
      rowsMap.set(assignment.functionId, {
        functionId: assignment.functionId,
        label: assignment.functionName,
        category: assignment.functionCategory,
        displayOrder: assignment.functionDisplayOrder,
        names: [assignment.memberName],
        missingCount: 0,
      });
    }
  }

  for (const row of rowsMap.values()) {
    row.names.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  if (showOpenSlots) {
    for (const [functionId, entry] of missingMap.entries()) {
      const existing = rowsMap.get(functionId);
      if (existing) {
        existing.missingCount = entry.missingCount;
      } else {
        rowsMap.set(functionId, {
          functionId,
          label: entry.label,
          category: entry.category,
          displayOrder: entry.displayOrder,
          names: [],
          missingCount: entry.missingCount,
        });
      }
    }
  }

  const rows = [...rowsMap.values()].sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) {
      return a.displayOrder - b.displayOrder;
    }
    return a.label.localeCompare(b.label, 'pt-BR');
  });

  const dateLabel = formatServiceDatePtBr(service.serviceDate);

  return {
    serviceId: service.id,
    title: service.title,
    dateLabel,
    shortDateLabel: dateLabel,
    startTime: service.startTime,
    notes: service.notes?.trim() || null,
    rows,
    hasOpenSlots: missingMap.size > 0,
  };
}

export function buildMonthTableChunks(
  detail: WorshipScheduleDetailDto,
  showOpenSlots: boolean,
  maxColsPerChunk = 8,
): ScheduleImageTableChunk[] {
  const sortedServices = sortServicesChronologically(detail.services);
  if (sortedServices.length === 0) {
    return [];
  }

  const safeMaxCols = Math.max(1, maxColsPerChunk);
  const chunkCount = Math.ceil(sortedServices.length / safeMaxCols);
  const chunkSize = Math.ceil(sortedServices.length / chunkCount);

  const chunks: ScheduleImageTableChunk[] = [];

  for (let start = 0; start < sortedServices.length; start += chunkSize) {
    const slice = sortedServices.slice(start, start + chunkSize);
    const serviceModels = slice.map((svc) =>
      buildServiceCardModel(svc, detail.diagnostics, showOpenSlots),
    );

    const fnMetaMap = new Map<
      string,
      { label: string; category: WorshipFunctionCategory; displayOrder: number }
    >();

    for (const model of serviceModels) {
      for (const row of model.rows) {
        if (!fnMetaMap.has(row.functionId)) {
          fnMetaMap.set(row.functionId, {
            label: row.label,
            category: row.category,
            displayOrder: row.displayOrder,
          });
        }
      }
    }

    const sortedFunctions = [...fnMetaMap.entries()].sort(([, a], [, b]) => {
      if (a.displayOrder !== b.displayOrder) {
        return a.displayOrder - b.displayOrder;
      }
      return a.label.localeCompare(b.label, 'pt-BR');
    });

    const columns: ScheduleImageTableColumn[] = serviceModels.map((model) => ({
      serviceId: model.serviceId,
      title: model.title,
      shortDate: model.shortDateLabel,
      startTime: model.startTime,
      notes: model.notes,
    }));

    const rows: ScheduleImageTableRow[] = sortedFunctions.map(([functionId, meta]) => ({
      functionId,
      label: meta.label,
      category: meta.category,
      displayOrder: meta.displayOrder,
      cells: serviceModels.map((model) => {
        const matched = model.rows.find((r) => r.functionId === functionId);
        return {
          names: matched?.names ?? [],
          missingCount: matched?.missingCount ?? 0,
        };
      }),
    }));

    chunks.push({ columns, rows });
  }

  return chunks;
}

export function buildScheduleImageFilename(
  detail: WorshipScheduleDetailDto,
  service?: WorshipScheduleServiceDto | null,
): string {
  if (service) {
    const slug = slugifyFilenamePart(service.title) || 'culto';
    return `escala-culto-${service.serviceDate}-${slug}.png`;
  }
  const mm = String(detail.schedule.month).padStart(2, '0');
  return `escala-louvor-${detail.schedule.year}-${mm}.png`;
}

// ---------- Canvas 2D Renderer ----------

interface CanvasPalette {
  bg: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  accent: string;
  surface: string;
  surfaceAlt: string;
  cardHeaderBg: string;
  border: string;
  ink: string;
  muted: string;
  badgeOpenBg: string;
  badgeOpenBorder: string;
  badgeOpenText: string;
  ministerTint: string;
  noteBg: string;
  noteBorder: string;
  noteText: string;
  footerText: string;
  markBg: string;
}

const LIGHT_PALETTE: CanvasPalette = {
  bg: '#f5f7fa',
  headerBg: '#16324f',
  headerText: '#ffffff',
  headerMuted: '#cbd7e4',
  accent: '#c67d3b',
  surface: '#ffffff',
  surfaceAlt: '#f8fafc',
  cardHeaderBg: '#ebf0f6',
  border: '#dfe5ec',
  ink: '#111827',
  muted: '#4b5868',
  badgeOpenBg: '#fdf3e7',
  badgeOpenBorder: '#ebd3b5',
  badgeOpenText: '#9a5b1f',
  ministerTint: '#f0f5fa',
  noteBg: '#fdf3e7',
  noteBorder: '#ebd3b5',
  noteText: '#7c4816',
  footerText: '#64748b',
  markBg: '#0f253c',
};

const DARK_PALETTE: CanvasPalette = {
  bg: '#0f253c',
  headerBg: '#16324f',
  headerText: '#ffffff',
  headerMuted: '#b8c9dc',
  accent: '#c67d3b',
  surface: '#16324f',
  surfaceAlt: '#1b3a5b',
  cardHeaderBg: '#1e4268',
  border: '#2c4f73',
  ink: '#f5f7fa',
  muted: '#b8c9dc',
  badgeOpenBg: '#3b2e1e',
  badgeOpenBorder: '#7e552c',
  badgeOpenText: '#f2c18c',
  ministerTint: '#1f4469',
  noteBg: '#233a54',
  noteBorder: '#c67d3b',
  noteText: '#f3d7b8',
  footerText: '#9ab0c7',
  markBg: '#0f253c',
};

const SANS_FONT = "'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
const DISPLAY_FONT = "'Newsreader', Georgia, serif";
const RETINA_SCALE = 2;

function getPalette(theme: ScheduleImageTheme): CanvasPalette {
  return theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTopRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  palette: CanvasPalette,
): void {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, size * 0.22);
  ctx.fillStyle = palette.markBg;
  ctx.fill();

  const scale = size / 64;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // "C" arc
  ctx.beginPath();
  ctx.arc(32, 32, 17.5, -0.23 * Math.PI, -1.77 * Math.PI, true);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Cross in copper accent
  ctx.beginPath();
  ctx.moveTo(32, 21);
  ctx.lineTo(32, 43);
  ctx.moveTo(24.5, 29);
  ctx.lineTo(39.5, 29);
  ctx.strokeStyle = '#c67d3b';
  ctx.lineWidth = 5.2;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }
  const paragraphs = trimmed.split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i += 1) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i]!;
      }
    }
    lines.push(current);
  }

  return lines;
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  width: number,
  paddingX: number,
  title: string,
  subtitle: string,
  churchName: string | undefined,
  palette: CanvasPalette,
): number {
  const headerHeight = 128;
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(0, 0, width, headerHeight);

  // Subtle bottom copper accent line
  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, headerHeight - 4, width, 4);

  const markSize = 56;
  drawBrandMark(ctx, paddingX, 34, markSize, palette);

  const textX = paddingX + markSize + 18;
  const maxTextWidth = width - textX - paddingX;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Church eyebrow
  ctx.font = `600 15px ${SANS_FONT}`;
  ctx.fillStyle = palette.headerMuted;
  const eyebrow = (churchName?.trim() || APP_BRAND.name).toUpperCase();
  const eyebrowLine = wrapText(ctx, eyebrow, maxTextWidth)[0] ?? eyebrow;
  ctx.fillText(eyebrowLine, textX, 26);

  // Main title
  const titleFontSize = width >= 700 ? 38 : 34;
  ctx.font = `600 ${titleFontSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = palette.headerText;
  const titleLine = wrapText(ctx, title, maxTextWidth)[0] ?? title;
  ctx.fillText(titleLine, textX, 48);

  // Subtitle aligned right on wide layouts, below on narrow
  if (width >= 700) {
    ctx.font = `600 20px ${SANS_FONT}`;
    ctx.fillStyle = '#f2c18c';
    ctx.textAlign = 'right';
    ctx.fillText(subtitle, width - paddingX, 58);
    ctx.textAlign = 'left';
  } else {
    ctx.font = `500 16px ${SANS_FONT}`;
    ctx.fillStyle = '#f2c18c';
    ctx.fillText(subtitle, textX, 90);
  }

  return headerHeight;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paddingX: number,
  label: string,
  palette: CanvasPalette,
): void {
  const y = height - 24;
  ctx.font = `500 14px ${SANS_FONT}`;
  ctx.fillStyle = palette.footerText;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`${APP_BRAND.name} · Ministério de Louvor`, paddingX, y);
  ctx.textAlign = 'right';
  ctx.fillText(label, width - paddingX, y);
  ctx.textAlign = 'left';
}

function measureNotesBanner(
  ctx: CanvasRenderingContext2D,
  notes: string | null,
  contentWidth: number,
): { lines: string[]; height: number } {
  if (!notes || !notes.trim()) {
    return { lines: [], height: 0 };
  }
  ctx.font = `500 17px ${SANS_FONT}`;
  const lines = wrapText(ctx, `Obs.: ${notes.trim()}`, contentWidth - 32);
  return {
    lines,
    height: lines.length * 24 + 24,
  };
}

function drawNotesBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  lines: string[],
  height: number,
  palette: CanvasPalette,
): void {
  if (lines.length === 0) {
    return;
  }
  drawRoundedRect(ctx, x, y, width, height, 10);
  ctx.fillStyle = palette.noteBg;
  ctx.fill();
  ctx.strokeStyle = palette.noteBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = `500 17px ${SANS_FONT}`;
  ctx.fillStyle = palette.noteText;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  lines.forEach((line, idx) => {
    ctx.fillText(line, x + 16, y + 12 + idx * 24);
  });
}

function getOpenLabel(missingCount: number): string {
  return missingCount > 1 ? `Em aberto (×${missingCount})` : 'Em aberto';
}

function measureCardLayout(
  ctx: CanvasRenderingContext2D,
  model: ScheduleImageServiceCardModel,
  cardWidth: number,
  isSingleService: boolean,
): {
  headerHeight: number;
  notesLines: string[];
  rowHeights: Array<{
    labelLines: string[];
    valueLines: string[];
    openTag: string | null;
    height: number;
  }>;
  totalHeight: number;
} {
  const innerPadX = isSingleService ? 24 : 16;
  const contentWidth = cardWidth - innerPadX * 2;
  const labelColWidth = isSingleService ? 195 : Math.min(155, contentWidth * 0.38);
  const valueColWidth = contentWidth - labelColWidth - 14;

  ctx.font = `600 ${isSingleService ? 28 : 22}px ${SANS_FONT}`;
  const titleLines = wrapText(ctx, model.title, contentWidth);
  const headerHeight = isSingleService
    ? 44 + titleLines.length * 34 + 14
    : 36 + titleLines.length * 27 + 12;

  const notesFontSize = isSingleService ? 16 : 15;
  const notesLineStep = isSingleService ? 22 : 20;
  const notesPadY = isSingleService ? 9 : 8;
  ctx.font = `italic ${notesFontSize}px ${SANS_FONT}`;
  const notesLines = model.notes ? wrapText(ctx, `Obs.: ${model.notes}`, contentWidth) : [];
  const notesBlockHeight =
    notesLines.length > 0 ? notesLines.length * notesLineStep + notesPadY * 2 : 0;

  const rowHeights: Array<{
    labelLines: string[];
    valueLines: string[];
    openTag: string | null;
    height: number;
  }> = [];

  if (model.rows.length === 0) {
    return {
      headerHeight,
      notesLines,
      rowHeights,
      totalHeight: headerHeight + notesBlockHeight + (isSingleService ? 60 : 54),
    };
  }

  for (const row of model.rows) {
    ctx.font = `600 ${isSingleService ? 18 : 17}px ${SANS_FONT}`;
    const labelLines = wrapText(ctx, row.label, labelColWidth);

    ctx.font = `600 ${isSingleService ? 21 : 19}px ${SANS_FONT}`;
    const valueText = row.names.join(', ');
    const valueLines = valueText ? wrapText(ctx, valueText, valueColWidth) : [];
    const openTag = row.missingCount > 0 ? getOpenLabel(row.missingCount) : null;

    const lineStep = isSingleService ? 26 : 23;
    const labelH = Math.max(1, labelLines.length) * lineStep;
    const badgeHeight = isSingleService ? 26 : 23;
    const valueH =
      valueLines.length * lineStep +
      (openTag ? (valueLines.length > 0 ? badgeHeight + 4 : badgeHeight) : 0);
    const padY = isSingleService ? 12 : 8;

    rowHeights.push({
      labelLines,
      valueLines,
      openTag,
      height: Math.max(labelH, valueH) + padY * 2,
    });
  }

  const rowsTotalHeight = rowHeights.reduce((sum, r) => sum + r.height, 0);
  return {
    headerHeight,
    notesLines,
    rowHeights,
    totalHeight: headerHeight + notesBlockHeight + rowsTotalHeight + 6,
  };
}

function drawServiceCard(
  ctx: CanvasRenderingContext2D,
  model: ScheduleImageServiceCardModel,
  x: number,
  y: number,
  cardWidth: number,
  cardHeight: number,
  measured: ReturnType<typeof measureCardLayout>,
  palette: CanvasPalette,
  isSingleService: boolean,
): void {
  const radius = isSingleService ? 14 : 12;
  const innerPadX = isSingleService ? 24 : 16;
  const contentWidth = cardWidth - innerPadX * 2;
  const labelColWidth = isSingleService ? 195 : Math.min(155, contentWidth * 0.38);

  // Card background & border
  drawRoundedRect(ctx, x, y, cardWidth, cardHeight, radius);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Header tint
  drawTopRoundedRect(ctx, x + 0.5, y + 0.5, cardWidth - 1, measured.headerHeight, radius);
  ctx.fillStyle = palette.cardHeaderBg;
  ctx.fill();

  // Divider under card header
  ctx.beginPath();
  ctx.moveTo(x, y + measured.headerHeight);
  ctx.lineTo(x + cardWidth, y + measured.headerHeight);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Date & time eyebrow
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${SANS_FONT}`;
  ctx.fillStyle = palette.accent;
  ctx.fillText(
    `${model.dateLabel.toUpperCase()} · ${model.startTime}`,
    x + innerPadX,
    y + (isSingleService ? 18 : 13),
  );

  // Title
  ctx.font = `600 ${isSingleService ? 28 : 22}px ${SANS_FONT}`;
  ctx.fillStyle = palette.ink;
  const titleLines = wrapText(ctx, model.title, contentWidth);
  titleLines.forEach((line, idx) => {
    ctx.fillText(
      line,
      x + innerPadX,
      y + (isSingleService ? 42 : 35) + idx * (isSingleService ? 34 : 27),
    );
  });

  let cursorY = y + measured.headerHeight;

  // Service notes
  if (measured.notesLines.length > 0) {
    const notesFontSize = isSingleService ? 16 : 15;
    const notesLineStep = isSingleService ? 22 : 20;
    const notesPadY = isSingleService ? 9 : 8;
    const notesH = measured.notesLines.length * notesLineStep + notesPadY * 2;
    ctx.fillStyle = palette.noteBg;
    ctx.fillRect(x + 1, cursorY, cardWidth - 2, notesH);

    ctx.font = `italic ${notesFontSize}px ${SANS_FONT}`;
    ctx.fillStyle = palette.noteText;
    measured.notesLines.forEach((line, idx) => {
      ctx.fillText(line, x + innerPadX, cursorY + notesPadY + idx * notesLineStep);
    });

    cursorY += notesH;
    ctx.beginPath();
    ctx.moveTo(x, cursorY);
    ctx.lineTo(x + cardWidth, cursorY);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Empty state
  if (model.rows.length === 0) {
    ctx.font = `italic ${isSingleService ? 17 : 16}px ${SANS_FONT}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText('Nenhum membro escalado ainda.', x + innerPadX, cursorY + 18);
    return;
  }

  // Rows
  const lineStep = isSingleService ? 26 : 23;
  const padY = isSingleService ? 12 : 8;

  model.rows.forEach((row, idx) => {
    const info = measured.rowHeights[idx]!;
    const isMinister = row.category === WorshipFunctionCategory.MINISTER;

    if (isMinister) {
      ctx.fillStyle = palette.ministerTint;
      ctx.fillRect(x + 1, cursorY, cardWidth - 2, info.height);
    } else if (idx % 2 === 1) {
      ctx.fillStyle = palette.surfaceAlt;
      ctx.fillRect(x + 1, cursorY, cardWidth - 2, info.height);
    }

    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(x + innerPadX, cursorY);
      ctx.lineTo(x + cardWidth - innerPadX, cursorY);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }

    // Function label
    ctx.font = `600 ${isSingleService ? 18 : 17}px ${SANS_FONT}`;
    ctx.fillStyle = isMinister ? palette.accent : palette.muted;
    info.labelLines.forEach((line, lIdx) => {
      ctx.fillText(line, x + innerPadX, cursorY + padY + lIdx * lineStep);
    });

    // Assigned names
    const valX = x + innerPadX + labelColWidth + 14;
    let valY = cursorY + padY;
    ctx.font = `600 ${isSingleService ? 21 : 19}px ${SANS_FONT}`;
    ctx.fillStyle = palette.ink;
    info.valueLines.forEach((line) => {
      ctx.fillText(line, valX, valY);
      valY += lineStep;
    });

    // Open slot badge
    if (info.openTag) {
      const badgeFontSize = isSingleService ? 15 : 14;
      const badgePadX = isSingleService ? 16 : 14;
      const badgeH = isSingleService ? 26 : 23;
      ctx.font = `600 ${badgeFontSize}px ${SANS_FONT}`;
      const textW = ctx.measureText(info.openTag).width;
      const badgeW = textW + badgePadX;
      const badgeY = info.valueLines.length > 0 ? valY + 2 : cursorY + padY - 1;
      drawRoundedRect(ctx, valX, badgeY, badgeW, badgeH, badgeH / 2);
      ctx.fillStyle = palette.badgeOpenBg;
      ctx.fill();
      ctx.strokeStyle = palette.badgeOpenBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = palette.badgeOpenText;
      ctx.textBaseline = 'middle';
      ctx.fillText(info.openTag, valX + badgePadX / 2, badgeY + badgeH / 2 + 0.5);
      ctx.textBaseline = 'top';
    }

    cursorY += info.height;
  });
}

function renderSingleServiceCanvas(
  detail: WorshipScheduleDetailDto,
  service: WorshipScheduleServiceDto,
  options: ScheduleImageOptions,
): HTMLCanvasElement {
  const palette = getPalette(options.theme);
  const width = 640;
  const paddingX = 28;
  const cardWidth = width - paddingX * 2;
  const monthLabel = formatMonthYearPtBr(detail.schedule.year, detail.schedule.month);
  const model = buildServiceCardModel(service, detail.diagnostics, options.showOpenSlots);

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
  }

  const cardMeasured = measureCardLayout(mCtx, model, cardWidth, true);
  const totalHeight = 128 + 26 + cardMeasured.totalHeight + 26 + 48;

  const canvas = document.createElement('canvas');
  canvas.width = width * RETINA_SCALE;
  canvas.height = totalHeight * RETINA_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
  }

  ctx.scale(RETINA_SCALE, RETINA_SCALE);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, totalHeight);

  const headerH = drawHeader(
    ctx,
    width,
    paddingX,
    'Escala de Louvor',
    monthLabel,
    options.churchName,
    palette,
  );

  drawServiceCard(
    ctx,
    model,
    paddingX,
    headerH + 26,
    cardWidth,
    cardMeasured.totalHeight,
    cardMeasured,
    palette,
    true,
  );

  drawFooter(ctx, width, totalHeight, paddingX, monthLabel, palette);
  return canvas;
}

function renderMonthCardsCanvas(
  detail: WorshipScheduleDetailDto,
  options: ScheduleImageOptions,
): HTMLCanvasElement {
  const palette = getPalette(options.theme);
  const width = 960;
  const paddingX = 24;
  const gap = 18;
  const contentWidth = width - paddingX * 2;
  const monthLabel = formatMonthYearPtBr(detail.schedule.year, detail.schedule.month);

  const sortedServices = sortServicesChronologically(detail.services);
  const models = sortedServices.map((svc) =>
    buildServiceCardModel(svc, detail.diagnostics, options.showOpenSlots),
  );
  const cols = models.length <= 1 ? 1 : 2;
  const cardWidth = cols === 1 ? contentWidth : (contentWidth - gap) / 2;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
  }

  const notesMeasure = measureNotesBanner(mCtx, detail.schedule.notes, contentWidth);
  const measuredCards = models.map((model) => measureCardLayout(mCtx, model, cardWidth, false));

  const rowHeights: number[] = [];
  for (let i = 0; i < measuredCards.length; i += cols) {
    let maxH = 0;
    for (let c = 0; c < cols && i + c < measuredCards.length; c += 1) {
      maxH = Math.max(maxH, measuredCards[i + c]!.totalHeight);
    }
    rowHeights.push(maxH);
  }

  const notesGap = notesMeasure.height > 0 ? notesMeasure.height + 20 : 0;
  const gridHeight =
    models.length === 0
      ? 90
      : rowHeights.reduce((sum, h) => sum + h, 0) + Math.max(0, rowHeights.length - 1) * gap;

  const totalHeight = 128 + 24 + notesGap + gridHeight + 24 + 48;

  const canvas = document.createElement('canvas');
  canvas.width = width * RETINA_SCALE;
  canvas.height = totalHeight * RETINA_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
  }

  ctx.scale(RETINA_SCALE, RETINA_SCALE);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, totalHeight);

  let cursorY = drawHeader(
    ctx,
    width,
    paddingX,
    'Escala de Louvor',
    monthLabel,
    options.churchName,
    palette,
  );
  cursorY += 24;

  if (notesMeasure.height > 0) {
    drawNotesBanner(
      ctx,
      paddingX,
      cursorY,
      contentWidth,
      notesMeasure.lines,
      notesMeasure.height,
      palette,
    );
    cursorY += notesMeasure.height + 20;
  }

  if (models.length === 0) {
    drawRoundedRect(ctx, paddingX, cursorY, contentWidth, 72, 12);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.stroke();
    ctx.font = `500 17px ${SANS_FONT}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Nenhum culto cadastrado para este mês.', width / 2, cursorY + 36);
    ctx.textAlign = 'left';
  } else {
    for (let rowIdx = 0; rowIdx < rowHeights.length; rowIdx += 1) {
      const rowH = rowHeights[rowIdx]!;
      for (let colIdx = 0; colIdx < cols; colIdx += 1) {
        const idx = rowIdx * cols + colIdx;
        if (idx >= models.length) {
          break;
        }
        const x = paddingX + colIdx * (cardWidth + gap);
        drawServiceCard(
          ctx,
          models[idx]!,
          x,
          cursorY,
          cardWidth,
          rowH,
          measuredCards[idx]!,
          palette,
          false,
        );
      }
      cursorY += rowH + gap;
    }
  }

  drawFooter(ctx, width, totalHeight, paddingX, monthLabel, palette);
  return canvas;
}

function renderMonthTableCanvas(
  detail: WorshipScheduleDetailDto,
  options: ScheduleImageOptions,
): HTMLCanvasElement {
  const palette = getPalette(options.theme);
  const paddingX = 28;
  const fnColWidth = 220;
  const monthLabel = formatMonthYearPtBr(detail.schedule.year, detail.schedule.month);

  const chunks = buildMonthTableChunks(detail, options.showOpenSlots, 8);
  const maxCols = chunks.reduce((max, chunk) => Math.max(max, chunk.columns.length), 0);
  const perColWidth = maxCols <= 4 ? 195 : maxCols <= 6 ? 175 : 160;
  const width =
    chunks.length === 0 ? 960 : Math.max(920, fnColWidth + maxCols * perColWidth + paddingX * 2);
  const contentWidth = width - paddingX * 2;
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
  }

  const notesMeasure = measureNotesBanner(mCtx, detail.schedule.notes, contentWidth);

  const measuredChunks = chunks.map((chunk) => {
    const colWidth = (contentWidth - fnColWidth) / chunk.columns.length;
    mCtx.font = `600 16px ${SANS_FONT}`;
    const colTitles = chunk.columns.map((col) => wrapText(mCtx, col.title, colWidth - 16));
    const maxTitleLines = Math.max(1, ...colTitles.map((lines) => lines.length));
    const headerH = 56 + maxTitleLines * 20 + 10;

    const rowHeights = chunk.rows.map((row) => {
      mCtx.font = `600 16px ${SANS_FONT}`;
      const labelLines = wrapText(mCtx, row.label, fnColWidth - 20);
      let maxCellH = Math.max(1, labelLines.length) * 21 + 18;

      for (const cell of row.cells) {
        mCtx.font = `600 17px ${SANS_FONT}`;
        const nameLines: string[] = [];
        for (const name of cell.names) {
          nameLines.push(...wrapText(mCtx, name, colWidth - 16));
        }
        const badgeH = cell.missingCount > 0 ? 24 : 0;
        const cellH = nameLines.length * 22 + badgeH + 18;
        if (cellH > maxCellH) {
          maxCellH = cellH;
        }
      }
      return { height: Math.max(42, maxCellH), labelLines };
    });

    const totalH = headerH + rowHeights.reduce((sum, r) => sum + r.height, 0);
    return { colWidth, colTitles, headerH, rowHeights, totalH };
  });

  // Service notes summary under table
  const serviceNotesItems = sortServicesChronologically(detail.services)
    .filter((svc) => svc.notes && svc.notes.trim())
    .map((svc) => `${formatServiceDatePtBr(svc.serviceDate)} (${svc.title}): ${svc.notes!.trim()}`);

  mCtx.font = `500 16px ${SANS_FONT}`;
  const serviceNotesLines = serviceNotesItems.flatMap((item) =>
    wrapText(mCtx, `• ${item}`, contentWidth - 28),
  );
  const serviceNotesH = serviceNotesLines.length > 0 ? 34 + serviceNotesLines.length * 22 + 14 : 0;

  const notesGap = notesMeasure.height > 0 ? notesMeasure.height + 20 : 0;
  const tablesTotalH =
    measuredChunks.length === 0
      ? 80
      : measuredChunks.reduce((sum, c) => sum + c.totalH, 0) +
        Math.max(0, measuredChunks.length - 1) * 20;
  const serviceNotesGap = serviceNotesH > 0 ? serviceNotesH + 18 : 0;

  const totalHeight = 128 + 24 + notesGap + tablesTotalH + serviceNotesGap + 24 + 48;

  const canvas = document.createElement('canvas');
  canvas.width = width * RETINA_SCALE;
  canvas.height = totalHeight * RETINA_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a imagem.');
  }

  ctx.scale(RETINA_SCALE, RETINA_SCALE);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, totalHeight);

  let cursorY = drawHeader(
    ctx,
    width,
    paddingX,
    'Escala de Louvor',
    monthLabel,
    options.churchName,
    palette,
  );
  cursorY += 24;

  if (notesMeasure.height > 0) {
    drawNotesBanner(
      ctx,
      paddingX,
      cursorY,
      contentWidth,
      notesMeasure.lines,
      notesMeasure.height,
      palette,
    );
    cursorY += notesMeasure.height + 20;
  }

  if (chunks.length === 0) {
    drawRoundedRect(ctx, paddingX, cursorY, contentWidth, 72, 12);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.stroke();
    ctx.font = `500 17px ${SANS_FONT}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Nenhum culto cadastrado para este mês.', width / 2, cursorY + 36);
    ctx.textAlign = 'left';
    cursorY += 80;
  } else {
    chunks.forEach((chunk, chunkIdx) => {
      const m = measuredChunks[chunkIdx]!;
      const tableX = paddingX;
      const tableY = cursorY;

      drawRoundedRect(ctx, tableX, tableY, contentWidth, m.totalH, 12);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Header row
      drawTopRoundedRect(ctx, tableX + 0.5, tableY + 0.5, contentWidth - 1, m.headerH, 12);
      ctx.fillStyle = palette.cardHeaderBg;
      ctx.fill();

      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = `700 14px ${SANS_FONT}`;
      ctx.fillStyle = palette.muted;
      ctx.fillText('FUNÇÃO', tableX + 12, tableY + 18);

      chunk.columns.forEach((col, colIdx) => {
        const colX = tableX + fnColWidth + colIdx * m.colWidth;
        // Vertical separator
        ctx.beginPath();
        ctx.moveTo(colX, tableY);
        ctx.lineTo(colX, tableY + m.totalH);
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 0.75;
        ctx.stroke();

        ctx.font = `700 16px ${SANS_FONT}`;
        ctx.fillStyle = palette.accent;
        ctx.fillText(col.shortDate.toUpperCase(), colX + 9, tableY + 12);

        ctx.font = `500 14px ${SANS_FONT}`;
        ctx.fillStyle = palette.muted;
        ctx.fillText(col.startTime, colX + 9, tableY + 33);

        ctx.font = `600 16px ${SANS_FONT}`;
        ctx.fillStyle = palette.ink;
        m.colTitles[colIdx]!.forEach((line, lIdx) => {
          ctx.fillText(line, colX + 9, tableY + 54 + lIdx * 20);
        });
      });

      let rowY = tableY + m.headerH;
      chunk.rows.forEach((row, rIdx) => {
        const rInfo = m.rowHeights[rIdx]!;
        const isMinister = row.category === WorshipFunctionCategory.MINISTER;

        if (isMinister) {
          ctx.fillStyle = palette.ministerTint;
          ctx.fillRect(tableX + 1, rowY, contentWidth - 2, rInfo.height);
        } else if (rIdx % 2 === 1) {
          ctx.fillStyle = palette.surfaceAlt;
          ctx.fillRect(tableX + 1, rowY, contentWidth - 2, rInfo.height);
        }

        ctx.beginPath();
        ctx.moveTo(tableX, rowY);
        ctx.lineTo(tableX + contentWidth, rowY);
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 0.75;
        ctx.stroke();

        ctx.font = `600 16px ${SANS_FONT}`;
        ctx.fillStyle = isMinister ? palette.accent : palette.muted;
        rInfo.labelLines.forEach((line, lIdx) => {
          ctx.fillText(line, tableX + 12, rowY + 9 + lIdx * 21);
        });

        row.cells.forEach((cell, cIdx) => {
          const colX = tableX + fnColWidth + cIdx * m.colWidth;
          // Vertical divider inside row
          ctx.beginPath();
          ctx.moveTo(colX, rowY);
          ctx.lineTo(colX, rowY + rInfo.height);
          ctx.strokeStyle = palette.border;
          ctx.lineWidth = 0.75;
          ctx.stroke();

          let cellY = rowY + 9;
          if (cell.names.length === 0 && cell.missingCount === 0) {
            ctx.font = `400 16px ${SANS_FONT}`;
            ctx.fillStyle = palette.muted;
            ctx.fillText('—', colX + 9, cellY);
          } else {
            ctx.font = `600 17px ${SANS_FONT}`;
            ctx.fillStyle = palette.ink;
            for (const name of cell.names) {
              const wrapped = wrapText(ctx, name, m.colWidth - 16);
              for (const wLine of wrapped) {
                ctx.fillText(wLine, colX + 9, cellY);
                cellY += 22;
              }
            }

            if (cell.missingCount > 0) {
              const openText = getOpenLabel(cell.missingCount);
              ctx.font = `600 13px ${SANS_FONT}`;
              const textW = ctx.measureText(openText).width;
              const badgeW = Math.min(m.colWidth - 18, textW + 12);
              const badgeH = 22;
              drawRoundedRect(ctx, colX + 9, cellY + 2, badgeW, badgeH, 11);
              ctx.fillStyle = palette.badgeOpenBg;
              ctx.fill();
              ctx.strokeStyle = palette.badgeOpenBorder;
              ctx.lineWidth = 0.75;
              ctx.stroke();
              ctx.fillStyle = palette.badgeOpenText;
              ctx.textBaseline = 'middle';
              ctx.fillText(openText, colX + 15, cellY + 2 + badgeH / 2);
              ctx.textBaseline = 'top';
            }
          }
        });

        rowY += rInfo.height;
      });

      cursorY += m.totalH + 20;
    });
  }

  if (serviceNotesH > 0) {
    drawRoundedRect(ctx, paddingX, cursorY, contentWidth, serviceNotesH, 10);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `700 14px ${SANS_FONT}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText('OBSERVAÇÕES DOS CULTOS', paddingX + 14, cursorY + 12);

    ctx.font = `500 16px ${SANS_FONT}`;
    ctx.fillStyle = palette.ink;
    serviceNotesLines.forEach((line, idx) => {
      ctx.fillText(line, paddingX + 14, cursorY + 34 + idx * 22);
    });
  }

  drawFooter(ctx, width, totalHeight, paddingX, monthLabel, palette);
  return canvas;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] ?? '';
  const body = parts[1] ?? '';
  const mimeMatch = /data:(.*?);base64/.exec(header);
  const mime = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function renderScheduleImageBlob(
  detail: WorshipScheduleDetailDto,
  service: WorshipScheduleServiceDto | null,
  options: ScheduleImageOptions,
): Promise<RenderedScheduleImage> {
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // Proceed with fallback system fonts
  }

  const canvas = service
    ? renderSingleServiceCanvas(detail, service, options)
    : options.layout === 'table'
      ? renderMonthTableCanvas(detail, options)
      : renderMonthCardsCanvas(detail, options);

  const filename = buildScheduleImageFilename(detail, service);
  const dataUrl = canvas.toDataURL('image/png');

  const blob = await new Promise<Blob>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          resolve(dataUrlToBlob(dataUrl));
        }
      }, 'image/png');
    } else {
      resolve(dataUrlToBlob(dataUrl));
    }
  });

  return {
    blob,
    dataUrl,
    width: canvas.width,
    height: canvas.height,
    filename,
  };
}
