import {
  CreateWorshipSongTablatureSchema,
  MUSICAL_KEYS,
  TABLATURE_INSTRUMENT_PRESETS,
  TABLATURE_MAX_ANNOTATION_LENGTH,
  TABLATURE_MAX_COLUMNS,
  TABLATURE_MAX_FRET,
  TABLATURE_MAX_NOTES_LENGTH,
  TABLATURE_MAX_PART_LABEL_LENGTH,
  TABLATURE_MIN_FRET,
  TABLATURE_PART_LABELS,
  TABLATURE_TUNING_LABELS,
  TAB_TECHNIQUES,
  TAB_TECHNIQUE_LABELS,
  WORSHIP_TABLATURE_INSTRUMENTS,
  WORSHIP_TABLATURE_PARTS,
  createEmptyTablatureContent,
  formatTabCell,
  getTablatureStringCount,
  getTablatureStringLabels,
  isTuningAllowedForInstrument,
  parseAsciiTablature,
  remapTablatureContentForInstrument,
  serializeTablatureToAscii,
  transposeTablature,
  type CreateWorshipSongTablatureInput,
  type MusicalKey,
  type TabCell,
  type TabColumn,
  type TabTechnique,
  type TablatureContentV1,
  type WorshipSongTablatureDto,
  type WorshipTablatureInstrument,
  type WorshipTablaturePart,
  type WorshipTablatureTuning,
} from '@comuniva/shared';
import { ClipboardPaste, Eraser, Grid, Minus, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';

export interface TablatureEditorModalProps {
  isOpen: boolean;
  initialTablature: WorshipSongTablatureDto | null;
  defaultBaseKey: MusicalKey | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (input: CreateWorshipSongTablatureInput) => Promise<void>;
}

type EditorTab = 'grid' | 'ascii';

interface SelectedCell {
  colIndex: number;
  stringIndex: number;
}

function findFirstStepIndex(columns: TabColumn[]): number {
  const idx = columns.findIndex((c) => c.type === 'step');
  return idx >= 0 ? idx : 0;
}

export function TablatureEditorModal({
  isOpen,
  initialTablature,
  defaultBaseKey,
  isSaving,
  onClose,
  onSave,
}: TablatureEditorModalProps) {
  const [instrument, setInstrument] = useState<WorshipTablatureInstrument>(
    initialTablature?.instrument ?? 'GUITAR_6',
  );
  const [tuning, setTuning] = useState<WorshipTablatureTuning>(
    initialTablature?.tuning ?? 'STANDARD',
  );
  const [part, setPart] = useState<WorshipTablaturePart>(initialTablature?.part ?? 'INTRO');
  const [partLabel, setPartLabel] = useState<string>(initialTablature?.partLabel ?? '');
  const [baseKey, setBaseKey] = useState<string>(initialTablature?.baseKey ?? defaultBaseKey ?? '');
  const [notes, setNotes] = useState<string>(initialTablature?.notes ?? '');
  const [content, setContent] = useState<TablatureContentV1>(
    () => initialTablature?.content ?? createEmptyTablatureContent(16, 4),
  );
  const [editorTab, setEditorTab] = useState<EditorTab>('grid');
  const [asciiDraft, setAsciiDraft] = useState<string>('');
  const [asciiWarnings, setAsciiWarnings] = useState<string[]>([]);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedCell>(() => ({
    colIndex: findFirstStepIndex(
      initialTablature?.content.columns ?? createEmptyTablatureContent(16, 4).columns,
    ),
    stringIndex: 0,
  }));
  const [previewKey, setPreviewKey] = useState<string>(
    initialTablature?.baseKey ?? defaultBaseKey ?? '',
  );

  const lastDigitRef = useRef<{ colIndex: number; stringIndex: number; time: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const startInst = initialTablature?.instrument ?? 'GUITAR_6';
    const startTuning = initialTablature?.tuning ?? 'STANDARD';
    const startContent = initialTablature?.content ?? createEmptyTablatureContent(16, 4);
    const startKey = initialTablature?.baseKey ?? defaultBaseKey ?? '';

    setInstrument(startInst);
    setTuning(startTuning);
    setPart(initialTablature?.part ?? 'INTRO');
    setPartLabel(initialTablature?.partLabel ?? '');
    setBaseKey(startKey);
    setPreviewKey(startKey);
    setNotes(initialTablature?.notes ?? '');
    setContent(startContent);
    setEditorTab('grid');
    setAsciiDraft('');
    setAsciiWarnings([]);
    setInfoNotice(null);
    setErrorMessage(null);
    setSelected({
      colIndex: findFirstStepIndex(startContent.columns),
      stringIndex: 0,
    });
  }, [isOpen, initialTablature, defaultBaseKey]);

  const stringLabels = useMemo(
    () => getTablatureStringLabels(instrument, tuning),
    [instrument, tuning],
  );
  const stringCount = stringLabels.length;
  const allowedTunings = TABLATURE_INSTRUMENT_PRESETS[instrument].allowedTunings;

  const selectedCol = content.columns[selected.colIndex];
  const selectedCell: TabCell | null =
    selectedCol?.type === 'step' ? (selectedCol.notes[String(selected.stringIndex)] ?? null) : null;

  const previewAscii = useMemo(() => {
    const source = (baseKey || defaultBaseKey || null) as MusicalKey | null;
    const target = (previewKey || source) as MusicalKey | null;
    const transposed = transposeTablature(content, {
      sourceKey: source,
      targetKey: target,
    });
    return {
      text: serializeTablatureToAscii(transposed.content, stringLabels, { maxColumnsPerLine: 20 }),
      autoOctaveShift: transposed.autoOctaveShift,
      outOfRangeCount: transposed.outOfRangeCount,
    };
  }, [content, stringLabels, baseKey, defaultBaseKey, previewKey]);

  if (!isOpen) {
    return null;
  }

  function handleInstrumentChange(nextInst: WorshipTablatureInstrument) {
    setInstrument(nextInst);
    setInfoNotice(null);

    if (!isTuningAllowedForInstrument(nextInst, tuning)) {
      setTuning('STANDARD');
    }

    const nextCount = getTablatureStringCount(nextInst);
    const remapped = remapTablatureContentForInstrument(content, nextCount);
    setContent(remapped.content);
    if (remapped.droppedNotesCount > 0) {
      setInfoNotice(
        `${remapped.droppedNotesCount} ${
          remapped.droppedNotesCount === 1 ? 'nota foi removida' : 'notas foram removidas'
        } porque o instrumento escolhido possui menos cordas.`,
      );
    }
    setSelected((prev) => ({
      ...prev,
      stringIndex: Math.min(prev.stringIndex, nextCount - 1),
    }));
  }

  function updateCell(colIndex: number, stringIndex: number, nextCell: TabCell | null) {
    setContent((prev) => {
      const nextColumns = prev.columns.map((col, idx) => {
        if (idx !== colIndex || col.type !== 'step') {
          return col;
        }
        const nextNotes = { ...col.notes };
        if (nextCell === null) {
          delete nextNotes[String(stringIndex)];
        } else {
          nextNotes[String(stringIndex)] = nextCell;
        }
        return { ...col, notes: nextNotes };
      });
      return { version: 1, columns: nextColumns };
    });
  }

  function updateStepAnnotation(colIndex: number, value: string) {
    const trimmed = value.slice(0, TABLATURE_MAX_ANNOTATION_LENGTH);
    setContent((prev) => ({
      version: 1,
      columns: prev.columns.map((col, idx) => {
        if (idx !== colIndex || col.type !== 'step') return col;
        return { ...col, annotation: trimmed.length > 0 ? trimmed : null };
      }),
    }));
  }

  function handleDigitInput(digit: number) {
    if (selectedCol?.type !== 'step') return;
    const now = Date.now();
    const isFollowUpDigit =
      lastDigitRef.current !== null &&
      lastDigitRef.current.colIndex === selected.colIndex &&
      lastDigitRef.current.stringIndex === selected.stringIndex &&
      now - lastDigitRef.current.time < 750 &&
      selectedCell !== null &&
      !selectedCell.muted &&
      selectedCell.fret !== null;

    let nextFret = digit;
    if (isFollowUpDigit && selectedCell?.fret !== null) {
      const combined = selectedCell.fret * 10 + digit;
      if (combined <= TABLATURE_MAX_FRET) {
        nextFret = combined;
      }
    }

    lastDigitRef.current = {
      colIndex: selected.colIndex,
      stringIndex: selected.stringIndex,
      time: now,
    };

    updateCell(selected.colIndex, selected.stringIndex, {
      fret: nextFret,
      muted: false,
      technique: selectedCell?.technique ?? null,
    });
  }

  function handleToggleMuted() {
    if (selectedCol?.type !== 'step') return;
    if (selectedCell?.muted) {
      updateCell(selected.colIndex, selected.stringIndex, null);
    } else {
      updateCell(selected.colIndex, selected.stringIndex, {
        fret: null,
        muted: true,
        technique: null,
      });
    }
  }

  function handleToggleTechnique(tech: TabTechnique) {
    if (selectedCol?.type !== 'step') return;
    if (!selectedCell || selectedCell.muted || selectedCell.fret === null) {
      // If empty cell, start at fret 0 with technique so the user can type the fret right after
      updateCell(selected.colIndex, selected.stringIndex, {
        fret: 0,
        muted: false,
        technique: tech,
      });
      return;
    }
    updateCell(selected.colIndex, selected.stringIndex, {
      ...selectedCell,
      technique: selectedCell.technique === tech ? null : tech,
    });
  }

  function handleStepFret(delta: number) {
    if (selectedCol?.type !== 'step') return;
    const base =
      selectedCell && !selectedCell.muted && selectedCell.fret !== null ? selectedCell.fret : 0;
    const next = Math.max(TABLATURE_MIN_FRET, Math.min(TABLATURE_MAX_FRET, base + delta));
    updateCell(selected.colIndex, selected.stringIndex, {
      fret: next,
      muted: false,
      technique: selectedCell?.technique ?? null,
    });
  }

  function moveSelectedCol(direction: -1 | 1) {
    let idx = selected.colIndex + direction;
    while (idx >= 0 && idx < content.columns.length) {
      if (content.columns[idx]?.type === 'step') {
        setSelected((prev) => ({ ...prev, colIndex: idx }));
        return;
      }
      idx += direction;
    }
  }

  function handleGridKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.tagName === 'SELECT'
    ) {
      return;
    }

    if (event.key >= '0' && event.key <= '9') {
      event.preventDefault();
      handleDigitInput(Number.parseInt(event.key, 10));
      return;
    }

    const lower = event.key.toLowerCase();
    if (lower === 'x') {
      event.preventDefault();
      handleToggleMuted();
      return;
    }

    if ((TAB_TECHNIQUES as readonly string[]).includes(lower)) {
      event.preventDefault();
      handleToggleTechnique(lower as TabTechnique);
      return;
    }

    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      updateCell(selected.colIndex, selected.stringIndex, null);
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveSelectedCol(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveSelectedCol(-1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((prev) => ({ ...prev, stringIndex: Math.max(0, prev.stringIndex - 1) }));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((prev) => ({
        ...prev,
        stringIndex: Math.min(stringCount - 1, prev.stringIndex + 1),
      }));
    }
  }

  function handleInsertColumns(toInsert: TabColumn[]) {
    if (content.columns.length + toInsert.length > TABLATURE_MAX_COLUMNS) {
      setErrorMessage(`Limite máximo de ${TABLATURE_MAX_COLUMNS} colunas por tablatura atingido.`);
      return;
    }
    setErrorMessage(null);
    const insertAfter = Math.min(selected.colIndex + 1, content.columns.length);
    const nextCols = [
      ...content.columns.slice(0, insertAfter),
      ...toInsert,
      ...content.columns.slice(insertAfter),
    ];
    setContent({ version: 1, columns: nextCols });
    const newStepIdx = nextCols.findIndex((c, idx) => idx >= insertAfter && c.type === 'step');
    if (newStepIdx >= 0) {
      setSelected((prev) => ({ ...prev, colIndex: newStepIdx }));
    }
  }

  function handleRemoveSelectedColumn() {
    const stepCount = content.columns.filter((c) => c.type === 'step').length;
    if (content.columns[selected.colIndex]?.type === 'step' && stepCount <= 1) {
      setErrorMessage('A tablatura precisa manter pelo menos 1 passo.');
      return;
    }
    setErrorMessage(null);
    const nextCols = content.columns.filter((_, idx) => idx !== selected.colIndex);
    setContent({ version: 1, columns: nextCols });
    const fallbackIdx = Math.min(selected.colIndex, nextCols.length - 1);
    const nextStep =
      nextCols[fallbackIdx]?.type === 'step' ? fallbackIdx : findFirstStepIndex(nextCols);
    setSelected((prev) => ({ ...prev, colIndex: nextStep }));
  }

  function handleRemoveBarAt(colIndex: number) {
    const nextCols = content.columns.filter((_, idx) => idx !== colIndex);
    setContent({ version: 1, columns: nextCols });
    if (selected.colIndex >= colIndex) {
      setSelected((prev) => ({
        ...prev,
        colIndex: Math.max(0, findFirstStepIndex(nextCols)),
      }));
    }
  }

  function handleSwitchToAscii() {
    setAsciiDraft(serializeTablatureToAscii(content, stringLabels));
    setAsciiWarnings([]);
    setEditorTab('ascii');
  }

  function handleConvertAsciiToGrid() {
    setErrorMessage(null);
    const parsed = parseAsciiTablature(asciiDraft, instrument);
    setAsciiWarnings(parsed.warnings);
    if (parsed.detectedStrings === 0) {
      return;
    }
    setContent(parsed.content);
    setSelected({
      colIndex: findFirstStepIndex(parsed.content.columns),
      stringIndex: 0,
    });
    setEditorTab('grid');
    setInfoNotice(
      parsed.warnings.length > 0
        ? `Tablatura convertida com avisos: ${parsed.warnings.join(' ')}`
        : 'Tablatura ASCII convertida para a grade com sucesso.',
    );
  }

  async function handleSubmit() {
    setErrorMessage(null);
    const parsed = CreateWorshipSongTablatureSchema.safeParse({
      instrument,
      tuning,
      part,
      partLabel: partLabel.trim() || null,
      baseKey: (baseKey || null) as MusicalKey | null,
      notes: notes.trim() || null,
      content,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(firstIssue?.message ?? 'Verifique os campos da tablatura antes de salvar.');
      return;
    }

    try {
      await onSave(parsed.data);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Não foi possível salvar a tablatura.',
      );
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialTablature ? 'Editar tablatura' : 'Nova tablatura'}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {initialTablature ? 'Editar tablatura' : 'Nova tablatura'}
            </h2>
            <p className="text-xs text-muted">
              Monte na grade interativa ou cole uma tablatura ASCII (estilo Cifra Club).
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar editor de tablatura"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}
          {infoNotice ? <Alert variant="warning">{infoNotice}</Alert> : null}

          {/* Metadata fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>Instrumento</span>
              <select
                aria-label="Instrumento da tablatura"
                value={instrument}
                onChange={(e) =>
                  handleInstrumentChange(e.target.value as WorshipTablatureInstrument)
                }
                className="h-9 rounded-md border border-border bg-bg px-2 text-sm text-ink"
              >
                {WORSHIP_TABLATURE_INSTRUMENTS.map((inst) => (
                  <option key={inst} value={inst}>
                    {TABLATURE_INSTRUMENT_PRESETS[inst].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>Afinação</span>
              <select
                aria-label="Afinação da tablatura"
                value={tuning}
                onChange={(e) => setTuning(e.target.value as WorshipTablatureTuning)}
                className="h-9 rounded-md border border-border bg-bg px-2 text-sm text-ink"
              >
                {allowedTunings.map((t) => (
                  <option key={t} value={t}>
                    {TABLATURE_TUNING_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>Parte da música</span>
              <select
                aria-label="Parte da música"
                value={part}
                onChange={(e) => setPart(e.target.value as WorshipTablaturePart)}
                className="h-9 rounded-md border border-border bg-bg px-2 text-sm text-ink"
              >
                {WORSHIP_TABLATURE_PARTS.map((p) => (
                  <option key={p} value={p}>
                    {TABLATURE_PART_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>{part === 'CUSTOM' ? 'Nome da parte *' : 'Detalhe da parte (opcional)'}</span>
              <Input
                aria-label="Rótulo da parte"
                maxLength={TABLATURE_MAX_PART_LABEL_LENGTH}
                placeholder={
                  part === 'CUSTOM' ? 'Ex.: Tema instrumental' : 'Ex.: Solo 1, Dedilhado'
                }
                value={partLabel}
                onChange={(e) => setPartLabel(e.target.value)}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-muted">
              <span>Tom base da tab</span>
              <select
                aria-label="Tom base da tablatura"
                value={baseKey}
                onChange={(e) => {
                  setBaseKey(e.target.value);
                  if (!previewKey) setPreviewKey(e.target.value);
                }}
                className="h-9 rounded-md border border-border bg-bg px-2 text-sm text-ink"
              >
                <option value="">
                  {defaultBaseKey ? `Herdar da cifra (${defaultBaseKey})` : 'Herdar da cifra'}
                </option>
                {MUSICAL_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            <span>Observações de timbre / execução (opcional)</span>
            <Input
              aria-label="Observações da tablatura"
              maxLength={TABLATURE_MAX_NOTES_LENGTH}
              placeholder="Ex.: Delay pontuado 1/8 · Drive leve · Tocar 2x"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          {/* Mode Toggle: Visual Grid vs Paste ASCII */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Modo de edição da tablatura"
              className="flex items-center rounded-md border border-border bg-surface-muted p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={editorTab === 'grid'}
                onClick={() => setEditorTab('grid')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors',
                  editorTab === 'grid' ? 'bg-primary text-primary-fg' : 'text-ink hover:bg-surface',
                )}
              >
                <Grid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Grade visual</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editorTab === 'ascii'}
                onClick={handleSwitchToAscii}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors',
                  editorTab === 'ascii'
                    ? 'bg-primary text-primary-fg'
                    : 'text-ink hover:bg-surface',
                )}
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Colar / ASCII</span>
              </button>
            </div>

            {editorTab === 'grid' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleInsertColumns([{ type: 'step', notes: {} }])}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Passo</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handleInsertColumns([
                      { type: 'step', notes: {} },
                      { type: 'step', notes: {} },
                      { type: 'step', notes: {} },
                      { type: 'step', notes: {} },
                    ])
                  }
                >
                  <span>+4 passos</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleInsertColumns([{ type: 'bar' }])}
                >
                  <span>+ Compasso |</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveSelectedColumn}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remover col.</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const empty = createEmptyTablatureContent(16, 4);
                    setContent(empty);
                    setSelected({ colIndex: 0, stringIndex: 0 });
                  }}
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Limpar</span>
                </Button>
              </div>
            ) : null}
          </div>

          {editorTab === 'grid' ? (
            <div className="flex flex-col gap-3">
              {/* Interactive Tablature Grid */}
              <div
                tabIndex={0}
                onKeyDown={handleGridKeyDown}
                aria-label="Grade interativa da tablatura"
                className="overflow-x-auto rounded-lg border border-border bg-bg p-3 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <div className="inline-flex flex-col gap-1 font-mono">
                  {/* Top row: column indices & step chord/cue annotations */}
                  <div className="flex items-center gap-1">
                    <span className="sticky left-0 z-10 w-8 shrink-0 bg-bg text-center text-[10px] font-sans text-muted">
                      Corda
                    </span>
                    {content.columns.map((col, colIdx) => {
                      if (col.type === 'bar') {
                        return (
                          <button
                            key={colIdx}
                            type="button"
                            title="Remover barra de compasso"
                            aria-label={`Remover barra de compasso na coluna ${colIdx + 1}`}
                            onClick={() => handleRemoveBarAt(colIdx)}
                            className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-xs font-bold text-muted hover:bg-danger/10 hover:text-danger"
                          >
                            |
                          </button>
                        );
                      }
                      const isColSelected = selected.colIndex === colIdx;
                      return (
                        <div
                          key={colIdx}
                          className={cn(
                            'flex h-6 w-10 shrink-0 items-center justify-center truncate rounded text-[11px] font-bold',
                            isColSelected ? 'bg-primary/10 text-primary' : 'text-primary/80',
                          )}
                        >
                          {col.annotation ?? ''}
                        </div>
                      );
                    })}
                  </div>

                  {/* String rows */}
                  {stringLabels.map((label, stringIdx) => (
                    <div key={`${label}-${stringIdx}`} className="flex items-center gap-1">
                      <span className="sticky left-0 z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-surface text-xs font-bold text-ink">
                        {label}
                      </span>
                      {content.columns.map((col, colIdx) => {
                        if (col.type === 'bar') {
                          return (
                            <div
                              key={colIdx}
                              aria-hidden="true"
                              className="flex h-8 w-5 shrink-0 items-center justify-center text-sm font-bold text-muted"
                            >
                              |
                            </div>
                          );
                        }

                        const cell = col.notes[String(stringIdx)];
                        const display = cell ? formatTabCell(cell) : '—';
                        const isSelected =
                          selected.colIndex === colIdx && selected.stringIndex === stringIdx;

                        return (
                          <button
                            key={colIdx}
                            type="button"
                            aria-label={`Corda ${label}, coluna ${colIdx + 1}${cell ? `: ${display}` : ''}`}
                            aria-pressed={isSelected}
                            onClick={() => {
                              setSelected({ colIndex: colIdx, stringIndex: stringIdx });
                              lastDigitRef.current = null;
                            }}
                            className={cn(
                              'relative flex h-8 w-10 shrink-0 items-center justify-center rounded border text-xs font-semibold transition-colors',
                              isSelected
                                ? 'border-primary bg-primary text-primary-fg shadow-xs'
                                : cell
                                  ? 'border-primary/40 bg-primary/10 text-ink hover:border-primary'
                                  : 'border-border/70 bg-surface text-muted/60 hover:border-border hover:text-ink',
                            )}
                          >
                            {display}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* Selected Cell Keypad & Technique Controls (Desktop + Mobile Touch) */}
              {selectedCol?.type === 'step' ? (
                <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-muted/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">
                      Célula selecionada: Corda {stringLabels[selected.stringIndex]} · Coluna{' '}
                      {selected.colIndex + 1}
                    </span>
                    <span className="text-[11px] text-muted">
                      Dica: digite 0–24, x, h, p, /, \, b, ~ ou navegue com as setas
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Direct numeric fret control */}
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label="Diminuir casa"
                        onClick={() => handleStepFret(-1)}
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <input
                        type="number"
                        aria-label="Número da casa"
                        min={TABLATURE_MIN_FRET}
                        max={TABLATURE_MAX_FRET}
                        placeholder="Casa"
                        value={
                          selectedCell && !selectedCell.muted && selectedCell.fret !== null
                            ? selectedCell.fret
                            : ''
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (raw === '') {
                            updateCell(selected.colIndex, selected.stringIndex, null);
                            return;
                          }
                          const num = Number.parseInt(raw, 10);
                          if (
                            !Number.isNaN(num) &&
                            num >= TABLATURE_MIN_FRET &&
                            num <= TABLATURE_MAX_FRET
                          ) {
                            updateCell(selected.colIndex, selected.stringIndex, {
                              fret: num,
                              muted: false,
                              technique: selectedCell?.technique ?? null,
                            });
                          }
                        }}
                        className="h-8 w-16 rounded-md border border-border bg-surface px-2 text-center font-mono text-xs font-semibold text-ink"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label="Aumentar casa"
                        onClick={() => handleStepFret(1)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>

                    {/* Muted note button */}
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedCell?.muted ? 'primary' : 'outline'}
                      onClick={handleToggleMuted}
                    >
                      x (Abafada)
                    </Button>

                    {/* Techniques */}
                    <div className="flex flex-wrap items-center gap-1">
                      {TAB_TECHNIQUES.map((tech) => (
                        <Button
                          key={tech}
                          type="button"
                          size="sm"
                          title={TAB_TECHNIQUE_LABELS[tech]}
                          aria-label={TAB_TECHNIQUE_LABELS[tech]}
                          variant={selectedCell?.technique === tech ? 'primary' : 'outline'}
                          onClick={() => handleToggleTechnique(tech)}
                        >
                          {tech}
                        </Button>
                      ))}
                    </div>

                    {/* Clear cell */}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => updateCell(selected.colIndex, selected.stringIndex, null)}
                    >
                      Limpar célula
                    </Button>

                    {/* Step annotation */}
                    <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">
                      <span>Anotação:</span>
                      <input
                        type="text"
                        aria-label="Anotação do passo"
                        maxLength={TABLATURE_MAX_ANNOTATION_LENGTH}
                        placeholder="Ex.: G, 2x"
                        value={selectedCol.annotation ?? ''}
                        onChange={(e) => updateStepAnnotation(selected.colIndex, e.target.value)}
                        className="h-8 w-28 rounded-md border border-border bg-surface px-2 text-xs text-ink"
                      />
                    </label>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            /* ASCII Paste / Import Pane */
            <div className="flex flex-col gap-3">
              {asciiWarnings.length > 0 ? (
                <Alert variant="warning">
                  <div className="flex flex-col gap-1">
                    {asciiWarnings.map((w, idx) => (
                      <span key={idx}>{w}</span>
                    ))}
                  </div>
                </Alert>
              ) : null}

              <textarea
                aria-label="Colar tablatura ASCII"
                rows={9}
                value={asciiDraft}
                onChange={(e) => setAsciiDraft(e.target.value)}
                placeholder={`e|---5h7---7p5---5/7---|--12~--|\nB|---5-----------5-----|--12---|\nG|---------------------|-------|\nD|---------------------|-------|\nA|---------------------|-------|\nE|---------------------|-------|`}
                className="w-full rounded-lg border border-border bg-bg p-3 font-mono text-xs leading-relaxed text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted">
                  Aceita tablaturas do Cifra Club, Ultimate Guitar ou texto simples (4, 5 ou 6
                  cordas, inclusive vários blocos).
                </span>
                <Button type="button" size="sm" onClick={handleConvertAsciiToGrid}>
                  <Grid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Converter para a grade</span>
                </Button>
              </div>
            </div>
          )}

          {/* Live Transposition Preview */}
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                Pré-visualização e teste de transposição
              </span>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <span>Testar no tom:</span>
                <select
                  aria-label="Testar transposição da tablatura no tom"
                  value={previewKey}
                  onChange={(e) => setPreviewKey(e.target.value)}
                  className="h-7 rounded border border-border bg-surface px-2 text-xs font-semibold text-ink"
                >
                  <option value="">Tom original</option>
                  {MUSICAL_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <pre className="m-0 overflow-x-auto rounded border border-border bg-bg p-2.5 font-mono text-xs leading-snug text-ink">
              {previewAscii.text}
            </pre>
            {previewAscii.autoOctaveShift !== 0 ? (
              <span className="text-[11px] text-muted">
                Ajuste automático aplicado neste tom:{' '}
                {previewAscii.autoOctaveShift > 0
                  ? '+1 oitava (+12 casas)'
                  : '-1 oitava (-12 casas)'}
                .
              </span>
            ) : null}
          </div>
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-end gap-2 border-t border-border bg-surface px-4 py-3">
          <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={() => {
              void handleSubmit();
            }}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isSaving ? 'Salvando...' : 'Salvar tablatura'}</span>
          </Button>
        </footer>
      </div>
    </div>
  );
}
