import {
  MUSICAL_KEYS,
  computeEffectiveSemitones,
  extractCompactChart,
  extractPlainLyrics,
  inferAccidentalForKey,
  parseChordPro,
  serializeLineToChordAndLyricPair,
  stripTabBlocks,
  transposeChart,
  transposeMusicalKey,
  type AccidentalPreference,
  type ChordChartViewMode,
  type MusicalKey,
} from '@comuniva/shared';
import { Columns2, Minus, Plus, Rows3 } from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface ChartViewerProps {
  contentChordPro: string;
  originalKey: MusicalKey | null;
  targetKey: MusicalKey | null;
  onTargetKeyChange?: (nextKey: MusicalKey | null) => void;
  capo: number;
  onCapoChange?: (nextCapo: number) => void;
  viewMode: ChordChartViewMode;
  onViewModeChange?: (mode: ChordChartViewMode) => void;
  columns: 1 | 2;
  onColumnsChange?: (columns: 1 | 2) => void;
  fontSize: number;
  onFontSizeChange?: (size: number) => void;
  accidental: AccidentalPreference;
  onAccidentalChange?: (pref: AccidentalPreference) => void;
  showTabs: boolean;
  onShowTabsChange?: (show: boolean) => void;
  hideToolbar?: boolean;
  dark?: boolean;
}

export function ChartViewer({
  contentChordPro,
  originalKey,
  targetKey,
  onTargetKeyChange,
  capo,
  onCapoChange,
  viewMode,
  onViewModeChange,
  columns,
  onColumnsChange,
  fontSize,
  onFontSizeChange,
  accidental,
  onAccidentalChange,
  showTabs,
  onShowTabsChange,
  hideToolbar = false,
  dark = false,
}: ChartViewerProps) {
  const effectiveKey = targetKey ?? originalKey;
  const effectiveAccidental = effectiveKey ? accidental : inferAccidentalForKey(originalKey);

  const parsedOriginal = useMemo(() => parseChordPro(contentChordPro), [contentChordPro]);
  const hasTabs = useMemo(
    () => parsedOriginal.lines.some((line) => line.type === 'tab'),
    [parsedOriginal],
  );

  const processedDoc = useMemo(() => {
    const semitones = computeEffectiveSemitones(originalKey, effectiveKey, capo);
    const transposed = transposeChart(parsedOriginal, semitones, effectiveAccidental);
    return showTabs ? transposed : stripTabBlocks(transposed);
  }, [parsedOriginal, originalKey, effectiveKey, capo, effectiveAccidental, showTabs]);

  const shapeKey = useMemo(() => {
    if (!effectiveKey || capo === 0) return null;
    return transposeMusicalKey(effectiveKey, -capo, effectiveAccidental);
  }, [effectiveKey, capo, effectiveAccidental]);

  const compactSections = useMemo(() => extractCompactChart(processedDoc), [processedDoc]);
  const plainLyrics = useMemo(() => extractPlainLyrics(processedDoc), [processedDoc]);

  const sections = useMemo(() => {
    const grouped: Array<{ label: string | null; lines: typeof processedDoc.lines }> = [];
    let current: { label: string | null; lines: typeof processedDoc.lines } = {
      label: null,
      lines: [],
    };
    for (const line of processedDoc.lines) {
      if (line.type === 'section') {
        if (current.label !== null || current.lines.length > 0) {
          grouped.push(current);
        }
        current = { label: line.label, lines: [] };
      } else {
        current.lines.push(line);
      }
    }
    if (current.label !== null || current.lines.length > 0) {
      grouped.push(current);
    }
    return grouped;
  }, [processedDoc]);

  function handleStepKey(delta: number) {
    if (!onTargetKeyChange) return;
    const baseKey = effectiveKey ?? 'C';
    const next = transposeMusicalKey(baseKey, delta, accidental);
    onTargetKeyChange(next);
  }

  return (
    <div className="flex flex-col gap-4">
      {!hideToolbar ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-2.5">
          {/* View modes */}
          {onViewModeChange ? (
            <div className="flex items-center rounded-md border border-border bg-surface-muted p-0.5">
              {(
                [
                  { id: 'full', label: 'Completa' },
                  { id: 'compact', label: 'Compacta' },
                  { id: 'lyrics', label: 'Letra' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onViewModeChange(option.id)}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === option.id
                      ? 'bg-primary text-primary-fg'
                      : 'text-ink hover:bg-surface',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}

          {/* Key transposition controls */}
          {viewMode !== 'lyrics' && onTargetKeyChange ? (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Baixar meio tom"
                onClick={() => handleStepKey(-1)}
              >
                -
              </Button>
              <select
                aria-label="Tom exibido"
                value={effectiveKey ?? ''}
                onChange={(e) => onTargetKeyChange((e.target.value || null) as MusicalKey | null)}
                className="h-8 rounded-md border border-border bg-surface px-2 text-xs font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {!effectiveKey ? <option value="">Tom</option> : null}
                {MUSICAL_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Subir meio tom"
                onClick={() => handleStepKey(1)}
              >
                +
              </Button>
            </div>
          ) : null}

          {/* Sharp / Flat toggle */}
          {viewMode !== 'lyrics' && onAccidentalChange ? (
            <div className="flex items-center rounded-md border border-border bg-surface-muted p-0.5">
              {(['sharp', 'flat'] as const).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  onClick={() => onAccidentalChange(pref)}
                  className={cn(
                    'rounded px-2 py-1 text-xs font-semibold transition-colors',
                    accidental === pref
                      ? 'bg-primary text-primary-fg'
                      : 'text-ink hover:bg-surface',
                  )}
                >
                  {pref === 'sharp' ? '#' : 'b'}
                </button>
              ))}
            </div>
          ) : null}

          {/* Capo selector */}
          {viewMode !== 'lyrics' && onCapoChange ? (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <span>Capo</span>
              <select
                aria-label="Capotraste"
                value={capo}
                onChange={(e) => onCapoChange(Number(e.target.value))}
                className="h-8 rounded-md border border-border bg-surface px-1.5 text-xs font-medium text-ink"
              >
                {Array.from({ length: 13 }, (_, idx) => (
                  <option key={idx} value={idx}>
                    {idx === 0 ? 'Sem' : `${idx}ª`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {/* Font size */}
          {onFontSizeChange ? (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Diminuir fonte"
                onClick={() => onFontSizeChange(Math.max(12, fontSize - 1))}
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <span className="min-w-8 text-center text-xs font-medium text-muted">
                {fontSize}px
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Aumentar fonte"
                onClick={() => onFontSizeChange(Math.min(28, fontSize + 1))}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : null}

          {/* Columns */}
          {onColumnsChange && viewMode !== 'lyrics' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={columns === 1 ? 'Exibir em 2 colunas' : 'Exibir em 1 coluna'}
              onClick={() => onColumnsChange(columns === 1 ? 2 : 1)}
            >
              {columns === 1 ? (
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{columns === 1 ? '2 col' : '1 col'}</span>
            </Button>
          ) : null}

          {/* Tabs toggle */}
          {hasTabs && onShowTabsChange && viewMode === 'full' ? (
            <Button
              type="button"
              variant={showTabs ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => onShowTabsChange(!showTabs)}
            >
              {showTabs ? 'Ocultar tabs' : 'Mostrar tabs'}
            </Button>
          ) : null}

          {shapeKey ? (
            <Badge variant="secondary" className="ml-auto">
              Soando em {effectiveKey} (forma de {shapeKey} no capo {capo})
            </Badge>
          ) : null}
        </div>
      ) : null}

      {/* Content */}
      {viewMode === 'lyrics' ? (
        <pre
          className={cn(
            'whitespace-pre-wrap rounded-lg border p-4 font-sans leading-relaxed',
            dark
              ? 'border-neutral-800 bg-neutral-950 text-neutral-100'
              : 'border-border bg-surface text-ink',
          )}
          style={{ fontSize }}
        >
          {plainLyrics || 'Nenhuma letra encontrada nesta cifra.'}
        </pre>
      ) : viewMode === 'compact' ? (
        <div
          className={cn(
            'rounded-lg border p-4',
            columns === 2 ? 'columns-1 gap-6 md:columns-2' : 'space-y-4',
            dark
              ? 'border-neutral-800 bg-neutral-950 text-neutral-100'
              : 'border-border bg-surface',
          )}
          style={{ fontSize }}
        >
          {compactSections.length === 0 ? (
            <p className={cn('text-sm', dark ? 'text-neutral-400' : 'text-muted')}>
              Nenhum acorde encontrado nesta cifra.
            </p>
          ) : (
            compactSections.map((section, idx) => (
              <div key={`${section.section ?? 'sec'}-${idx}`} className="mb-4 break-inside-avoid">
                {section.section ? (
                  <h3
                    className={cn(
                      'mb-1.5 text-xs font-bold uppercase tracking-wider',
                      dark ? 'text-amber-300' : 'text-primary',
                    )}
                  >
                    {section.section}
                  </h3>
                ) : null}
                <div className="space-y-1 font-mono font-semibold">
                  {section.chordLines.map((line, lIdx) => (
                    <div key={lIdx} className={dark ? 'text-amber-200' : 'text-primary'}>
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div
          className={cn(
            'rounded-lg border p-4 font-mono leading-relaxed',
            columns === 2 ? 'columns-1 gap-8 md:columns-2' : 'space-y-5',
            dark
              ? 'border-neutral-800 bg-neutral-950 text-neutral-100'
              : 'border-border bg-surface text-ink',
          )}
          style={{ fontSize }}
        >
          {sections.map((section, sIdx) => (
            <div key={`${section.label ?? 'section'}-${sIdx}`} className="mb-5 break-inside-avoid">
              {section.label ? (
                <h3
                  className={cn(
                    'mb-2 font-sans text-xs font-bold uppercase tracking-wider',
                    dark ? 'text-amber-300' : 'text-primary',
                  )}
                >
                  [{section.label}]
                </h3>
              ) : null}

              <div className="space-y-2">
                {section.lines.map((line, lIdx) => {
                  if (line.type === 'empty') {
                    return <div key={lIdx} className="h-3" aria-hidden="true" />;
                  }
                  if (line.type === 'comment') {
                    return (
                      <p
                        key={lIdx}
                        className={cn(
                          'font-sans text-xs italic',
                          dark ? 'text-neutral-400' : 'text-muted',
                        )}
                      >
                        {line.text}
                      </p>
                    );
                  }
                  if (line.type === 'tab') {
                    return (
                      <pre
                        key={lIdx}
                        className={cn(
                          'overflow-x-auto rounded border p-2 text-xs leading-tight',
                          dark
                            ? 'border-neutral-800 bg-neutral-900 text-neutral-300'
                            : 'border-border bg-surface-muted text-muted',
                        )}
                      >
                        {line.lines.join('\n')}
                      </pre>
                    );
                  }
                  if (line.type === 'lyric') {
                    const pair = serializeLineToChordAndLyricPair(line.tokens);
                    if (!pair.hasChords) {
                      return (
                        <div key={lIdx} className="whitespace-pre-wrap leading-snug">
                          {pair.lyricLine}
                        </div>
                      );
                    }

                    return (
                      <div key={lIdx} className="overflow-x-auto leading-tight">
                        <div
                          className={cn(
                            'whitespace-pre font-bold leading-tight',
                            dark ? 'text-amber-300' : 'text-primary',
                          )}
                        >
                          {pair.chordLine}
                        </div>
                        {pair.lyricLine.length > 0 ? (
                          <div className="whitespace-pre leading-snug">{pair.lyricLine}</div>
                        ) : null}
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
