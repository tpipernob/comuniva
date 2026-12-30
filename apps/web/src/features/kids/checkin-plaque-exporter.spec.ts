import { describe, expect, it, vi } from 'vitest';
import {
  buildPrintablePlaquesHtml,
  printAllCheckinPlaques,
  renderCheckinPlaqueToCanvas,
  type CheckinPlaqueItem,
} from './checkin-plaque-exporter';

const SAMPLE_ITEMS: CheckinPlaqueItem[] = [
  {
    key: 'general',
    title: 'Recepção — Check-in Infantil',
    subtitle: 'Todas as salas (detecta sua sala pela escala do dia)',
    qrUrl: 'https://comuniva.app/checkin',
    displayUrl: 'https://comuniva.app/checkin',
    fileSlug: 'recepcao-geral',
  },
  {
    key: 'room-1',
    title: 'Berçário',
    subtitle: '0–2 anos',
    modeLabel: 'Com código de retirada',
    qrUrl: 'https://comuniva.app/checkin/550e8400-e29b-41d4-a716-446655440030',
    displayUrl: 'https://comuniva.app/checkin/bercario',
    fileSlug: 'bercario',
  },
];

describe('checkin-plaque-exporter', () => {
  it('renders a printable A5 portrait plaque onto a 2D canvas without throwing', () => {
    const fillRect = vi.fn();
    const fillText = vi.fn();
    const fakeCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      fillRect,
      fillText,
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      clip: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 14 })),
    } as unknown as CanvasRenderingContext2D;

    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => fakeCtx),
    } as unknown as HTMLCanvasElement;

    renderCheckinPlaqueToCanvas(canvas, {
      churchName: 'Igreja Missionária de Paranavaí',
      item: SAMPLE_ITEMS[1]!,
    });

    expect(canvas.width).toBe(1240);
    expect(canvas.height).toBe(1754);
    expect(fillText).toHaveBeenCalledWith('Berçário', expect.any(Number), expect.any(Number));
    expect(fillText).toHaveBeenCalledWith(
      'comuniva.app/checkin/bercario',
      expect.any(Number),
      expect.any(Number),
    );
    // Draws background + QR dark modules
    expect(fillRect.mock.calls.length).toBeGreaterThan(50);
  });

  it('builds self-contained printable HTML with inline SVG QR codes for all plaques and escapes HTML', () => {
    const html = buildPrintablePlaquesHtml('Igreja <Vida> & Paz', SAMPLE_ITEMS);
    expect(html).toContain('Igreja &lt;Vida&gt; &amp; Paz');
    expect(html).toContain('Recepção — Check-in Infantil');
    expect(html).toContain('Berçário');
    expect(html).toContain('comuniva.app/checkin/bercario');
    expect(html.match(/<svg /g)?.length).toBe(2);
    expect(html).toContain('@media print');
  });

  it('prints all plaques via a hidden iframe without relying on window.open popups and cleans up on afterprint', () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    const focusMock = vi.fn();
    const printMock = vi.fn();
    const afterPrintHandlers: Array<() => void> = [];

    const origCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(((
      tagName: string,
    ) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === 'iframe') {
        const fakeDoc = {
          open: vi.fn(),
          write: vi.fn(),
          close: vi.fn(),
        };
        const fakeWin = {
          document: fakeDoc,
          focus: focusMock,
          print: printMock,
          addEventListener: vi.fn((event: string, cb: () => void) => {
            if (event === 'afterprint') {
              afterPrintHandlers.push(cb);
            }
          }),
        };
        Object.defineProperty(el, 'contentWindow', { value: fakeWin, configurable: true });
        Object.defineProperty(el, 'contentDocument', { value: fakeDoc, configurable: true });
      }
      return el;
    }) as typeof document.createElement);

    const result = printAllCheckinPlaques('Igreja Missionária', SAMPLE_ITEMS);

    expect(result).toBe(true);
    expect(openSpy).not.toHaveBeenCalled();
    expect(focusMock).toHaveBeenCalledTimes(1);
    expect(printMock).toHaveBeenCalledTimes(1);

    const iframe = document.querySelector('iframe[data-comuniva-print-frame="true"]');
    expect(iframe).not.toBeNull();
    expect(afterPrintHandlers).toHaveLength(1);

    // Cleanup on afterprint
    afterPrintHandlers.forEach((cb) => cb());
    expect(document.querySelector('iframe[data-comuniva-print-frame="true"]')).toBeNull();

    createElementSpy.mockRestore();
    openSpy.mockRestore();
  });
});
