import {
  CHART_CUSTOMIZATION_MAX_NOTE_LENGTH,
  MUSICAL_KEYS,
  applyChartCustomization,
  computeEffectiveSemitones,
  extractCompactFromCustomizedChart,
  extractPlainLyricsFromCustomizedChart,
  hasActiveChartCustomization,
  inferAccidentalForKey,
  parseChordPro,
  serializeLineToChordAndLyricPair,
  stripTabBlocks,
  transposeChart,
  transposeMusicalKey,
  type AccidentalPreference,
  type ChartCustomizationConfig,
  type ChartHighlightColor,
  type ChartLine,
  type ChordChartViewMode,
  type MusicalKey,
  type WorshipSongTablatureDto,
} from '@comuniva/shared';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { CHART_HIGHLIGHT_OPTIONS, getHighlightStyle } from './chart-customization-styles';
import { TablatureViewer } from './tablature-viewer';

export type ChartViewerActiveTab = 'chart' | 'tabs';

export interface ChartViewerProps {
  contentChordPro: string;
  originalKey: MusicalKey | null;
  targetKey: MusicalKey | null;
  onTargetKeyChange?: (nextKey: MusicalKey | null) => void;
  capo: number;
  onCapoChange?: (nextCapo: number) => void;
  viewMode: ChordChartViewMode;
  onViewModeChange?: (mode: ChordChartViewMode) => void;
  activeTab?: ChartViewerActiveTab;
  onActiveTabChange?: (tab: ChartViewerActiveTab) => void;
  tablatures?: WorshipSongTablatureDto[];
  tablatureReadOnly?: boolean;
  tablatureManageLinkTo?: string;
  onAddTablature?: () => void;
  onEditTablature?: (tablature: WorshipSongTablatureDto) => void;
  onDeleteTablature?: (tablature: WorshipSongTablatureDto) => Promise<void> | void;
  onReorderTablatures?: (orderedIds: string[]) => Promise<void> | void;
  isMutatingTablature?: boolean;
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
  customizationConfig?: ChartCustomizationConfig | null;
  useCustomVersion?: boolean;
  onUseCustomVersionChange?: (useCustom: boolean) => void;
  isCustomizing?: boolean;
  onStartCustomizing?: () => void;
  onSaveCustomization?: (config: ChartCustomizationConfig) => Promise<void> | void;
  onCancelCustomizing?: () => void;
  onResetCustomization?: () => Promise<void> | void;
  isSavingCustomization?: boolean;
  isOutdatedCustomization?: boolean;
  onAcknowledgeOutdated?: () => Promise<void> | void;
}

function cloneConfig(config?: ChartCustomizationConfig | null): ChartCustomizationConfig {
  if (!config) {
    return { sectionOrder: [], sections: {} };
  }
  return {
    sectionOrder: [...config.sectionOrder],
    sections: Object.fromEntries(
      Object.entries(config.sections).map(([secKey, sec]) => [
        secKey,
        {
          ...sec,
          ...(sec.lines
            ? {
                lines: Object.fromEntries(
                  Object.entries(sec.lines).map(([lineKey, line]) => [lineKey, { ...line }]),
                ),
              }
            : {}),
        },
      ]),
    ),
  };
}

function renderChartLineBody(line: ChartLine, dark: boolean) {
  if (line.type === 'empty') {
    return <div className="h-3" aria-hidden="true" />;
  }
  if (line.type === 'comment') {
    return (
      <p className={cn('font-sans text-xs italic', dark ? 'text-neutral-400' : 'text-muted')}>
        {line.text}
      </p>
    );
  }
  if (line.type === 'tab') {
    return (
      <pre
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
      return <div className="whitespace-pre-wrap leading-snug">{pair.lyricLine}</div>;
    }
    return (
      <div className="overflow-x-auto leading-tight">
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
  activeTab = 'chart',
  onActiveTabChange,
  tablatures = [],
  tablatureReadOnly = false,
  tablatureManageLinkTo,
  onAddTablature,
  onEditTablature,
  onDeleteTablature,
  onReorderTablatures,
  isMutatingTablature = false,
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
  customizationConfig = null,
  useCustomVersion = true,
  onUseCustomVersionChange,
  isCustomizing = false,
  onStartCustomizing,
  onSaveCustomization,
  onCancelCustomizing,
  onResetCustomization,
  isSavingCustomization = false,
  isOutdatedCustomization = false,
  onAcknowledgeOutdated,
}: ChartViewerProps) {
  const effectiveKey = targetKey ?? originalKey;
  const effectiveAccidental = effectiveKey ? accidental : inferAccidentalForKey(originalKey);

  const [draftConfig, setDraftConfig] = useState<ChartCustomizationConfig>(() =>
    cloneConfig(customizationConfig),
  );
  const [lyricsCopied, setLyricsCopied] = useState(false);

  useEffect(() => {
    if (isCustomizing) {
      setDraftConfig(cloneConfig(customizationConfig));
    }
  }, [isCustomizing, customizationConfig]);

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

  const hasActiveCustom = useMemo(
    () => hasActiveChartCustomization(customizationConfig),
    [customizationConfig],
  );

  const appliedConfig = isCustomizing
    ? draftConfig
    : useCustomVersion && hasActiveCustom
      ? customizationConfig
      : null;

  const customizedDoc = useMemo(
    () => applyChartCustomization(processedDoc, appliedConfig),
    [processedDoc, appliedConfig],
  );

  const compactSections = useMemo(
    () => extractCompactFromCustomizedChart(customizedDoc),
    [customizedDoc],
  );

  const lyricSections = useMemo(
    () => extractPlainLyricsFromCustomizedChart(customizedDoc),
    [customizedDoc],
  );

  async function handleCopyPlainLyrics() {
    const cleanText = lyricSections
      .map((sec) => sec.lines.map((l) => l.text).join('\n'))
      .filter((block) => block.length > 0)
      .join('\n\n')
      .trim();
    if (!cleanText) return;
    try {
      await navigator.clipboard.writeText(cleanText);
      setLyricsCopied(true);
      window.setTimeout(() => setLyricsCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors gracefully
    }
  }

  function handleStepKey(delta: number) {
    if (!onTargetKeyChange) return;
    const baseKey = effectiveKey ?? 'C';
    const next = transposeMusicalKey(baseKey, delta, accidental);
    onTargetKeyChange(next);
  }

  function updateSectionDraft(
    sectionKey: string,
    updater: (
      prev: ChartCustomizationConfig['sections'][string],
    ) => ChartCustomizationConfig['sections'][string],
  ) {
    setDraftConfig((prev) => {
      const current = prev.sections[sectionKey] ?? {};
      return {
        ...prev,
        sections: {
          ...prev.sections,
          [sectionKey]: updater(current),
        },
      };
    });
  }

  function moveSection(sectionKey: string, direction: -1 | 1) {
    const currentOrder = customizedDoc.sections.map((s) => s.sectionKey);
    const index = currentOrder.indexOf(sectionKey);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= currentOrder.length) {
      return;
    }
    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(index, 1);
    if (!moved) return;
    nextOrder.splice(targetIndex, 0, moved);
    setDraftConfig((prev) => ({
      ...prev,
      sectionOrder: nextOrder,
    }));
  }

  function toggleSectionHidden(sectionKey: string) {
    updateSectionDraft(sectionKey, (sec) => ({
      ...sec,
      hidden: !sec.hidden,
    }));
  }

  function setSectionHighlight(sectionKey: string, color: ChartHighlightColor | null) {
    updateSectionDraft(sectionKey, (sec) => ({
      ...sec,
      highlight: sec.highlight === color ? null : color,
    }));
  }

  function setSectionNote(sectionKey: string, note: string) {
    updateSectionDraft(sectionKey, (sec) => ({
      ...sec,
      note: note.length > 0 ? note : null,
    }));
  }

  function toggleLineHidden(sectionKey: string, lineKey: string) {
    updateSectionDraft(sectionKey, (sec) => {
      const prevLine = sec.lines?.[lineKey] ?? {};
      return {
        ...sec,
        lines: {
          ...(sec.lines ?? {}),
          [lineKey]: {
            ...prevLine,
            hidden: !prevLine.hidden,
          },
        },
      };
    });
  }

  function setLineHighlight(
    sectionKey: string,
    lineKey: string,
    color: ChartHighlightColor | null,
  ) {
    updateSectionDraft(sectionKey, (sec) => {
      const prevLine = sec.lines?.[lineKey] ?? {};
      return {
        ...sec,
        lines: {
          ...(sec.lines ?? {}),
          [lineKey]: {
            ...prevLine,
            highlight: prevLine.highlight === color ? null : color,
          },
        },
      };
    });
  }

  const isTabsTab = activeTab === 'tabs';
  const showOutdatedBanner =
    !isTabsTab && !isCustomizing && isOutdatedCustomization && hasActiveCustom && useCustomVersion;

  return (
    <div className="flex flex-col gap-4">
      {!hideToolbar ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-2.5">
          {/* View modes */}
          {onViewModeChange || onActiveTabChange ? (
            <div className="flex items-center rounded-md border border-border bg-surface-muted p-0.5">
              {onViewModeChange
                ? (
                    [
                      { id: 'full', label: 'Completa' },
                      { id: 'compact', label: 'Compacta' },
                      { id: 'lyrics', label: 'Letra' },
                    ] as const
                  ).map((option) => {
                    const isActive = !isTabsTab && viewMode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          onActiveTabChange?.('chart');
                          onViewModeChange(option.id);
                        }}
                        className={cn(
                          'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                          isActive ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })
                : null}
              {onActiveTabChange ? (
                <button
                  type="button"
                  onClick={() => {
                    if (isCustomizing) {
                      onCancelCustomizing?.();
                    }
                    onActiveTabChange('tabs');
                  }}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    isTabsTab ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                  )}
                >
                  Tablaturas{tablatures.length > 0 ? ` (${tablatures.length})` : ''}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Key transposition controls */}
          {(isTabsTab || viewMode !== 'lyrics') && onTargetKeyChange ? (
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
          {(isTabsTab || viewMode !== 'lyrics') && onAccidentalChange ? (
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
          {(isTabsTab || viewMode !== 'lyrics') && onCapoChange ? (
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

          {/* Columns (tablet/desktop only; mobile always renders 1 column) */}
          {!isTabsTab && onColumnsChange && viewMode !== 'lyrics' ? (
            <div
              role="group"
              aria-label="Colunas na tela"
              className="hidden items-center rounded-md border border-border bg-surface-muted p-0.5 md:flex"
            >
              {([1, 2] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  aria-pressed={columns === col}
                  onClick={() => onColumnsChange(col)}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    columns === col ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                  )}
                >
                  {col} col
                </button>
              ))}
            </div>
          ) : null}

          {/* Tabs toggle */}
          {!isTabsTab && hasTabs && onShowTabsChange && viewMode === 'full' ? (
            <Button
              type="button"
              variant={showTabs ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => onShowTabsChange(!showTabs)}
            >
              {showTabs ? 'Ocultar tabs' : 'Mostrar tabs'}
            </Button>
          ) : null}

          {/* Copy clean lyrics button */}
          {!isTabsTab && !isCustomizing && viewMode === 'lyrics' && lyricSections.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void handleCopyPlainLyrics();
              }}
            >
              {lyricsCopied ? (
                <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{lyricsCopied ? 'Copiada!' : 'Copiar letra'}</span>
            </Button>
          ) : null}

          {/* Personal version / Original toggle */}
          {!isTabsTab && !isCustomizing && hasActiveCustom && onUseCustomVersionChange ? (
            <div
              role="group"
              aria-label="Versão exibida"
              className="flex items-center rounded-md border border-border bg-surface-muted p-0.5"
            >
              <button
                type="button"
                onClick={() => onUseCustomVersionChange(true)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                  useCustomVersion ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                )}
              >
                Minha versão
              </button>
              <button
                type="button"
                onClick={() => onUseCustomVersionChange(false)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                  !useCustomVersion ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                )}
              >
                Original
              </button>
            </div>
          ) : null}

          {/* Customize button */}
          {!isTabsTab && onStartCustomizing && !isCustomizing ? (
            <Button
              type="button"
              variant={hasActiveCustom ? 'secondary' : 'outline'}
              size="sm"
              onClick={onStartCustomizing}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Personalizar</span>
            </Button>
          ) : null}

          {!isTabsTab && shapeKey ? (
            <Badge variant="secondary" className="ml-auto">
              Soando em {effectiveKey} (forma de {shapeKey} no capo {capo})
            </Badge>
          ) : null}
        </div>
      ) : null}

      {/* Outdated customization banner */}
      {showOutdatedBanner ? (
        <div
          role="status"
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
            dark
              ? 'border-amber-500/40 bg-amber-500/12 text-amber-100'
              : 'border-amber-300 bg-amber-50 text-amber-950',
          )}
        >
          <span>A cifra da igreja foi atualizada desde sua última personalização.</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {onStartCustomizing ? (
              <button
                type="button"
                onClick={onStartCustomizing}
                className={cn(
                  'rounded px-2.5 py-1 font-semibold transition-colors',
                  dark
                    ? 'bg-amber-400 text-neutral-950 hover:bg-amber-300'
                    : 'bg-amber-600 text-white hover:bg-amber-700',
                )}
              >
                Revisar
              </button>
            ) : null}
            {onAcknowledgeOutdated ? (
              <button
                type="button"
                disabled={isSavingCustomization}
                onClick={() => {
                  void onAcknowledgeOutdated();
                }}
                className={cn(
                  'rounded border px-2.5 py-1 font-medium transition-colors disabled:opacity-50',
                  dark
                    ? 'border-amber-400/50 bg-transparent text-amber-100 hover:bg-amber-400/15'
                    : 'border-amber-400 bg-white text-amber-900 hover:bg-amber-100',
                )}
              >
                Manter assim
              </button>
            ) : null}
            {onResetCustomization ? (
              <button
                type="button"
                disabled={isSavingCustomization}
                onClick={() => {
                  void onResetCustomization();
                }}
                className={cn(
                  'rounded px-2 py-1 font-medium underline underline-offset-2 transition-colors disabled:opacity-50',
                  dark
                    ? 'text-amber-200 hover:text-amber-100'
                    : 'text-amber-900 hover:text-amber-950',
                )}
              >
                Restaurar padrão
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Customizing sticky action bar */}
      {isCustomizing ? (
        <div
          role="region"
          aria-label="Barra de personalização"
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5',
            dark
              ? 'border-amber-400/50 bg-neutral-900 text-neutral-100'
              : 'border-primary/40 bg-primary/5 text-ink',
          )}
        >
          <div className="flex flex-col">
            <span className="text-xs font-semibold">Personalizando sua visualização</span>
            <span className={cn('text-[11px]', dark ? 'text-neutral-400' : 'text-muted')}>
              Suas alterações valem só para você e não mudam a cifra oficial da igreja.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onResetCustomization && hasActiveCustom ? (
              <button
                type="button"
                disabled={isSavingCustomization}
                onClick={() => {
                  void onResetCustomization();
                }}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-50',
                  dark
                    ? 'border-neutral-700 bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                    : 'border-border bg-surface text-ink hover:bg-surface-muted',
                )}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restaurar padrão</span>
              </button>
            ) : null}
            {onCancelCustomizing ? (
              <button
                type="button"
                disabled={isSavingCustomization}
                onClick={onCancelCustomizing}
                className={cn(
                  'inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-50',
                  dark
                    ? 'border-neutral-700 bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                    : 'border-border bg-surface text-ink hover:bg-surface-muted',
                )}
              >
                Cancelar
              </button>
            ) : null}
            {onSaveCustomization ? (
              <button
                type="button"
                disabled={isSavingCustomization}
                onClick={() => {
                  void onSaveCustomization(draftConfig);
                }}
                className={cn(
                  'inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold transition-colors disabled:opacity-50',
                  dark
                    ? 'bg-amber-400 text-neutral-950 hover:bg-amber-300'
                    : 'bg-primary text-primary-fg hover:opacity-90',
                )}
              >
                {isSavingCustomization ? 'Salvando...' : 'Salvar'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Content */}
      {isTabsTab ? (
        <TablatureViewer
          tablatures={tablatures}
          songOriginalKey={originalKey}
          targetKey={effectiveKey}
          capo={capo}
          accidental={effectiveAccidental}
          fontSize={fontSize}
          dark={dark}
          readOnly={tablatureReadOnly}
          manageLinkTo={tablatureManageLinkTo}
          onAddTablature={onAddTablature}
          onEditTablature={onEditTablature}
          onDeleteTablature={onDeleteTablature}
          onReorderTablatures={onReorderTablatures}
          isMutating={isMutatingTablature}
        />
      ) : isCustomizing ? (
        <div
          className={cn(
            'space-y-4 rounded-lg border p-4 font-mono leading-relaxed',
            dark
              ? 'border-neutral-800 bg-neutral-950 text-neutral-100'
              : 'border-border bg-surface text-ink',
          )}
          style={{ fontSize }}
        >
          {customizedDoc.sections.map((section, sIdx) => {
            const hlStyle = getHighlightStyle(section.highlight);
            const sectionLabel = section.label ?? 'Introdução / Início';

            return (
              <div
                key={section.sectionKey}
                className={cn(
                  'rounded-lg border p-3 transition-opacity',
                  section.hidden
                    ? dark
                      ? 'border-dashed border-neutral-700 bg-neutral-900/50 opacity-65'
                      : 'border-dashed border-border bg-surface-muted/70 opacity-70'
                    : hlStyle
                      ? dark
                        ? cn('border-neutral-800', hlStyle.sectionDark)
                        : cn('border-border', hlStyle.sectionLight)
                      : dark
                        ? 'border-neutral-800 bg-neutral-900/30'
                        : 'border-border bg-surface',
                )}
              >
                {/* Section Controls */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-sans">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={cn(
                        'text-xs font-bold uppercase tracking-wider',
                        dark ? 'text-amber-300' : 'text-primary',
                      )}
                    >
                      [{sectionLabel}]
                    </h3>
                    {section.hidden ? (
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[11px] font-medium',
                          dark
                            ? 'bg-neutral-800 text-neutral-300'
                            : 'bg-surface text-muted border border-border',
                        )}
                      >
                        Oculta na sua visualização
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={sIdx === 0}
                      aria-label={`Mover seção ${sectionLabel} para cima`}
                      onClick={() => moveSection(section.sectionKey, -1)}
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded border text-xs disabled:opacity-35',
                        dark
                          ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                          : 'border-border bg-surface text-ink hover:bg-surface-muted',
                      )}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={sIdx === customizedDoc.sections.length - 1}
                      aria-label={`Mover seção ${sectionLabel} para baixo`}
                      onClick={() => moveSection(section.sectionKey, 1)}
                      className={cn(
                        'inline-flex h-7 w-7 items-center justify-center rounded border text-xs disabled:opacity-35',
                        dark
                          ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                          : 'border-border bg-surface text-ink hover:bg-surface-muted',
                      )}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    {!section.hidden ? (
                      <div
                        className="flex items-center gap-1 px-1"
                        role="group"
                        aria-label={`Cor de destaque para ${sectionLabel}`}
                      >
                        {CHART_HIGHLIGHT_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            title={`Destacar em ${opt.label}`}
                            aria-label={`Destacar seção ${sectionLabel} em ${opt.label}`}
                            aria-pressed={section.highlight === opt.id}
                            onClick={() => setSectionHighlight(section.sectionKey, opt.id)}
                            className={cn(
                              'h-5 w-5 rounded-full border transition-transform',
                              opt.swatchClass,
                              section.highlight === opt.id
                                ? 'scale-110 ring-2 ring-offset-1 ring-current'
                                : 'opacity-70 hover:opacity-100',
                            )}
                          />
                        ))}
                        {section.highlight ? (
                          <button
                            type="button"
                            aria-label={`Remover cor da seção ${sectionLabel}`}
                            onClick={() => setSectionHighlight(section.sectionKey, null)}
                            className={cn(
                              'ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium',
                              dark
                                ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                                : 'bg-surface-muted text-muted hover:text-ink',
                            )}
                          >
                            Sem cor
                          </button>
                        ) : null}
                      </div>
                    ) : null}

                    <button
                      type="button"
                      aria-label={
                        section.hidden
                          ? `Mostrar seção ${sectionLabel}`
                          : `Ocultar seção ${sectionLabel}`
                      }
                      onClick={() => toggleSectionHidden(section.sectionKey)}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded border px-2 text-xs font-medium',
                        dark
                          ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                          : 'border-border bg-surface text-ink hover:bg-surface-muted',
                      )}
                    >
                      {section.hidden ? (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mostrar</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ocultar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Inline note input when visible */}
                {!section.hidden ? (
                  <>
                    <div className="mb-3 font-sans">
                      <input
                        type="text"
                        maxLength={CHART_CUSTOMIZATION_MAX_NOTE_LENGTH}
                        value={draftConfig.sections[section.sectionKey]?.note ?? ''}
                        onChange={(e) => setSectionNote(section.sectionKey, e.target.value)}
                        placeholder="Anotação / lembrete desta seção (ex.: Repetir 2x, Só voz e teclado)"
                        aria-label={`Anotação da seção ${sectionLabel}`}
                        className={cn(
                          'w-full rounded-md border px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2',
                          dark
                            ? 'border-neutral-700 bg-neutral-900 text-neutral-100 placeholder:text-neutral-500 focus-visible:ring-amber-400'
                            : 'border-border bg-surface text-ink placeholder:text-muted focus-visible:ring-primary',
                        )}
                      />
                    </div>

                    <div className="space-y-1.5">
                      {section.lines.map((item, lIdx) => {
                        if (item.line.type === 'empty') {
                          return <div key={lIdx} className="h-2" aria-hidden="true" />;
                        }
                        const lineHl = getHighlightStyle(item.highlight);
                        return (
                          <div
                            key={`${item.lineKey}-${lIdx}`}
                            className={cn(
                              'flex flex-wrap items-start justify-between gap-2 rounded px-2 py-1 transition-opacity',
                              item.hidden
                                ? 'line-through opacity-45'
                                : lineHl
                                  ? dark
                                    ? lineHl.lineDark
                                    : lineHl.lineLight
                                  : undefined,
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              {renderChartLineBody(item.line, dark)}
                            </div>

                            {item.lineKey ? (
                              <div className="flex shrink-0 items-center gap-1 pt-0.5 font-sans">
                                {!item.hidden
                                  ? CHART_HIGHLIGHT_OPTIONS.map((opt) => (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        title={`Destacar linha em ${opt.label}`}
                                        aria-label={`Destacar linha em ${opt.label}`}
                                        aria-pressed={item.highlight === opt.id}
                                        onClick={() =>
                                          setLineHighlight(section.sectionKey, item.lineKey, opt.id)
                                        }
                                        className={cn(
                                          'h-4 w-4 rounded-full border',
                                          opt.swatchClass,
                                          item.highlight === opt.id
                                            ? 'scale-110 ring-2 ring-offset-1 ring-current'
                                            : 'opacity-55 hover:opacity-100',
                                        )}
                                      />
                                    ))
                                  : null}
                                <button
                                  type="button"
                                  aria-label={item.hidden ? 'Mostrar linha' : 'Ocultar linha'}
                                  onClick={() => toggleLineHidden(section.sectionKey, item.lineKey)}
                                  className={cn(
                                    'ml-1 inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[11px] font-medium',
                                    dark
                                      ? 'border-neutral-700 bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                                      : 'border-border bg-surface text-ink hover:bg-surface-muted',
                                  )}
                                >
                                  {item.hidden ? (
                                    <>
                                      <Eye className="h-3 w-3" aria-hidden="true" />
                                      <span>Mostrar</span>
                                    </>
                                  ) : (
                                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : viewMode === 'lyrics' ? (
        <div
          className={cn(
            'space-y-4 rounded-lg border p-4 font-sans leading-relaxed',
            dark
              ? 'border-neutral-800 bg-neutral-950 text-neutral-100'
              : 'border-border bg-surface text-ink',
          )}
          style={{ fontSize }}
        >
          {lyricSections.length === 0 ? (
            <p className={cn('text-sm', dark ? 'text-neutral-400' : 'text-muted')}>
              Nenhuma letra encontrada nesta cifra.
            </p>
          ) : (
            lyricSections.map((sec) => {
              const hlStyle = getHighlightStyle(sec.highlight);
              return (
                <div
                  key={sec.sectionKey}
                  className={cn(
                    hlStyle ? (dark ? hlStyle.sectionDark : hlStyle.sectionLight) : undefined,
                  )}
                >
                  {sec.section ? (
                    <h3
                      className={cn(
                        'mb-1 text-xs font-bold uppercase tracking-wider',
                        dark ? 'text-amber-300' : 'text-primary',
                      )}
                    >
                      {sec.section}
                    </h3>
                  ) : null}
                  {sec.note ? (
                    <p
                      className={cn(
                        'mb-2 rounded px-2 py-1 text-xs font-medium',
                        hlStyle
                          ? dark
                            ? hlStyle.noteDark
                            : hlStyle.noteLight
                          : dark
                            ? 'bg-neutral-800 text-neutral-200'
                            : 'bg-surface-muted text-ink',
                      )}
                    >
                      {sec.note}
                    </p>
                  ) : null}
                  <div className="space-y-0.5">
                    {sec.lines.map((line, lIdx) => {
                      const lineHl = getHighlightStyle(line.highlight);
                      return (
                        <div
                          key={`${line.lineKey}-${lIdx}`}
                          className={cn(
                            'whitespace-pre-wrap',
                            lineHl ? (dark ? lineHl.lineDark : lineHl.lineLight) : undefined,
                          )}
                        >
                          {line.text}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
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
            compactSections.map((section) => {
              const hlStyle = getHighlightStyle(section.highlight);
              return (
                <div
                  key={section.sectionKey}
                  className={cn(
                    'mb-4 break-inside-avoid',
                    hlStyle ? (dark ? hlStyle.sectionDark : hlStyle.sectionLight) : undefined,
                  )}
                >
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
                  {section.note ? (
                    <p
                      className={cn(
                        'mb-2 rounded px-2 py-1 font-sans text-xs font-medium',
                        hlStyle
                          ? dark
                            ? hlStyle.noteDark
                            : hlStyle.noteLight
                          : dark
                            ? 'bg-neutral-800 text-neutral-200'
                            : 'bg-surface-muted text-ink',
                      )}
                    >
                      {section.note}
                    </p>
                  ) : null}
                  <div className="space-y-1 font-mono font-semibold">
                    {section.chordLines.map((line, lIdx) => (
                      <div key={lIdx} className={dark ? 'text-amber-200' : 'text-primary'}>
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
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
          {customizedDoc.sections
            .filter((section) => !section.hidden)
            .map((section) => {
              const hlStyle = getHighlightStyle(section.highlight);
              const visibleLines = section.lines.filter((item) => !item.hidden);
              return (
                <div
                  key={section.sectionKey}
                  className={cn(
                    'mb-5 break-inside-avoid',
                    hlStyle ? (dark ? hlStyle.sectionDark : hlStyle.sectionLight) : undefined,
                  )}
                >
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

                  {section.note ? (
                    <p
                      className={cn(
                        'mb-2.5 rounded px-2.5 py-1 font-sans text-xs font-medium',
                        hlStyle
                          ? dark
                            ? hlStyle.noteDark
                            : hlStyle.noteLight
                          : dark
                            ? 'bg-neutral-800 text-neutral-200'
                            : 'bg-surface-muted text-ink',
                      )}
                    >
                      {section.note}
                    </p>
                  ) : null}

                  <div className="space-y-2">
                    {visibleLines.map((item, lIdx) => {
                      const lineHl = getHighlightStyle(item.highlight);
                      return (
                        <div
                          key={`${item.lineKey}-${lIdx}`}
                          className={cn(
                            lineHl ? (dark ? lineHl.lineDark : lineHl.lineLight) : undefined,
                          )}
                        >
                          {renderChartLineBody(item.line, dark)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
