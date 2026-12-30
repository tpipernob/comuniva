import {
  APP_BRAND,
  KidsLessonMaterialStatus,
  KidsRotationOccurrenceStatus,
  type KidsAnnualScheduleDetailDto,
} from '@comuniva/shared';
import {
  KIDS_MONTH_NAMES_PT_BR,
  KIDS_WEEKDAY_INITIALS_PT_BR,
  formatKidsScheduleShortDate,
  getContrastTextColor,
  getMemberShortName,
} from './kids-scheduling-helpers';

export type KidsScheduleImageMode = 'annual' | 'room';
export type KidsScheduleImageTheme = 'light' | 'dark';

export interface KidsScheduleImageOptions {
  mode: KidsScheduleImageMode;
  theme: KidsScheduleImageTheme;
  churchName?: string;
  roomId?: string;
  periodStartDate?: string;
  periodEndDate?: string;
  periodLabel?: string;
}

export interface RenderedKidsScheduleImage {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
}

export interface KidsAnnualLegendLine {
  teamId: string;
  teamName: string;
  colorHex: string;
  summaryText: string;
}

export interface KidsAnnualCalendarMonthModel {
  monthIndex: number;
  monthLabel: string;
  firstWeekday: number;
  daysInMonth: number;
  dayColorByDay: Map<number, string>;
  noKidsDays: Set<number>;
}

export interface KidsAnnualCalendarModel {
  year: number;
  title: string;
  months: KidsAnnualCalendarMonthModel[];
  legend: KidsAnnualLegendLine[];
}

export interface KidsRoomTableRowModel {
  teamId: string;
  teamName: string;
  colorHex: string;
  membersText: string;
  cells: Array<{
    occurrenceId: string;
    dateLabel: string;
    status: KidsRotationOccurrenceStatus;
    lessonTitle: string | null;
    materialStatus: KidsLessonMaterialStatus;
  }>;
}

export interface KidsRoomLessonsTableModel {
  roomName: string;
  periodLabel: string;
  maxCols: number;
  rows: KidsRoomTableRowModel[];
}

function slugifyFilename(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function buildKidsAnnualCalendarModel(
  detail: KidsAnnualScheduleDetailDto,
): KidsAnnualCalendarModel {
  const months: KidsAnnualCalendarMonthModel[] = [];
  for (let m = 0; m < 12; m += 1) {
    const firstWeekday = new Date(Date.UTC(detail.year, m, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(detail.year, m + 1, 0)).getUTCDate();
    const dayColorByDay = new Map<number, string>();
    const noKidsDays = new Set<number>();

    const prefix = `${detail.year}-${String(m + 1).padStart(2, '0')}-`;
    for (const occ of detail.occurrences) {
      if (!occ.serviceDate.startsWith(prefix)) continue;
      const day = Number(occ.serviceDate.slice(8, 10));
      if (occ.status === KidsRotationOccurrenceStatus.NO_KIDS) {
        noKidsDays.add(day);
      } else if (occ.teamColorHex) {
        dayColorByDay.set(day, occ.teamColorHex);
      }
    }

    months.push({
      monthIndex: m,
      monthLabel: KIDS_MONTH_NAMES_PT_BR[m]!.toUpperCase(),
      firstWeekday,
      daysInMonth,
      dayColorByDay,
      noKidsDays,
    });
  }

  const legend: KidsAnnualLegendLine[] = detail.teams.map((team) => {
    const byRoom = new Map<string, string[]>();
    for (const member of team.members) {
      const list = byRoom.get(member.roomName) ?? [];
      list.push(getMemberShortName(member));
      byRoom.set(member.roomName, list);
    }
    const parts = [...byRoom.entries()].map(
      ([roomName, names]) => `${roomName} (${names.join(', ')})`,
    );
    return {
      teamId: team.id,
      teamName: team.name,
      colorHex: team.colorHex,
      summaryText: parts.length > 0 ? parts.join(' · ') : 'Sem voluntários vinculados',
    };
  });

  return {
    year: detail.year,
    title: detail.title,
    months,
    legend,
  };
}

export function buildKidsRoomLessonsTableModel(
  detail: KidsAnnualScheduleDetailDto,
  roomId: string,
  periodStartDate?: string,
  periodEndDate?: string,
  periodLabel?: string,
): KidsRoomLessonsTableModel {
  const room = detail.eligibleRooms.find((r) => r.id === roomId);
  const filteredOccs = detail.occurrences.filter((occ) => {
    if (occ.status !== KidsRotationOccurrenceStatus.SCHEDULED) return false;
    if (periodStartDate && occ.serviceDate < periodStartDate) return false;
    if (periodEndDate && occ.serviceDate > periodEndDate) return false;
    return true;
  });

  const rows: KidsRoomTableRowModel[] = detail.teams.map((team) => {
    const members = team.members
      .filter((m) => m.roomId === roomId)
      .map((m) => getMemberShortName(m));
    const teamOccs = filteredOccs.filter((occ) => occ.teamId === team.id);
    return {
      teamId: team.id,
      teamName: team.name,
      colorHex: team.colorHex,
      membersText: members.length > 0 ? members.join(', ') : 'A definir',
      cells: teamOccs.map((occ) => {
        const lesson = occ.lessons.find((l) => l.roomId === roomId);
        return {
          occurrenceId: occ.id,
          dateLabel: formatKidsScheduleShortDate(occ.serviceDate),
          status: occ.status,
          lessonTitle: lesson?.lessonTitle ?? null,
          materialStatus: lesson?.materialStatus ?? KidsLessonMaterialStatus.PENDING,
        };
      }),
    };
  });

  const maxCols = Math.max(1, ...rows.map((r) => r.cells.length));

  return {
    roomName: room?.name ?? 'Sala',
    periodLabel: periodLabel ?? String(detail.year),
    maxCols,
    rows,
  };
}

function getPalette(theme: KidsScheduleImageTheme) {
  if (theme === 'dark') {
    return {
      bg: '#0F172A',
      card: '#1E293B',
      border: '#334155',
      ink: '#F8FAFC',
      muted: '#94A3B8',
      headerAccent: '#C67D3B',
      deliveredBg: '#064E3B',
      deliveredInk: '#A7F3D0',
      pendingBg: '#451A03',
      pendingInk: '#FDE68A',
      noKidsBg: '#334155',
      noKidsInk: '#CBD5E1',
    };
  }
  return {
    bg: '#FAF8F5',
    card: '#FFFFFF',
    border: '#E5DFD6',
    ink: '#16324F',
    muted: '#5C6B7A',
    headerAccent: '#C67D3B',
    deliveredBg: '#ECFDF5',
    deliveredInk: '#065F46',
    pendingBg: '#FFFBEB',
    pendingInk: '#92400E',
    noKidsBg: '#E2E8F0',
    noKidsInk: '#475569',
  };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0]!;

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        current = words.slice(i).join(' ');
        break;
      }
      current = words[i]!;
    }
  }
  lines.push(current);

  const last = lines[lines.length - 1]!;
  if (ctx.measureText(last).width > maxWidth) {
    let trimmed = last;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lines.length - 1] = `${trimmed}…`;
  }
  return lines;
}

function drawAnnualCalendarCanvas(
  detail: KidsAnnualScheduleDetailDto,
  options: KidsScheduleImageOptions,
): { canvas: HTMLCanvasElement; width: number; height: number; filename: string } {
  const model = buildKidsAnnualCalendarModel(detail);
  const palette = getPalette(options.theme);
  const scale = 2;
  const width = 1280;
  const padX = 56;
  const headerH = 148;
  const monthCols = 4;
  const monthRows = 3;
  const monthGapX = 28;
  const monthGapY = 26;
  const monthW = (width - padX * 2 - monthGapX * (monthCols - 1)) / monthCols;
  const monthH = 228;
  const legendLineH = 34;
  const legendH = Math.max(88, 36 + model.legend.length * legendLineH);
  const height = headerH + monthRows * monthH + (monthRows - 1) * monthGapY + legendH + 56;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = palette.muted;
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText((options.churchName ?? APP_BRAND.name).toUpperCase(), padX, 46);

  ctx.fillStyle = palette.ink;
  ctx.font = '700 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(model.year), width / 2, 72);

  ctx.fillStyle = palette.headerAccent;
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('MINISTÉRIO INFANTIL · ESCALA ANUAL', width / 2, 102);

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, 124);
  ctx.lineTo(width - padX, 124);
  ctx.stroke();

  // Months 4x3 grid
  const startY = headerH;
  for (const month of model.months) {
    const col = month.monthIndex % monthCols;
    const row = Math.floor(month.monthIndex / monthCols);
    const x = padX + col * (monthW + monthGapX);
    const y = startY + row * (monthH + monthGapY);

    ctx.fillStyle = palette.card;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, monthW, monthH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.ink;
    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(month.monthLabel, x + monthW / 2, y + 28);

    const cellW = (monthW - 24) / 7;
    const gridX = x + 12;
    const weekdayY = y + 54;
    ctx.fillStyle = palette.muted;
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    for (let wd = 0; wd < 7; wd += 1) {
      ctx.fillText(KIDS_WEEKDAY_INITIALS_PT_BR[wd]!, gridX + wd * cellW + cellW / 2, weekdayY);
    }

    const rowH = 26;
    for (let day = 1; day <= month.daysInMonth; day += 1) {
      const slot = month.firstWeekday + day - 1;
      const dCol = slot % 7;
      const dRow = Math.floor(slot / 7);
      const cx = gridX + dCol * cellW + cellW / 2;
      const cy = weekdayY + 22 + dRow * rowH;

      const teamColor = month.dayColorByDay.get(day);
      const isNoKids = month.noKidsDays.has(day);

      if (teamColor) {
        ctx.fillStyle = teamColor;
        ctx.beginPath();
        ctx.arc(cx, cy - 4, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = getContrastTextColor(teamColor);
        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      } else if (isNoKids) {
        ctx.fillStyle = palette.noKidsBg;
        ctx.beginPath();
        ctx.arc(cx, cy - 4, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = palette.noKidsInk;
        ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      } else {
        ctx.fillStyle = palette.ink;
        ctx.font = '500 11.5px system-ui, -apple-system, sans-serif';
      }
      ctx.textAlign = 'center';
      ctx.fillText(String(day), cx, cy);
    }
  }

  // Bottom Legend
  const legendY = startY + monthRows * monthH + (monthRows - 1) * monthGapY + 20;
  ctx.fillStyle = palette.card;
  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.roundRect(padX, legendY, width - padX * 2, legendH, 12);
  ctx.fill();
  ctx.stroke();

  model.legend.forEach((line, idx) => {
    const ly = legendY + 34 + idx * legendLineH;
    ctx.fillStyle = line.colorHex;
    ctx.beginPath();
    ctx.arc(padX + 24, ly - 5, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.ink;
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    const label = `${line.teamName}: `;
    ctx.fillText(label, padX + 42, ly);
    const labelW = ctx.measureText(label).width;

    ctx.fillStyle = palette.muted;
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    const maxW = width - padX * 2 - 64 - labelW;
    const summaryLine = wrapText(ctx, line.summaryText, maxW, 1)[0] ?? '';
    ctx.fillText(summaryLine, padX + 42 + labelW, ly);
  });

  return {
    canvas,
    width,
    height,
    filename: `escala-infantil-${model.year}.png`,
  };
}

function drawRoomLessonsCanvas(
  detail: KidsAnnualScheduleDetailDto,
  options: KidsScheduleImageOptions,
): { canvas: HTMLCanvasElement; width: number; height: number; filename: string } {
  const roomId = options.roomId ?? detail.eligibleRooms[0]?.id ?? '';
  const model = buildKidsRoomLessonsTableModel(
    detail,
    roomId,
    options.periodStartDate,
    options.periodEndDate,
    options.periodLabel,
  );
  const palette = getPalette(options.theme);
  const scale = 2;
  const padX = 48;
  const teamColW = 220;
  const cellW = 190;
  const maxVisibleCols = Math.max(1, Math.min(model.maxCols, 6));
  const width = Math.max(920, padX * 2 + teamColW + maxVisibleCols * cellW);
  const headerH = 128;
  const rowH = 112;
  const tableHeaderH = 44;
  const height = headerH + tableHeaderH + Math.max(1, model.rows.length) * rowH + 56;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');
  ctx.scale(scale, scale);

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.muted;
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText((options.churchName ?? APP_BRAND.name).toUpperCase(), padX, 42);

  ctx.fillStyle = palette.ink;
  ctx.font = '700 28px Georgia, serif';
  ctx.fillText(`Programação ${model.roomName}`, padX, 78);

  ctx.fillStyle = palette.headerAccent;
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Ministério Infantil · ${model.periodLabel}`, padX, 102);

  // Table container
  const tableX = padX;
  const tableY = headerH;
  const tableW = width - padX * 2;
  const actualCellW = (tableW - teamColW) / maxVisibleCols;

  ctx.fillStyle = palette.card;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.fillRect(tableX, tableY, tableW, tableHeaderH + Math.max(1, model.rows.length) * rowH);
  ctx.strokeRect(tableX, tableY, tableW, tableHeaderH + Math.max(1, model.rows.length) * rowH);

  // Table header row
  ctx.fillStyle = palette.ink;
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('Equipe', tableX + 16, tableY + 27);
  for (let c = 0; c < maxVisibleCols; c += 1) {
    const cx = tableX + teamColW + c * actualCellW;
    ctx.strokeStyle = palette.border;
    ctx.beginPath();
    ctx.moveTo(cx, tableY);
    ctx.lineTo(cx, tableY + tableHeaderH + Math.max(1, model.rows.length) * rowH);
    ctx.stroke();
    ctx.fillStyle = palette.ink;
    ctx.fillText('Data · Lição', cx + 12, tableY + 27);
  }

  ctx.strokeStyle = palette.border;
  ctx.beginPath();
  ctx.moveTo(tableX, tableY + tableHeaderH);
  ctx.lineTo(tableX + tableW, tableY + tableHeaderH);
  ctx.stroke();

  model.rows.forEach((row, rIdx) => {
    const ry = tableY + tableHeaderH + rIdx * rowH;
    if (rIdx > 0) {
      ctx.strokeStyle = palette.border;
      ctx.beginPath();
      ctx.moveTo(tableX, ry);
      ctx.lineTo(tableX + tableW, ry);
      ctx.stroke();
    }

    // Team column
    ctx.fillStyle = row.colorHex;
    ctx.beginPath();
    ctx.arc(tableX + 20, ry + 28, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.ink;
    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(row.teamName, tableX + 34, ry + 33);

    ctx.fillStyle = palette.muted;
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    const memberLines = wrapText(ctx, row.membersText, teamColW - 28, 3);
    memberLines.forEach((line, lIdx) => {
      ctx.fillText(line, tableX + 16, ry + 56 + lIdx * 16);
    });

    // Cells
    row.cells.slice(0, maxVisibleCols).forEach((cell, cIdx) => {
      const cx = tableX + teamColW + cIdx * actualCellW;
      const delivered = cell.materialStatus === KidsLessonMaterialStatus.DELIVERED;

      ctx.fillStyle = cell.lessonTitle ? palette.ink : palette.muted;
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(cell.dateLabel, cx + 12, ry + 26);

      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      const titleLines = wrapText(
        ctx,
        cell.lessonTitle ?? 'Aguardando material',
        actualCellW - 24,
        2,
      );
      titleLines.forEach((line, lIdx) => {
        ctx.fillText(line, cx + 12, ry + 48 + lIdx * 16);
      });

      const badgeLabel = delivered ? 'Entregue' : 'Pendente';
      ctx.fillStyle = delivered ? palette.deliveredBg : palette.pendingBg;
      ctx.beginPath();
      ctx.roundRect(cx + 12, ry + rowH - 30, 74, 20, 10);
      ctx.fill();
      ctx.fillStyle = delivered ? palette.deliveredInk : palette.pendingInk;
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.fillText(badgeLabel, cx + 24, ry + rowH - 16);
    });
  });

  const roomSlug = slugifyFilename(model.roomName) || 'sala';
  return {
    canvas,
    width,
    height,
    filename: `licoes-${roomSlug}-${detail.year}.png`,
  };
}

export async function renderKidsScheduleImageBlob(
  detail: KidsAnnualScheduleDetailDto,
  options: KidsScheduleImageOptions,
): Promise<RenderedKidsScheduleImage> {
  const { canvas, width, height, filename } =
    options.mode === 'annual'
      ? drawAnnualCalendarCanvas(detail, options)
      : drawRoomLessonsCanvas(detail, options);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Falha ao gerar imagem PNG.'));
    }, 'image/png');
  });

  return { blob, dataUrl, width, height, filename };
}
