import { Download, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface PdfExportPopoverProps {
  buttonLabel: string;
  disabled?: boolean;
  isExporting: boolean;
  pdfColumns: 1 | 2;
  onPdfColumnsChange: (columns: 1 | 2) => void;
  hideColumnsSelector?: boolean;
  showCustomizationToggle: boolean;
  includeCustomizations: boolean;
  onIncludeCustomizationsChange: (include: boolean) => void;
  showTablaturesToggle?: boolean;
  includeTablatures?: boolean;
  onIncludeTablaturesChange?: (include: boolean) => void;
  onExport: () => Promise<void> | void;
}

const POPOVER_WIDTH = 256;
const VIEWPORT_PADDING = 12;

export function PdfExportPopover({
  buttonLabel,
  disabled = false,
  isExporting,
  pdfColumns,
  onPdfColumnsChange,
  hideColumnsSelector = false,
  showCustomizationToggle,
  includeCustomizations,
  onIncludeCustomizationsChange,
  showTablaturesToggle = false,
  includeTablatures = false,
  onIncludeTablaturesChange,
  onExport,
}: PdfExportPopoverProps) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: VIEWPORT_PADDING,
    left: VIEWPORT_PADDING,
  });
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const updateLayout = useCallback(() => {
    const mobile = window.innerWidth < 640;
    setIsMobile(mobile);
    if (mobile || !triggerRef.current) return;

    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = panelRef.current?.offsetHeight || 260;
    const top = Math.min(
      rect.bottom + 8,
      Math.max(VIEWPORT_PADDING, window.innerHeight - estimatedHeight - VIEWPORT_PADDING),
    );
    const left = Math.max(
      VIEWPORT_PADDING,
      Math.min(rect.right - POPOVER_WIDTH, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING),
    );
    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;

    updateLayout();

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    window.addEventListener('resize', updateLayout);
    window.addEventListener('scroll', updateLayout, true);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updateLayout);
      window.removeEventListener('scroll', updateLayout, true);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updateLayout]);

  async function handleConfirmExport() {
    await onExport();
    setOpen(false);
  }

  return (
    <div ref={triggerRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || isExporting}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isExporting ? 'Gerando...' : buttonLabel}</span>
      </Button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <>
              {isMobile ? (
                <div
                  aria-hidden="true"
                  className="fixed inset-0 z-40 bg-black/40"
                  onClick={() => setOpen(false)}
                />
              ) : null}
              <div
                ref={panelRef}
                role="dialog"
                aria-label="Opções de exportação PDF"
                style={isMobile ? undefined : { top: coords.top, left: coords.left }}
                className={cn(
                  'z-50 flex flex-col gap-3 overflow-y-auto overscroll-contain border border-border bg-surface shadow-xl',
                  isMobile
                    ? 'fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto max-h-[85dvh] max-w-sm rounded-xl p-4'
                    : 'fixed max-h-[calc(100dvh-24px)] w-64 rounded-lg p-3',
                )}
              >
                {isMobile ? (
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-ink">Exportar PDF</span>
                    <button
                      type="button"
                      aria-label="Fechar opções de PDF"
                      onClick={() => setOpen(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}

                {!hideColumnsSelector ? (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted">Colunas no PDF</span>
                    <div
                      role="group"
                      aria-label="Colunas no PDF"
                      className="grid grid-cols-2 rounded-md border border-border bg-surface-muted p-0.5"
                    >
                      {([1, 2] as const).map((col) => (
                        <button
                          key={col}
                          type="button"
                          aria-pressed={pdfColumns === col}
                          onClick={() => onPdfColumnsChange(col)}
                          className={cn(
                            'rounded px-2 py-1.5 text-xs font-medium transition-colors',
                            pdfColumns === col
                              ? 'bg-primary text-primary-fg'
                              : 'text-ink hover:bg-surface',
                          )}
                        >
                          {col === 1 ? '1 coluna' : '2 colunas'}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {showCustomizationToggle ? (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={includeCustomizations}
                      onChange={(e) => onIncludeCustomizationsChange(e.target.checked)}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    <span>Incluir minhas personalizações no PDF</span>
                  </label>
                ) : null}

                {showTablaturesToggle && onIncludeTablaturesChange ? (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={includeTablatures}
                      onChange={(e) => onIncludeTablaturesChange(e.target.checked)}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    <span>Incluir tablaturas no PDF</span>
                  </label>
                ) : null}

                <Button
                  type="button"
                  size="sm"
                  disabled={isExporting}
                  onClick={() => {
                    void handleConfirmExport();
                  }}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isExporting ? 'Gerando...' : 'Gerar PDF'}</span>
                </Button>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
