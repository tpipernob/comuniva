import type { KidsAnnualScheduleDetailDto } from '@comuniva/shared';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import {
  renderKidsScheduleImageBlob,
  type KidsScheduleImageMode,
  type KidsScheduleImageTheme,
  type RenderedKidsScheduleImage,
} from './kids-schedule-image-exporter';
import {
  KIDS_PERIOD_PRESET_LABELS,
  getCurrentQuarterPreset,
  getKidsPeriodDateRange,
  type KidsLessonPeriodPreset,
} from './kids-scheduling-helpers';

export interface KidsScheduleImageModalProps {
  isOpen: boolean;
  detail: KidsAnnualScheduleDetailDto;
  initialMode?: KidsScheduleImageMode;
  initialRoomId?: string;
  initialPeriodPreset?: KidsLessonPeriodPreset;
  churchName?: string;
  onClose: () => void;
}

function canSharePngFile(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
  try {
    return navigator.canShare({ files: [new File([''], 'escala.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

function canCopyPngToClipboard(): boolean {
  return (
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

export function KidsScheduleImageModal({
  isOpen,
  detail,
  initialMode = 'annual',
  initialRoomId,
  initialPeriodPreset,
  churchName,
  onClose,
}: KidsScheduleImageModalProps) {
  const [mode, setMode] = useState<KidsScheduleImageMode>(initialMode);
  const [theme, setTheme] = useState<KidsScheduleImageTheme>('light');
  const [roomId, setRoomId] = useState<string>(initialRoomId ?? detail.eligibleRooms[0]?.id ?? '');
  const [periodPreset, setPeriodPreset] = useState<KidsLessonPeriodPreset>(
    initialPeriodPreset ?? getCurrentQuarterPreset(),
  );
  const [rendered, setRendered] = useState<RenderedKidsScheduleImage | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const shareSupported = useMemo(() => canSharePngFile(), []);
  const copySupported = useMemo(() => canCopyPngToClipboard(), []);
  const range = useMemo(
    () => getKidsPeriodDateRange(detail.year, periodPreset),
    [detail.year, periodPreset],
  );

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    if (initialRoomId) setRoomId(initialRoomId);
    if (initialPeriodPreset) setPeriodPreset(initialPeriodPreset);
  }, [isOpen, initialMode, initialRoomId, initialPeriodPreset]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsRendering(true);
    setErrorMessage(null);
    setCopied(false);

    void renderKidsScheduleImageBlob(detail, {
      mode,
      theme,
      churchName,
      roomId,
      periodStartDate: range.startDate,
      periodEndDate: range.endDate,
      periodLabel: range.label,
    })
      .then((result) => {
        if (!cancelled) {
          setRendered(result);
          setIsRendering(false);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRendered(null);
          setErrorMessage(
            error instanceof Error ? error.message : 'Não foi possível gerar a imagem.',
          );
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    detail,
    mode,
    theme,
    churchName,
    roomId,
    range.startDate,
    range.endDate,
    range.label,
  ]);

  if (!isOpen) return null;

  function handleDownload() {
    if (!rendered) return;
    const url = URL.createObjectURL(rendered.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = rendered.filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopy() {
    if (!rendered || !copySupported) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': rendered.blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage('Não foi possível copiar a imagem neste navegador.');
    }
  }

  async function handleShare() {
    if (!rendered || !shareSupported) return;
    try {
      const file = new File([rendered.blob], rendered.filename, { type: 'image/png' });
      await navigator.share({
        title: `Escala Infantil ${detail.year}`,
        files: [file],
      });
    } catch {
      // User cancelled share sheet
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar imagem da escala do Infantil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col gap-4 overflow-y-auto rounded-2xl bg-surface p-5 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">Exportar PNG</h2>
            <p className="text-xs text-muted">
              {mode === 'annual'
                ? `Calendário Anual ${detail.year}`
                : `Lições por Sala · ${range.label}`}
            </p>
          </div>
          <Button variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border bg-bg p-1">
            <button
              type="button"
              onClick={() => setMode('annual')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                mode === 'annual' ? 'bg-primary text-primary-fg' : 'text-muted hover:text-ink',
              )}
            >
              Calendário Anual
            </button>
            <button
              type="button"
              onClick={() => setMode('room')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                mode === 'room' ? 'bg-primary text-primary-fg' : 'text-muted hover:text-ink',
              )}
            >
              Lições por Sala
            </button>
          </div>

          <div className="flex rounded-lg border border-border bg-bg p-1">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                theme === 'light' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
              )}
            >
              Claro
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                theme === 'dark' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink',
              )}
            >
              Escuro
            </button>
          </div>

          {mode === 'room' ? (
            <>
              <select
                aria-label="Sala para exportar"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
              >
                {detail.eligibleRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Período para exportar"
                value={periodPreset}
                onChange={(e) => setPeriodPreset(e.target.value as KidsLessonPeriodPreset)}
                className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
              >
                {(Object.keys(KIDS_PERIOD_PRESET_LABELS) as KidsLessonPeriodPreset[]).map((key) => (
                  <option key={key} value={key}>
                    {KIDS_PERIOD_PRESET_LABELS[key]}
                  </option>
                ))}
              </select>
            </>
          ) : null}
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        <div className="flex min-h-60 items-center justify-center overflow-auto rounded-xl border border-border bg-bg p-3">
          {isRendering ? (
            <p className="text-sm text-muted">Gerando prévia em alta resolução...</p>
          ) : rendered ? (
            <img
              src={rendered.dataUrl}
              alt="Prévia da escala em PNG"
              className="max-h-[55dvh] w-auto rounded-lg border border-border shadow-xs"
            />
          ) : (
            <p className="text-sm text-muted">Nenhuma imagem gerada.</p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {copySupported ? (
            <Button
              variant="outline"
              size="sm"
              disabled={!rendered}
              onClick={() => void handleCopy()}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copied ? 'Copiada!' : 'Copiar imagem'}</span>
            </Button>
          ) : null}
          {shareSupported ? (
            <Button
              variant="outline"
              size="sm"
              disabled={!rendered}
              onClick={() => void handleShare()}
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Compartilhar</span>
            </Button>
          ) : null}
          <Button size="sm" disabled={!rendered} onClick={handleDownload}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Baixar PNG</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
