import {
  hasActiveChartCustomization,
  type AccidentalPreference,
  type ChartCustomizationConfig,
  type ChordChartViewMode,
  type MusicalKey,
  type WorshipSongChartCustomizationDto,
  type WorshipSongTablatureDto,
} from '@comuniva/shared';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Pause,
  Play,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { ChartViewer, type ChartViewerActiveTab } from './chart-viewer';

export interface StageModeItem {
  id: string;
  title: string;
  artist: string | null;
  contentChordPro: string;
  originalKey: MusicalKey | null;
  targetKey: MusicalKey | null;
  capo: number;
  customization?: WorshipSongChartCustomizationDto | null;
  tablatures?: WorshipSongTablatureDto[];
}

export interface StageModeViewProps {
  items: StageModeItem[];
  initialIndex?: number;
  initialTab?: ChartViewerActiveTab;
  viewMode: ChordChartViewMode;
  columns: 1 | 2;
  fontSize: number;
  accidental: AccidentalPreference;
  showTabs: boolean;
  autoScrollSpeed: number;
  onFontSizeChange: (size: number) => void;
  onAutoScrollSpeedChange: (speed: number) => void;
  onSaveCustomization?: (songId: string, config: ChartCustomizationConfig) => Promise<void>;
  onResetCustomization?: (songId: string) => Promise<void>;
  isSavingCustomization?: boolean;
  onClose: () => void;
}

export function StageModeView({
  items,
  initialIndex = 0,
  initialTab = 'chart',
  viewMode,
  columns,
  fontSize,
  accidental,
  showTabs,
  autoScrollSpeed,
  onFontSizeChange,
  onAutoScrollSpeedChange,
  onSaveCustomization,
  onResetCustomization,
  isSavingCustomization = false,
  onClose,
}: StageModeViewProps) {
  const [currentIndex, setCurrentIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, items.length - 1)),
  );
  const [isScrolling, setIsScrolling] = useState(false);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [useCustomVersion, setUseCustomVersion] = useState(true);
  const [stageTab, setStageTab] = useState<ChartViewerActiveTab>(initialTab);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const currentItem = items[currentIndex] ?? null;
  const currentTablatures = currentItem?.tablatures ?? [];
  const hasActiveCustom = hasActiveChartCustomization(currentItem?.customization?.config ?? null);
  const effectiveStageTab: ChartViewerActiveTab =
    stageTab === 'tabs' && currentTablatures.length > 0 ? 'tabs' : 'chart';

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (event.key === 'Escape') {
        if (isCustomizing) {
          setIsCustomizing(false);
        } else {
          onClose();
        }
        return;
      }

      if (isCustomizing || isTypingTarget) {
        return;
      }

      if (event.key === 'ArrowRight' && currentIndex < items.length - 1) {
        setIsScrolling(false);
        setCurrentIndex((i) => i + 1);
      } else if (event.key === 'ArrowLeft' && currentIndex > 0) {
        setIsScrolling(false);
        setCurrentIndex((i) => i - 1);
      } else if (event.key === ' ') {
        event.preventDefault();
        setIsScrolling((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, isCustomizing, items.length, onClose]);

  useEffect(() => {
    if (!isScrolling) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const el = scrollContainerRef.current;
      if (el) {
        // Speed 1..10 maps roughly to 12..120 px/sec
        el.scrollTop += autoScrollSpeed * 12 * dt;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
          setIsScrolling(false);
          return;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isScrolling, autoScrollSpeed]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setIsCustomizing(false);
  }, [currentIndex]);

  if (!currentItem) {
    return null;
  }

  function handleStartCustomizing() {
    setIsScrolling(false);
    setIsCustomizing(true);
  }

  async function handleSave(config: ChartCustomizationConfig) {
    if (!currentItem || !onSaveCustomization) return;
    await onSaveCustomization(currentItem.id, config);
    setIsCustomizing(false);
    setUseCustomVersion(true);
  }

  async function handleReset() {
    if (!currentItem || !onResetCustomization) return;
    await onResetCustomization(currentItem.id);
    setIsCustomizing(false);
  }

  async function handleAcknowledgeOutdated() {
    if (!currentItem?.customization || !onSaveCustomization) return;
    await onSaveCustomization(currentItem.id, currentItem.customization.config);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo Palco"
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-neutral-50"
      onTouchStart={(e) => {
        if (isCustomizing) return;
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (isCustomizing || touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (delta < -60 && currentIndex < items.length - 1) {
          setIsScrolling(false);
          setCurrentIndex((i) => i + 1);
        } else if (delta > 60 && currentIndex > 0) {
          setIsScrolling(false);
          setCurrentIndex((i) => i - 1);
        }
      }}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 bg-neutral-900/95 px-4 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-neutral-50">{currentItem.title}</p>
          <p className="text-xs text-neutral-400">
            {currentItem.artist ? `${currentItem.artist} · ` : ''}
            Tom: {currentItem.targetKey ?? currentItem.originalKey ?? '—'}
            {currentItem.capo > 0 ? ` · Capo ${currentItem.capo}ª` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCustomizing && currentTablatures.length > 0 ? (
            <div
              role="group"
              aria-label="Alternar entre cifra e tablaturas no palco"
              className="flex items-center rounded border border-neutral-700 bg-neutral-800 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setStageTab('chart')}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition-colors',
                  effectiveStageTab === 'chart'
                    ? 'bg-amber-400 text-neutral-950'
                    : 'text-neutral-200 hover:bg-neutral-700',
                )}
              >
                Cifra
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCustomizing(false);
                  setStageTab('tabs');
                }}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition-colors',
                  effectiveStageTab === 'tabs'
                    ? 'bg-amber-400 text-neutral-950'
                    : 'text-neutral-200 hover:bg-neutral-700',
                )}
              >
                Tablaturas ({currentTablatures.length})
              </button>
            </div>
          ) : null}

          {!isCustomizing && effectiveStageTab === 'chart' && hasActiveCustom ? (
            <div
              role="group"
              aria-label="Versão exibida no palco"
              className="flex items-center rounded border border-neutral-700 bg-neutral-800 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setUseCustomVersion(true)}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition-colors',
                  useCustomVersion
                    ? 'bg-amber-400 text-neutral-950'
                    : 'text-neutral-200 hover:bg-neutral-700',
                )}
              >
                Minha versão
              </button>
              <button
                type="button"
                onClick={() => setUseCustomVersion(false)}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition-colors',
                  !useCustomVersion
                    ? 'bg-amber-400 text-neutral-950'
                    : 'text-neutral-200 hover:bg-neutral-700',
                )}
              >
                Original
              </button>
            </div>
          ) : null}

          {onSaveCustomization && !isCustomizing && effectiveStageTab === 'chart' ? (
            <button
              type="button"
              onClick={handleStartCustomizing}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded border px-2.5 text-xs font-medium transition-colors',
                hasActiveCustom
                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                  : 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Personalizar</span>
            </button>
          ) : null}

          {items.length > 1 ? (
            <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs font-medium text-neutral-200">
              {currentIndex + 1} / {items.length}
            </span>
          ) : null}

          <button
            type="button"
            aria-label="Diminuir fonte no palco"
            onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))}
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Aumentar fonte no palco"
            onClick={() => onFontSizeChange(Math.min(32, fontSize + 2))}
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label="Sair do Modo Palco"
            onClick={onClose}
            className="inline-flex h-8 items-center gap-1 rounded border border-neutral-700 bg-neutral-800 px-2.5 text-xs font-medium text-neutral-100 hover:bg-neutral-700"
          >
            <X className="h-3.5 w-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      {/* Scrollable Chart Body */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <ChartViewer
            contentChordPro={currentItem.contentChordPro}
            originalKey={currentItem.originalKey}
            targetKey={currentItem.targetKey}
            capo={currentItem.capo}
            viewMode={viewMode}
            activeTab={effectiveStageTab}
            tablatures={currentTablatures}
            tablatureReadOnly
            columns={columns}
            fontSize={fontSize}
            accidental={accidental}
            showTabs={showTabs}
            hideToolbar
            dark
            customizationConfig={currentItem.customization?.config ?? null}
            useCustomVersion={useCustomVersion}
            isCustomizing={isCustomizing}
            onStartCustomizing={onSaveCustomization ? handleStartCustomizing : undefined}
            onSaveCustomization={onSaveCustomization ? handleSave : undefined}
            onCancelCustomizing={() => setIsCustomizing(false)}
            onResetCustomization={onResetCustomization ? handleReset : undefined}
            isSavingCustomization={isSavingCustomization}
            isOutdatedCustomization={Boolean(currentItem.customization?.isOutdated)}
            onAcknowledgeOutdated={
              onSaveCustomization && currentItem.customization
                ? handleAcknowledgeOutdated
                : undefined
            }
          />
        </div>
      </div>

      {/* Bottom Controls */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800 bg-neutral-900/95 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isCustomizing}
            aria-label={isScrolling ? 'Pausar rolagem automática' : 'Iniciar rolagem automática'}
            onClick={() => setIsScrolling((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-400 px-3 text-xs font-semibold text-neutral-950 hover:bg-amber-300 disabled:opacity-45"
          >
            {isScrolling ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isScrolling ? 'Pausar' : 'Auto-scroll'}</span>
          </button>
          <label className="flex items-center gap-2 text-xs text-neutral-300">
            <span>Vel. {autoScrollSpeed}</span>
            <input
              type="range"
              min={1}
              max={10}
              value={autoScrollSpeed}
              aria-label="Velocidade de rolagem"
              onChange={(e) => onAutoScrollSpeedChange(Number(e.target.value))}
              className="w-24 accent-amber-400"
            />
          </label>
        </div>

        {items.length > 1 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => {
                setIsScrolling(false);
                setCurrentIndex((i) => Math.max(0, i - 1));
              }}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-neutral-700 bg-neutral-800 px-3 text-xs font-medium text-neutral-100 hover:bg-neutral-700 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={currentIndex === items.length - 1}
              onClick={() => {
                setIsScrolling(false);
                setCurrentIndex((i) => Math.min(items.length - 1, i + 1));
              }}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-neutral-700 bg-neutral-800 px-3 text-xs font-medium text-neutral-100 hover:bg-neutral-700 disabled:opacity-40"
            >
              <span>Próxima</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </footer>
    </div>
  );
}
