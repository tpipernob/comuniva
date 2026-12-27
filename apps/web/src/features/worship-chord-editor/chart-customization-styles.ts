import type { ChartHighlightColor } from '@comuniva/shared';

export interface ChartHighlightOption {
  id: ChartHighlightColor;
  label: string;
  swatchClass: string;
  sectionLight: string;
  sectionDark: string;
  lineLight: string;
  lineDark: string;
  noteLight: string;
  noteDark: string;
  pdfFillRgb: [number, number, number];
  pdfBorderRgb: [number, number, number];
}

export const CHART_HIGHLIGHT_OPTIONS: readonly ChartHighlightOption[] = [
  {
    id: 'amber',
    label: 'Amarelo',
    swatchClass: 'bg-amber-400 border-amber-600',
    sectionLight: 'rounded-lg border-l-4 border-amber-500 bg-amber-50/80 p-3',
    sectionDark: 'rounded-lg border-l-4 border-amber-400 bg-amber-400/12 p-3',
    lineLight: 'rounded border-l-2 border-amber-500 bg-amber-100/75 px-2 py-0.5',
    lineDark: 'rounded border-l-2 border-amber-400 bg-amber-400/18 px-2 py-0.5',
    noteLight: 'border border-amber-300 bg-amber-100/90 text-amber-950',
    noteDark: 'border border-amber-400/40 bg-amber-400/15 text-amber-100',
    pdfFillRgb: [254, 243, 199],
    pdfBorderRgb: [217, 119, 6],
  },
  {
    id: 'emerald',
    label: 'Verde',
    swatchClass: 'bg-emerald-500 border-emerald-700',
    sectionLight: 'rounded-lg border-l-4 border-emerald-500 bg-emerald-50/80 p-3',
    sectionDark: 'rounded-lg border-l-4 border-emerald-400 bg-emerald-400/12 p-3',
    lineLight: 'rounded border-l-2 border-emerald-500 bg-emerald-100/75 px-2 py-0.5',
    lineDark: 'rounded border-l-2 border-emerald-400 bg-emerald-400/18 px-2 py-0.5',
    noteLight: 'border border-emerald-300 bg-emerald-100/90 text-emerald-950',
    noteDark: 'border border-emerald-400/40 bg-emerald-400/15 text-emerald-100',
    pdfFillRgb: [209, 250, 229],
    pdfBorderRgb: [5, 150, 105],
  },
  {
    id: 'sky',
    label: 'Azul',
    swatchClass: 'bg-sky-500 border-sky-700',
    sectionLight: 'rounded-lg border-l-4 border-sky-500 bg-sky-50/80 p-3',
    sectionDark: 'rounded-lg border-l-4 border-sky-400 bg-sky-400/12 p-3',
    lineLight: 'rounded border-l-2 border-sky-500 bg-sky-100/75 px-2 py-0.5',
    lineDark: 'rounded border-l-2 border-sky-400 bg-sky-400/18 px-2 py-0.5',
    noteLight: 'border border-sky-300 bg-sky-100/90 text-sky-950',
    noteDark: 'border border-sky-400/40 bg-sky-400/15 text-sky-100',
    pdfFillRgb: [224, 242, 254],
    pdfBorderRgb: [2, 132, 199],
  },
  {
    id: 'rose',
    label: 'Vermelho',
    swatchClass: 'bg-rose-500 border-rose-700',
    sectionLight: 'rounded-lg border-l-4 border-rose-500 bg-rose-50/80 p-3',
    sectionDark: 'rounded-lg border-l-4 border-rose-400 bg-rose-400/12 p-3',
    lineLight: 'rounded border-l-2 border-rose-500 bg-rose-100/75 px-2 py-0.5',
    lineDark: 'rounded border-l-2 border-rose-400 bg-rose-400/18 px-2 py-0.5',
    noteLight: 'border border-rose-300 bg-rose-100/90 text-rose-950',
    noteDark: 'border border-rose-400/40 bg-rose-400/15 text-rose-100',
    pdfFillRgb: [255, 228, 230],
    pdfBorderRgb: [225, 29, 72],
  },
] as const;

const HIGHLIGHT_BY_ID = new Map<ChartHighlightColor, ChartHighlightOption>(
  CHART_HIGHLIGHT_OPTIONS.map((opt) => [opt.id, opt]),
);

export function getHighlightStyle(
  color: ChartHighlightColor | null | undefined,
): ChartHighlightOption | null {
  if (!color) {
    return null;
  }
  return HIGHLIGHT_BY_ID.get(color) ?? null;
}
