import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface PdfExportPopoverProps {
  buttonLabel: string;
  disabled?: boolean;
  isExporting: boolean;
  pdfColumns: 1 | 2;
  onPdfColumnsChange: (columns: 1 | 2) => void;
  showCustomizationToggle: boolean;
  includeCustomizations: boolean;
  onIncludeCustomizationsChange: (include: boolean) => void;
  onExport: () => Promise<void> | void;
}

export function PdfExportPopover({
  buttonLabel,
  disabled = false,
  isExporting,
  pdfColumns,
  onPdfColumnsChange,
  showCustomizationToggle,
  includeCustomizations,
  onIncludeCustomizationsChange,
  onExport,
}: PdfExportPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  async function handleConfirmExport() {
    await onExport();
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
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

      {open ? (
        <div
          role="dialog"
          aria-label="Opções de exportação PDF"
          className="absolute right-0 top-full z-30 mt-2 flex w-64 flex-col gap-3 rounded-lg border border-border bg-surface p-3 shadow-lg"
        >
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
                    pdfColumns === col ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                  )}
                >
                  {col === 1 ? '1 coluna' : '2 colunas'}
                </button>
              ))}
            </div>
          </div>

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
      ) : null}
    </div>
  );
}
