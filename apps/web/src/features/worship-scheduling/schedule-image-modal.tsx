import type { WorshipScheduleDetailDto, WorshipScheduleServiceDto } from '@comuniva/shared';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import {
  hasAnyOpenSlots,
  renderScheduleImageBlob,
  type RenderedScheduleImage,
  type ScheduleImageLayout,
  type ScheduleImageTheme,
} from './schedule-image-exporter';
import { formatMonthYearPtBr } from './worship-scheduling-helpers';

export interface ScheduleImageModalProps {
  isOpen: boolean;
  detail: WorshipScheduleDetailDto;
  service: WorshipScheduleServiceDto | null;
  churchName?: string;
  onClose: () => void;
}

function canSharePngFile(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function' || typeof File === 'undefined') {
    return false;
  }
  try {
    const testFile = new File([''], 'escala.png', { type: 'image/png' });
    return navigator.canShare({ files: [testFile] });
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

export function ScheduleImageModal({
  isOpen,
  detail,
  service,
  churchName,
  onClose,
}: ScheduleImageModalProps) {
  const [layout, setLayout] = useState<ScheduleImageLayout>('cards');
  const [theme, setTheme] = useState<ScheduleImageTheme>('light');
  const [showOpenSlots, setShowOpenSlots] = useState(true);
  const [rendered, setRendered] = useState<RenderedScheduleImage | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const openSlotsAvailable = useMemo(() => hasAnyOpenSlots(detail, service), [detail, service]);
  const shareSupported = useMemo(() => canSharePngFile(), []);
  const copySupported = useMemo(() => canCopyPngToClipboard(), []);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let cancelled = false;
    setIsRendering(true);
    setErrorMessage(null);
    setCopied(false);

    void renderScheduleImageBlob(detail, service, {
      layout,
      theme,
      showOpenSlots: openSlotsAvailable ? showOpenSlots : false,
      churchName,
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
            error instanceof Error && error.message
              ? error.message
              : 'Não foi possível gerar a imagem da escala.',
          );
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, detail, service, layout, theme, showOpenSlots, openSlotsAvailable, churchName]);

  if (!isOpen) {
    return null;
  }

  const monthLabel = formatMonthYearPtBr(detail.schedule.year, detail.schedule.month);
  const modalTitle = service
    ? `Imagem da escala — ${service.title}`
    : `Imagem da escala — ${monthLabel}`;

  function handleDownload() {
    if (!rendered) return;
    const link = document.createElement('a');
    link.href = rendered.dataUrl;
    link.download = rendered.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function handleCopyImage() {
    if (!rendered || !copySupported) return;
    setErrorMessage(null);
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': rendered.blob })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage('Não foi possível copiar a imagem. Use "Baixar PNG" como alternativa.');
    }
  }

  async function handleShare() {
    if (!rendered || !shareSupported) return;
    setErrorMessage(null);
    try {
      const file = new File([rendered.blob], rendered.filename, { type: 'image/png' });
      await navigator.share({
        title: modalTitle,
        files: [file],
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setErrorMessage(
        'Não foi possível compartilhar a imagem neste dispositivo. Use "Baixar PNG".',
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-image-modal-title"
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="schedule-image-modal-title" className="truncate text-base font-semibold text-ink">
            {modalTitle}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar prévia de imagem"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {!service ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-muted">Layout:</span>
                  <div
                    role="group"
                    aria-label="Layout da imagem"
                    className="inline-flex rounded-md border border-border bg-surface-muted/50 p-0.5"
                  >
                    {[
                      { key: 'cards' as const, label: 'Cards' },
                      { key: 'table' as const, label: 'Tabela' },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={layout === opt.key}
                        onClick={() => setLayout(opt.key)}
                        className={cn(
                          'min-h-8 cursor-pointer rounded px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                          layout === opt.key
                            ? 'bg-surface font-semibold text-ink shadow-xs'
                            : 'text-muted hover:text-ink',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-muted">Tema:</span>
                <div
                  role="group"
                  aria-label="Tema da imagem"
                  className="inline-flex rounded-md border border-border bg-surface-muted/50 p-0.5"
                >
                  {[
                    { key: 'light' as const, label: 'Claro' },
                    { key: 'dark' as const, label: 'Escuro' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={theme === opt.key}
                      onClick={() => setTheme(opt.key)}
                      className={cn(
                        'min-h-8 cursor-pointer rounded px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                        theme === opt.key
                          ? 'bg-surface font-semibold text-ink shadow-xs'
                          : 'text-muted hover:text-ink',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {openSlotsAvailable ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={showOpenSlots}
                  onChange={(event) => setShowOpenSlots(event.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
                <span>Mostrar vagas em aberto</span>
              </label>
            ) : null}
          </div>

          {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

          <div className="max-h-[60dvh] min-h-48 overflow-auto rounded-lg border border-border bg-surface-muted/35 p-3">
            {isRendering && !rendered ? (
              <div className="flex min-h-40 items-center justify-center">
                <p className="text-sm text-muted">Gerando prévia da imagem...</p>
              </div>
            ) : rendered ? (
              <img
                src={rendered.dataUrl}
                alt={`Prévia de ${modalTitle}`}
                className={cn(
                  'mx-auto block h-auto w-full rounded-md border border-border shadow-sm transition-opacity',
                  service ? 'max-w-[560px]' : 'max-w-full',
                  isRendering ? 'opacity-60' : 'opacity-100',
                )}
              />
            ) : (
              <div className="flex min-h-40 items-center justify-center">
                <p className="text-sm text-muted">Nenhuma prévia disponível.</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
          {copySupported ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!rendered || isRendering}
              onClick={() => {
                void handleCopyImage();
              }}
            >
              {copied ? (
                <Check className="h-4 w-4 text-primary" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copied ? 'Imagem copiada!' : 'Copiar imagem'}</span>
            </Button>
          ) : null}
          {shareSupported ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!rendered || isRendering}
              onClick={() => {
                void handleShare();
              }}
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Compartilhar</span>
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            disabled={!rendered || isRendering}
            onClick={handleDownload}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Baixar PNG</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
