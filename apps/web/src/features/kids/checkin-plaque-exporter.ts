import { APP_BRAND } from '@comuniva/shared';
import { encodeQrCodeMatrix, qrMatrixToSvgMarkup } from './qr-code-matrix';

export interface CheckinPlaqueItem {
  key: string;
  title: string;
  subtitle: string;
  modeLabel?: string;
  qrUrl: string;
  displayUrl: string;
  fileSlug: string;
}

export interface RenderCheckinPlaqueOptions {
  churchName: string;
  item: CheckinPlaqueItem;
}

const PLAQUE_WIDTH = 1240;
const PLAQUE_HEIGHT = 1754; // A5 portrait @ ~210 DPI

const BRAND_NAVY = '#16324f';
const BRAND_AMBER = '#c67d3b';
const SURFACE_BG = '#f5f7fa';
const CARD_BG = '#ffffff';
const INK_COLOR = '#0f172a';
const MUTED_COLOR = '#475569';
const BORDER_COLOR = '#cbd5e1';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBrandMonogram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.24));
  ctx.fillStyle = BRAND_NAVY;
  ctx.fill();

  // "C" arc in white
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;
  const r = size * 0.28;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.28, Math.PI * 1.72, false);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(4, size * 0.11);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Amber cross accent
  const crossX = x + size * 0.65;
  const crossY = y + size * 0.5;
  const arm = size * 0.11;
  ctx.strokeStyle = BRAND_AMBER;
  ctx.lineWidth = Math.max(3, size * 0.075);
  ctx.beginPath();
  ctx.moveTo(crossX, crossY - arm);
  ctx.lineTo(crossX, crossY + arm);
  ctx.moveTo(crossX - arm * 0.8, crossY - arm * 0.18);
  ctx.lineTo(crossX + arm * 0.8, crossY - arm * 0.18);
  ctx.stroke();
}

function drawWrappedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2,
): number {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) {
        break;
      }
    }
  }
  if (current) {
    lines.push(current);
  }

  lines.slice(0, maxLines).forEach((line, index) => {
    ctx.fillText(line, centerX, startY + index * lineHeight);
  });

  return startY + Math.min(lines.length, maxLines) * lineHeight;
}

export function renderCheckinPlaqueToCanvas(
  canvas: HTMLCanvasElement,
  options: RenderCheckinPlaqueOptions,
): void {
  canvas.width = PLAQUE_WIDTH;
  canvas.height = PLAQUE_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o canvas para gerar a placa.');
  }

  const centerX = PLAQUE_WIDTH / 2;

  // Background
  ctx.fillStyle = SURFACE_BG;
  ctx.fillRect(0, 0, PLAQUE_WIDTH, PLAQUE_HEIGHT);

  // Main printable card frame
  const margin = 64;
  const cardX = margin;
  const cardY = margin;
  const cardW = PLAQUE_WIDTH - margin * 2;
  const cardH = PLAQUE_HEIGHT - margin * 2;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = CARD_BG;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = BORDER_COLOR;
  ctx.stroke();

  // Top Navy header band
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.clip();
  ctx.fillStyle = BRAND_NAVY;
  ctx.fillRect(cardX, cardY, cardW, 240);
  ctx.fillStyle = BRAND_AMBER;
  ctx.fillRect(cardX, cardY + 232, cardW, 8);
  ctx.restore();

  // Header brand + church name
  drawBrandMonogram(ctx, cardX + 56, cardY + 62, 108);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(APP_BRAND.name, cardX + 190, cardY + 114);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 28px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(options.churchName.trim().slice(0, 44), cardX + 190, cardY + 158);

  ctx.fillStyle = '#f6c58f';
  ctx.font = '600 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('MINISTÉRIO INFANTIL · CHECK-IN', cardX + 190, cardY + 198);

  // Room / Reception title
  ctx.textAlign = 'center';
  ctx.fillStyle = INK_COLOR;
  ctx.font = '700 66px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const afterTitleY = drawWrappedCenteredText(
    ctx,
    options.item.title,
    centerX,
    cardY + 350,
    cardW - 120,
    76,
    2,
  );

  // Subtitle (age range / description)
  ctx.fillStyle = MUTED_COLOR;
  ctx.font = '500 34px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(options.item.subtitle, centerX, afterTitleY + 24);

  // Optional mode badge pill
  let qrTopY = afterTitleY + 86;
  if (options.item.modeLabel) {
    ctx.font = '600 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const pillText = options.item.modeLabel;
    const textWidth = ctx.measureText(pillText).width;
    const pillW = textWidth + 56;
    const pillH = 52;
    drawRoundedRect(ctx, centerX - pillW / 2, afterTitleY + 54, pillW, pillH, 26);
    ctx.fillStyle = '#e8eef5';
    ctx.fill();
    ctx.fillStyle = BRAND_NAVY;
    ctx.fillText(pillText, centerX, afterTitleY + 89);
    qrTopY = afterTitleY + 144;
  }

  // QR code container with generous quiet zone
  const qrBoxSize = 680;
  const qrBoxX = Math.round(centerX - qrBoxSize / 2);
  const qrBoxY = Math.min(qrTopY, cardY + 620);

  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = BORDER_COLOR;
  ctx.stroke();

  const qrMatrix = encodeQrCodeMatrix(options.item.qrUrl);
  const quietZone = 4;
  const totalModules = qrMatrix.size + quietZone * 2;
  const innerPad = 24;
  const drawArea = qrBoxSize - innerPad * 2;
  const moduleSize = Math.floor(drawArea / totalModules);
  const actualQrPx = moduleSize * totalModules;
  const startX = qrBoxX + Math.floor((qrBoxSize - actualQrPx) / 2);
  const startY = qrBoxY + Math.floor((qrBoxSize - actualQrPx) / 2);

  ctx.fillStyle = '#000000';
  for (let row = 0; row < qrMatrix.size; row += 1) {
    for (let col = 0; col < qrMatrix.size; col += 1) {
      if (qrMatrix.modules[row]![col]) {
        ctx.fillRect(
          startX + (col + quietZone) * moduleSize,
          startY + (row + quietZone) * moduleSize,
          moduleSize,
          moduleSize,
        );
      }
    }
  }

  // Instructions
  const footerBaseY = qrBoxY + qrBoxSize + 86;
  ctx.fillStyle = INK_COLOR;
  ctx.font = '700 36px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Aponte a câmera do celular', centerX, footerBaseY);

  ctx.fillStyle = MUTED_COLOR;
  ctx.font = '500 30px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`para abrir direto o check-in no ${APP_BRAND.name}`, centerX, footerBaseY + 46);

  // Readable short URL box
  const displayUrlText = options.item.displayUrl.replace(/^https?:\/\//, '');
  ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const urlPillW = Math.min(cardW - 112, Math.max(520, ctx.measureText(displayUrlText).width + 64));
  const urlPillH = 62;
  const urlPillY = cardY + cardH - 116;

  drawRoundedRect(ctx, centerX - urlPillW / 2, urlPillY, urlPillW, urlPillH, 16);
  ctx.fillStyle = SURFACE_BG;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = BORDER_COLOR;
  ctx.stroke();

  ctx.fillStyle = BRAND_NAVY;
  ctx.fillText(displayUrlText, centerX, urlPillY + 40);
}

export async function exportCheckinPlaqueBlob(options: RenderCheckinPlaqueOptions): Promise<Blob> {
  const canvas = document.createElement('canvas');
  renderCheckinPlaqueToCanvas(canvas, options);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Não foi possível exportar a imagem da placa.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function downloadCheckinPlaquePng(options: RenderCheckinPlaqueOptions): Promise<void> {
  const blob = await exportCheckinPlaqueBlob(options);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `placa-checkin-${options.item.fileSlug}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPrintablePlaquesHtml(
  churchName: string,
  items: ReadonlyArray<CheckinPlaqueItem>,
): string {
  const cards = items
    .map((item) => {
      const matrix = encodeQrCodeMatrix(item.qrUrl);
      const svg = qrMatrixToSvgMarkup(matrix, {
        quietZone: 4,
        fgColor: '#000000',
        bgColor: '#ffffff',
      });
      const shortDisplay = item.displayUrl.replace(/^https?:\/\//, '');

      return `
        <article class="plaque">
          <header class="plaque-header">
            <div class="brand-dot" aria-hidden="true">C</div>
            <div>
              <div class="brand-title">${APP_BRAND.name} · ${escapeHtml(churchName)}</div>
              <div class="brand-sub">Ministério Infantil · Check-in</div>
            </div>
          </header>
          <div class="plaque-body">
            <h2>${escapeHtml(item.title)}</h2>
            <p class="subtitle">${escapeHtml(item.subtitle)}</p>
            ${item.modeLabel ? `<span class="pill">${escapeHtml(item.modeLabel)}</span>` : ''}
            <div class="qr-frame">${svg}</div>
            <p class="instruction">Aponte a câmera do celular para iniciar o check-in</p>
            <p class="url">${escapeHtml(shortDisplay)}</p>
          </div>
        </article>
      `;
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Placas QR Code — Check-in Infantil (${escapeHtml(churchName)})</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16mm 12mm;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #f5f7fa;
      color: #0f172a;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10mm;
      max-width: 190mm;
      margin: 0 auto;
    }
    .plaque {
      background: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
    }
    .plaque-header {
      background: #16324f;
      color: #ffffff;
      padding: 12px 16px;
      border-bottom: 3px solid #c67d3b;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-dot {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      background: rgba(255,255,255,0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 16px;
      flex-shrink: 0;
    }
    .brand-title { font-size: 12px; font-weight: 700; }
    .brand-sub { font-size: 10px; color: #f6c58f; text-transform: uppercase; letter-spacing: 0.04em; }
    .plaque-body {
      padding: 16px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    h2 { margin: 0; font-size: 20px; line-height: 1.2; color: #0f172a; }
    .subtitle { margin: 0; font-size: 12px; color: #475569; }
    .pill {
      display: inline-block;
      background: #e8eef5;
      color: #16324f;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
    }
    .qr-frame {
      width: 52mm;
      height: 52mm;
      padding: 4px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      margin: 6px 0;
    }
    .qr-frame svg { width: 100%; height: 100%; display: block; }
    .instruction { margin: 0; font-size: 12px; font-weight: 600; color: #0f172a; }
    .url {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      color: #16324f;
      background: #f5f7fa;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 4px 8px;
      word-break: break-all;
    }
    @media print {
      * {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      body { background: #ffffff; padding: 8mm; }
    }
  </style>
</head>
<body>
  <main class="grid">
    ${cards}
  </main>
</body>
</html>`;
}

export function printAllCheckinPlaques(
  churchName: string,
  items: ReadonlyArray<CheckinPlaqueItem>,
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined' || items.length === 0) {
    return false;
  }

  const html = buildPrintablePlaquesHtml(churchName, items);

  // Clean up any leftover print iframe from a previous attempt
  document
    .querySelectorAll('iframe[data-comuniva-print-frame="true"]')
    .forEach((node) => node.remove());

  const iframe = document.createElement('iframe');
  iframe.setAttribute('data-comuniva-print-frame', 'true');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  document.body.appendChild(iframe);

  const frameWindow = iframe.contentWindow;
  const frameDoc = iframe.contentDocument ?? frameWindow?.document;

  if (!frameWindow || !frameDoc) {
    iframe.remove();
    return false;
  }

  let cleaned = false;
  const fallbackTimer = window.setTimeout(() => {
    cleanup();
  }, 60_000);

  function cleanup() {
    if (cleaned) {
      return;
    }
    cleaned = true;
    window.clearTimeout(fallbackTimer);
    iframe.remove();
  }

  frameWindow.addEventListener?.('afterprint', cleanup, { once: true });

  try {
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();
    frameWindow.focus();
    frameWindow.print();
    return true;
  } catch {
    cleanup();
    return false;
  }
}
