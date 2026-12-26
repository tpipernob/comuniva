import {
  MUSICAL_KEYS,
  extractPlainLyrics,
  parseChordPro,
  parseChordsOverWords,
  serializeToChordPro,
  serializeToChordsOverWords,
  stripTabBlocks,
  transposeChart,
  transposeMusicalKey,
  type AccidentalPreference,
  type ChartVersionConflictDetails,
  type MusicalKey,
  type WorshipSongChartDetailResponseDto,
} from '@comuniva/shared';
import { RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { ChartViewer } from './chart-viewer';
import { useUpsertSongChartMutation } from './worship-chord-editor-hooks';

export type EditorInputMode = 'over-words' | 'chordpro';

const SECTION_SNIPPETS = ['Intro', 'Verso', 'Pré-Refrão', 'Refrão', 'Ponte', 'Solo', 'Final'];

export interface ChartEditorProps {
  detail: WorshipSongChartDetailResponseDto;
  initialDraft?: {
    contentChordPro: string;
    originalKey?: MusicalKey | null;
    capo?: number;
    sourceUrl?: string | null;
    warnings?: string[];
  } | null;
  onCancel: () => void;
  onSaved: (message: string) => void;
  onOpenImport: () => void;
  onReloadLatest: () => void;
}

export function ChartEditor({
  detail,
  initialDraft,
  onCancel,
  onSaved,
  onOpenImport,
  onReloadLatest,
}: ChartEditorProps) {
  const { song, chart } = detail;
  const upsertMutation = useUpsertSongChartMutation(song.id);

  const startingChordPro = initialDraft?.contentChordPro ?? chart?.contentChordPro ?? '';
  const [editorMode, setEditorMode] = useState<EditorInputMode>('over-words');
  const [rawText, setRawText] = useState(() =>
    startingChordPro ? serializeToChordsOverWords(parseChordPro(startingChordPro)) : '',
  );
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [originalKey, setOriginalKey] = useState<string>(
    initialDraft?.originalKey ?? chart?.originalKey ?? song.defaultKey ?? '',
  );
  const [bpm, setBpm] = useState<string>(chart?.bpm ? String(chart.bpm) : '');
  const [timeSignature, setTimeSignature] = useState<string>(chart?.timeSignature ?? '');
  const [capo, setCapo] = useState<number>(initialDraft?.capo ?? chart?.capo ?? 0);
  const [sourceUrl, setSourceUrl] = useState<string>(
    initialDraft?.sourceUrl ?? chart?.sourceUrl ?? song.chordChartUrl ?? '',
  );
  const [changeSummary, setChangeSummary] = useState<string>('');
  const [accidental, setAccidental] = useState<AccidentalPreference>('sharp');

  const currentChordPro = useMemo(() => {
    if (!rawText.trim()) return '';
    return editorMode === 'chordpro' ? rawText : serializeToChordPro(parseChordsOverWords(rawText));
  }, [rawText, editorMode]);

  const extractedLyrics = useMemo(() => {
    if (!currentChordPro.trim()) return '';
    return extractPlainLyrics(parseChordPro(currentChordPro));
  }, [currentChordPro]);

  const lyricsDiffer =
    Boolean(extractedLyrics) &&
    song.hasLyrics &&
    (song.lyrics ?? '').trim() !== extractedLyrics.trim();
  const keyDiffers =
    Boolean(originalKey) && Boolean(song.defaultKey) && song.defaultKey !== originalKey;

  // Assisted sync defaults: pre-checked when song field is empty; explicit opt-in when overwriting
  const [syncLyrics, setSyncLyrics] = useState<boolean>(!song.hasLyrics);
  const [syncDefaultKey, setSyncDefaultKey] = useState<boolean>(
    !song.defaultKey && Boolean(originalKey),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictDetails, setConflictDetails] = useState<ChartVersionConflictDetails | null>(null);

  function handleModeSwitch(nextMode: EditorInputMode) {
    if (nextMode === editorMode) return;
    if (nextMode === 'chordpro') {
      const converted = rawText.trim() ? serializeToChordPro(parseChordsOverWords(rawText)) : '';
      setRawText(converted);
    } else {
      const converted = rawText.trim() ? serializeToChordsOverWords(parseChordPro(rawText)) : '';
      setRawText(converted);
    }
    setEditorMode(nextMode);
  }

  function handleInsertSection(label: string) {
    const snippet = `\n[${label}]\n`;
    setRawText((prev) => `${prev.trimEnd()}${prev.trim() ? '\n' : ''}${snippet}`);
  }

  function handleTransposeBase(delta: number) {
    if (!currentChordPro.trim()) return;
    const transposed = transposeChart(parseChordPro(currentChordPro), delta, accidental);
    setRawText(
      editorMode === 'chordpro'
        ? serializeToChordPro(transposed)
        : serializeToChordsOverWords(transposed),
    );
    if (originalKey) {
      setOriginalKey(transposeMusicalKey(originalKey, delta, accidental));
    }
  }

  function handleStripTabs() {
    if (!currentChordPro.trim()) return;
    const stripped = stripTabBlocks(parseChordPro(currentChordPro));
    setRawText(
      editorMode === 'chordpro'
        ? serializeToChordPro(stripped)
        : serializeToChordsOverWords(stripped),
    );
  }

  async function handleSave() {
    setErrorMessage(null);
    setConflictDetails(null);

    if (!currentChordPro.trim()) {
      setErrorMessage('Escreva ou importe o conteúdo da cifra antes de salvar.');
      return;
    }

    const parsedBpm = bpm.trim() ? Number.parseInt(bpm.trim(), 10) : null;
    if (parsedBpm !== null && (Number.isNaN(parsedBpm) || parsedBpm < 30 || parsedBpm > 300)) {
      setErrorMessage('Informe um BPM válido entre 30 e 300.');
      return;
    }

    try {
      await upsertMutation.mutateAsync({
        contentChordPro: currentChordPro,
        originalKey: (originalKey || null) as MusicalKey | null,
        bpm: parsedBpm,
        timeSignature: timeSignature.trim() || null,
        capo,
        sourceUrl: sourceUrl.trim() || null,
        expectedVersion: chart?.version,
        changeSummary: changeSummary.trim() || null,
        syncLyrics: syncLyrics && Boolean(extractedLyrics),
        syncDefaultKey: syncDefaultKey && Boolean(originalKey),
      });
      onSaved(chart ? 'Cifra atualizada com sucesso.' : 'Cifra criada com sucesso.');
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409) {
        const details = (error.details ?? null) as ChartVersionConflictDetails | null;
        setConflictDetails(details);
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          error instanceof Error ? error.message : 'Não foi possível salvar a cifra.',
        );
      }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {initialDraft?.warnings && initialDraft.warnings.length > 0 ? (
        <Alert variant="warning">
          <div className="flex flex-col gap-1">
            {initialDraft.warnings.map((w, idx) => (
              <span key={idx}>{w}</span>
            ))}
          </div>
        </Alert>
      ) : null}

      {errorMessage ? (
        <Alert variant="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{errorMessage}</p>
              {conflictDetails ? (
                <p className="text-xs opacity-90">
                  Versão atual no servidor: v{conflictDetails.currentVersion}
                  {conflictDetails.updatedByName ? ` · por ${conflictDetails.updatedByName}` : ''}
                </p>
              ) : null}
            </div>
            {conflictDetails ? (
              <Button type="button" variant="outline" size="sm" onClick={onReloadLatest}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recarregar versão atual</span>
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {/* Metadata bar */}
      <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-3 sm:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          <span>Tom original</span>
          <select
            aria-label="Tom original da cifra"
            value={originalKey}
            onChange={(e) => setOriginalKey(e.target.value)}
            className="h-9 rounded-md border border-border bg-bg px-2 text-sm text-ink"
          >
            <option value="">Sem tom</option>
            {MUSICAL_KEYS.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          <span>BPM</span>
          <Input
            aria-label="BPM"
            type="number"
            min={30}
            max={300}
            placeholder="72"
            value={bpm}
            onChange={(e) => setBpm(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          <span>Compasso</span>
          <Input
            aria-label="Compasso"
            placeholder="4/4"
            value={timeSignature}
            onChange={(e) => setTimeSignature(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          <span>Capotraste</span>
          <select
            aria-label="Capotraste padrão"
            value={capo}
            onChange={(e) => setCapo(Number(e.target.value))}
            className="h-9 rounded-md border border-border bg-bg px-2 text-sm text-ink"
          >
            {Array.from({ length: 13 }, (_, idx) => (
              <option key={idx} value={idx}>
                {idx === 0 ? 'Sem capo' : `${idx}ª casa`}
              </option>
            ))}
          </select>
        </label>

        <label className="col-span-2 flex flex-col gap-1 text-xs font-medium text-muted sm:col-span-1">
          <span>Link de origem</span>
          <Input
            aria-label="URL de origem"
            type="url"
            placeholder="https://..."
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
        </label>
      </div>

      {/* Mode toggle + Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface p-2.5">
        <div className="flex items-center rounded-md border border-border bg-surface-muted p-0.5">
          <button
            type="button"
            onClick={() => handleModeSwitch('over-words')}
            className={cn(
              'rounded px-2.5 py-1 text-xs font-medium',
              editorMode === 'over-words'
                ? 'bg-primary text-primary-fg'
                : 'text-ink hover:bg-surface',
            )}
          >
            Acordes acima da letra
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('chordpro')}
            className={cn(
              'rounded px-2.5 py-1 text-xs font-medium',
              editorMode === 'chordpro'
                ? 'bg-primary text-primary-fg'
                : 'text-ink hover:bg-surface',
            )}
          >
            ChordPro
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SECTION_SNIPPETS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => handleInsertSection(label)}
              className="rounded border border-border bg-bg px-2 py-1 text-[11px] font-medium text-ink hover:border-primary"
            >
              +{label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Transpor tom base para baixo"
            onClick={() => handleTransposeBase(-1)}
          >
            -1/2
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Transpor tom base para cima"
            onClick={() => handleTransposeBase(1)}
          >
            +1/2
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAccidental((prev) => (prev === 'sharp' ? 'flat' : 'sharp'))}
          >
            {accidental === 'sharp' ? '#' : 'b'}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleStripTabs}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Limpar tabs</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenImport}>
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Importar</span>
          </Button>
        </div>
      </div>

      {/* Mobile pane switch */}
      <div className="flex gap-2 lg:hidden">
        <Button
          type="button"
          variant={mobilePane === 'edit' ? 'primary' : 'outline'}
          size="sm"
          className="flex-1"
          onClick={() => setMobilePane('edit')}
        >
          Editar
        </Button>
        <Button
          type="button"
          variant={mobilePane === 'preview' ? 'primary' : 'outline'}
          size="sm"
          className="flex-1"
          onClick={() => setMobilePane('preview')}
        >
          Preview ao vivo
        </Button>
      </div>

      {/* Split Editor & Live Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cn('flex flex-col gap-1.5', mobilePane === 'preview' && 'hidden lg:flex')}>
          <span className="text-xs font-medium text-muted">
            {editorMode === 'over-words'
              ? 'Modo visual (escreva os acordes acima da letra)'
              : 'Modo ChordPro (ex.: [G]Essa casa é [D/F#]sua)'}
          </span>
          <textarea
            aria-label="Conteúdo da cifra"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={20}
            spellCheck={false}
            placeholder={
              editorMode === 'over-words'
                ? '[Refrão]\nG           D/F#\nEssa casa é sua casa'
                : '[Refrão]\n[G]Essa casa é [D/F#]sua casa'
            }
            className="min-h-[420px] w-full rounded-lg border border-border bg-surface p-3 font-mono text-sm leading-relaxed text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </div>

        <div className={cn('flex flex-col gap-1.5', mobilePane === 'edit' && 'hidden lg:flex')}>
          <span className="text-xs font-medium text-muted">
            Preview ao vivo{capo > 0 ? ` (tom real; capo ${capo}ª aplicado na leitura)` : ''}
          </span>
          <div className="max-h-[520px] overflow-y-auto">
            {currentChordPro.trim() ? (
              <ChartViewer
                contentChordPro={currentChordPro}
                originalKey={(originalKey || null) as MusicalKey | null}
                targetKey={(originalKey || null) as MusicalKey | null}
                capo={0}
                viewMode="full"
                columns={1}
                fontSize={14}
                accidental={accidental}
                showTabs
                hideToolbar
              />
            ) : (
              <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-dashed border-border bg-surface p-6 text-sm text-muted">
                O preview da cifra aparecerá aqui enquanto você digita.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assisted Sync + Save Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-col gap-2 text-xs text-ink">
          <p className="font-semibold">Sincronização assistida com o cadastro da música</p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={syncLyrics}
              onChange={(e) => setSyncLyrics(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              {song.hasLyrics
                ? lyricsDiffer
                  ? 'Sobrescrever a letra cadastrada na música com o texto extraído desta cifra'
                  : 'Atualizar letra da música com o texto desta cifra'
                : 'Preencher automaticamente a letra da música (atualmente vazia)'}
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={syncDefaultKey}
              disabled={!originalKey}
              onChange={(e) => setSyncDefaultKey(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              {song.defaultKey
                ? keyDiffers
                  ? `Sobrescrever o tom padrão da música (${song.defaultKey}) com ${originalKey}`
                  : `Manter tom padrão sincronizado (${originalKey || song.defaultKey})`
                : originalKey
                  ? `Definir ${originalKey} como tom padrão da música (atualmente vazio)`
                  : 'Defina um tom original acima para sincronizar o tom padrão'}
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <Input
            aria-label="Resumo da alteração"
            placeholder="Resumo opcional (ex.: Ajustado acorde do refrão)"
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            className="max-w-sm"
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={upsertMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                void handleSave();
              }}
              disabled={upsertMutation.isPending}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{upsertMutation.isPending ? 'Salvando...' : 'Salvar cifra'}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
