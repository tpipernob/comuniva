import { type MusicalKey } from '@comuniva/shared';
import { ClipboardPaste, FileUp, Globe, X } from 'lucide-react';
import { useState, type ClipboardEvent, type ChangeEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { importFromClipboardData, importFromUploadedFile } from './clipboard-importer';
import { useImportChartUrlMutation } from './worship-chord-editor-hooks';

export interface ImportedChartDraft {
  contentChordPro: string;
  originalKey: MusicalKey | null;
  capo: number;
  sourceUrl: string | null;
  warnings: string[];
}

export interface ChartImportModalProps {
  isOpen: boolean;
  defaultUrl?: string | null;
  initialTab?: 'url' | 'paste' | 'file';
  onClose: () => void;
  onImport: (draft: ImportedChartDraft) => void;
}

export function ChartImportModal({
  isOpen,
  defaultUrl,
  initialTab = 'url',
  onClose,
  onImport,
}: ChartImportModalProps) {
  const [activeTab, setActiveTab] = useState<'url' | 'paste' | 'file'>(initialTab);
  const [urlInput, setUrlInput] = useState(defaultUrl ?? '');
  const [pasteText, setPasteText] = useState('');
  const [lastHtml, setLastHtml] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const importUrlMutation = useImportChartUrlMutation();

  if (!isOpen) {
    return null;
  }

  async function handleUrlImport() {
    setErrorMessage(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMessage('Informe a URL da cifra (ex.: Cifra Club).');
      return;
    }

    try {
      const result = await importUrlMutation.mutateAsync({ url: trimmed });
      onImport({
        contentChordPro: result.contentChordPro,
        originalKey: result.originalKey,
        capo: result.capo,
        sourceUrl: result.sourceUrl,
        warnings: result.warnings,
      });
      onClose();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Não foi possível importar desta URL. Use a aba "Colar Inteligente".';
      setErrorMessage(msg);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const html = event.clipboardData.getData('text/html');
    const plain = event.clipboardData.getData('text/plain');
    if (html) {
      setLastHtml(html);
    }
    if (!pasteText && plain) {
      // Let browser fill textarea normally; save HTML for smart parsing
    }
  }

  function handleApplyPaste() {
    setErrorMessage(null);
    if (!pasteText.trim() && !lastHtml) {
      setErrorMessage('Cole o texto ou HTML da cifra primeiro.');
      return;
    }
    const result = importFromClipboardData(lastHtml, pasteText);
    if (!result.contentChordPro.trim()) {
      setErrorMessage('Não foi possível identificar acordes ou letra no texto colado.');
      return;
    }
    onImport({
      contentChordPro: result.contentChordPro,
      originalKey: result.detectedKey,
      capo: 0,
      sourceUrl: null,
      warnings: result.warnings,
    });
    onClose();
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setErrorMessage(null);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = importFromUploadedFile(text, file.name);
      if (!result.contentChordPro.trim()) {
        setErrorMessage('O arquivo selecionado está vazio.');
        return;
      }
      onImport({
        contentChordPro: result.contentChordPro,
        originalKey: result.detectedKey,
        capo: 0,
        sourceUrl: null,
        warnings: result.warnings,
      });
      onClose();
    } catch {
      setErrorMessage('Não foi possível ler o arquivo selecionado.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chart-import-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
          <h2 id="chart-import-title" className="text-base font-semibold text-ink">
            Importar cifra como rascunho
          </h2>
          <Button variant="ghost" size="sm" aria-label="Fechar importação" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mb-4 flex gap-1.5 border-b border-border pb-2">
          {(
            [
              { id: 'url', label: 'Por URL', icon: Globe },
              { id: 'paste', label: 'Colar Inteligente', icon: ClipboardPaste },
              { id: 'file', label: 'Arquivo', icon: FileUp },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <Button
                key={tab.id}
                type="button"
                variant={activeTab === tab.id ? 'primary' : 'outline'}
                size="sm"
                onClick={() => {
                  setErrorMessage(null);
                  setActiveTab(tab.id);
                }}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </Button>
            );
          })}
        </div>

        {errorMessage ? (
          <Alert variant="danger" className="mb-4">
            <div className="flex flex-col gap-2">
              <span>{errorMessage}</span>
              {activeTab === 'url' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setErrorMessage(null);
                    setActiveTab('paste');
                  }}
                >
                  Usar Colar Inteligente
                </Button>
              ) : null}
            </div>
          </Alert>
        ) : null}

        {activeTab === 'url' ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted">
              Cole a URL do Cifra Club ou página compatível. O conteúdo será carregado no editor
              como rascunho para você revisar antes de salvar.
            </p>
            <Input
              aria-label="URL da cifra"
              type="url"
              placeholder="https://www.cifraclub.com.br/..."
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                onClick={() => {
                  void handleUrlImport();
                }}
                disabled={importUrlMutation.isPending}
              >
                {importUrlMutation.isPending ? 'Importando...' : 'Importar rascunho'}
              </Button>
            </div>
          </div>
        ) : activeTab === 'paste' ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted">
              Copie a cifra direto do navegador (Cifra Club, Google Docs, bloco de notas) e cole
              abaixo. Detectamos tags HTML automaticamente para separar acordes com precisão.
            </p>
            <textarea
              aria-label="Texto da cifra para colar"
              rows={9}
              value={pasteText}
              onPaste={handlePaste}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Cole aqui a cifra..."
              className="w-full rounded-md border border-border bg-bg p-3 font-mono text-xs text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button onClick={handleApplyPaste}>Converter e abrir no editor</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted">
              Selecione um arquivo local <code>.cho</code>, <code>.pro</code> ou <code>.txt</code>.
            </p>
            <input
              type="file"
              accept=".cho,.pro,.chordpro,.txt,text/plain"
              aria-label="Arquivo de cifra"
              onChange={(e) => {
                void handleFileChange(e);
              }}
              className="block w-full text-sm text-ink file:mr-3 file:rounded-md file:border file:border-border file:bg-surface-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink"
            />
            <div className="flex justify-end">
              <Button variant="outline" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
