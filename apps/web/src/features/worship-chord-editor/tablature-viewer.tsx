import {
  MAX_TABLATURES_PER_SONG,
  TABLATURE_INSTRUMENT_PRESETS,
  TABLATURE_TUNING_LABELS,
  buildTablatureAsciiBlocks,
  formatTablaturePartLabel,
  getTablatureStringLabels,
  serializeTablatureToAscii,
  transposeMusicalKey,
  transposeTablature,
  type AccidentalPreference,
  type MusicalKey,
  type WorshipSongTablatureDto,
  type WorshipTablatureInstrument,
} from '@comuniva/shared';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Guitar,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface TablatureViewerProps {
  tablatures: WorshipSongTablatureDto[];
  songOriginalKey: MusicalKey | null;
  targetKey: MusicalKey | null;
  capo: number;
  accidental: AccidentalPreference;
  fontSize: number;
  dark?: boolean;
  readOnly?: boolean;
  manageLinkTo?: string;
  onAddTablature?: () => void;
  onEditTablature?: (tablature: WorshipSongTablatureDto) => void;
  onDeleteTablature?: (tablature: WorshipSongTablatureDto) => Promise<void> | void;
  onReorderTablatures?: (orderedIds: string[]) => Promise<void> | void;
  isMutating?: boolean;
}

export function TablatureViewer({
  tablatures,
  songOriginalKey,
  targetKey,
  capo,
  accidental,
  fontSize,
  dark = false,
  readOnly = false,
  manageLinkTo,
  onAddTablature,
  onEditTablature,
  onDeleteTablature,
  onReorderTablatures,
  isMutating = false,
}: TablatureViewerProps) {
  const [instrumentFilter, setInstrumentFilter] = useState<'ALL' | WorshipTablatureInstrument>(
    'ALL',
  );
  const [applyCapo, setApplyCapo] = useState(false);
  const [octaveByTabId, setOctaveByTabId] = useState<Record<string, -1 | 0 | 1>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const distinctInstruments = useMemo(() => {
    const seen = new Set<WorshipTablatureInstrument>();
    const list: WorshipTablatureInstrument[] = [];
    for (const tab of tablatures) {
      if (!seen.has(tab.instrument)) {
        seen.add(tab.instrument);
        list.push(tab.instrument);
      }
    }
    return list;
  }, [tablatures]);

  const effectiveFilter =
    instrumentFilter !== 'ALL' && !distinctInstruments.includes(instrumentFilter)
      ? 'ALL'
      : instrumentFilter;

  const visibleTablatures = useMemo(
    () =>
      effectiveFilter === 'ALL'
        ? tablatures
        : tablatures.filter((tab) => tab.instrument === effectiveFilter),
    [tablatures, effectiveFilter],
  );

  const effectiveTargetKey = targetKey ?? songOriginalKey;
  const canCreateMore = tablatures.length < MAX_TABLATURES_PER_SONG;

  async function handleCopyAscii(tab: WorshipSongTablatureDto, ascii: string) {
    try {
      await navigator.clipboard.writeText(ascii);
      setCopiedId(tab.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === tab.id ? null : current));
      }, 2000);
    } catch {
      // Ignore clipboard permission errors gracefully
    }
  }

  function handleMove(tabId: string, direction: -1 | 1) {
    if (!onReorderTablatures) return;
    const index = tablatures.findIndex((t) => t.id === tabId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= tablatures.length) {
      return;
    }
    const nextIds = tablatures.map((t) => t.id);
    const [moved] = nextIds.splice(index, 1);
    if (!moved) return;
    nextIds.splice(nextIndex, 0, moved);
    void onReorderTablatures(nextIds);
  }

  function setTabOctave(tabId: string, offset: -1 | 0 | 1) {
    setOctaveByTabId((prev) => ({
      ...prev,
      [tabId]: offset,
    }));
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Action & Filter bar */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5',
          dark ? 'border-neutral-800 bg-neutral-900/70' : 'border-border bg-surface',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          {distinctInstruments.length > 1 ? (
            <div
              role="group"
              aria-label="Filtrar tablaturas por instrumento"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                aria-pressed={effectiveFilter === 'ALL'}
                onClick={() => setInstrumentFilter('ALL')}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                  effectiveFilter === 'ALL'
                    ? dark
                      ? 'bg-amber-400 text-neutral-950'
                      : 'bg-primary text-primary-fg'
                    : dark
                      ? 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                      : 'bg-surface-muted text-ink hover:bg-border/60',
                )}
              >
                Todos ({tablatures.length})
              </button>
              {distinctInstruments.map((inst) => {
                const count = tablatures.filter((t) => t.instrument === inst).length;
                const active = effectiveFilter === inst;
                return (
                  <button
                    key={inst}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setInstrumentFilter(inst)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? dark
                          ? 'bg-amber-400 text-neutral-950'
                          : 'bg-primary text-primary-fg'
                        : dark
                          ? 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                          : 'bg-surface-muted text-ink hover:bg-border/60',
                    )}
                  >
                    {TABLATURE_INSTRUMENT_PRESETS[inst].shortLabel} ({count})
                  </button>
                );
              })}
            </div>
          ) : (
            <span className={cn('text-xs font-medium', dark ? 'text-neutral-300' : 'text-muted')}>
              {tablatures.length === 0
                ? 'Nenhuma tablatura cadastrada'
                : `${tablatures.length} ${tablatures.length === 1 ? 'tablatura' : 'tablaturas'}`}
            </span>
          )}

          {capo > 0 ? (
            <label
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs',
                dark
                  ? 'border-neutral-700 bg-neutral-800 text-neutral-200'
                  : 'border-border bg-bg text-ink',
              )}
            >
              <input
                type="checkbox"
                checked={applyCapo}
                onChange={(e) => setApplyCapo(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              <span>
                Aplicar Capo {capo}ª {applyCapo ? '(relativo ao capo)' : '(tom real)'}
              </span>
            </label>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {manageLinkTo && readOnly ? (
            <Link
              to={manageLinkTo}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors',
                dark
                  ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                  : 'border-border bg-bg text-ink hover:bg-surface-muted',
              )}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gerenciar tablaturas</span>
            </Link>
          ) : null}

          {!readOnly && onAddTablature ? (
            <Button
              type="button"
              size="sm"
              disabled={!canCreateMore || isMutating}
              onClick={onAddTablature}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nova tablatura</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Empty state */}
      {tablatures.length === 0 ? (
        <div
          className={cn(
            'flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center',
            dark
              ? 'border-neutral-800 bg-neutral-900/40 text-neutral-300'
              : 'border-border bg-surface text-muted',
          )}
        >
          <Guitar className="h-9 w-9 opacity-70" aria-hidden="true" />
          <div className="max-w-md space-y-1">
            <p className={cn('text-sm font-semibold', dark ? 'text-neutral-100' : 'text-ink')}>
              Esta música ainda não possui tablaturas cadastradas
            </p>
            <p className="text-xs">
              Adicione riffs, introduções e solos para guitarra, violão, baixo ou ukulele. Eles
              acompanham automaticamente o tom da música sem poluir a cifra.
            </p>
          </div>
          {!readOnly && onAddTablature ? (
            <Button type="button" size="sm" onClick={onAddTablature}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Criar primeira tablatura</span>
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {visibleTablatures.map((tab) => {
            const fullIndex = tablatures.findIndex((t) => t.id === tab.id);
            const sourceKey = tab.baseKey ?? songOriginalKey;
            const manualOctave = octaveByTabId[tab.id] ?? 0;
            const transposed = transposeTablature(tab.content, {
              sourceKey,
              targetKey: effectiveTargetKey,
              capo,
              applyCapo,
              manualOctaveOffset: manualOctave,
              accidental,
            });

            const stringLabels = getTablatureStringLabels(tab.instrument, tab.tuning);
            const blocks = buildTablatureAsciiBlocks(transposed.content, stringLabels, {
              maxColumnsPerLine: 20,
            });
            const fullAscii = serializeTablatureToAscii(transposed.content, stringLabels);

            const displayedKey =
              effectiveTargetKey && applyCapo && capo > 0
                ? transposeMusicalKey(effectiveTargetKey, -capo, accidental)
                : effectiveTargetKey;

            const partDisplay = formatTablaturePartLabel(tab.part, tab.partLabel);
            const instrumentPreset = TABLATURE_INSTRUMENT_PRESETS[tab.instrument];

            return (
              <article
                key={tab.id}
                aria-label={`${instrumentPreset.label} — ${partDisplay}`}
                className={cn(
                  'flex flex-col gap-3 rounded-xl border p-4',
                  dark
                    ? 'border-neutral-800 bg-neutral-900/70 text-neutral-100'
                    : 'border-border bg-surface text-ink',
                )}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3
                      className={cn(
                        'text-sm font-semibold',
                        dark ? 'text-amber-300' : 'text-primary',
                      )}
                    >
                      {partDisplay}
                    </h3>
                    <Badge variant={dark ? 'secondary' : 'outline'}>{instrumentPreset.label}</Badge>
                    {tab.tuning !== 'STANDARD' ? (
                      <Badge variant="secondary">{TABLATURE_TUNING_LABELS[tab.tuning]}</Badge>
                    ) : null}
                    {displayedKey ? (
                      <Badge variant="outline">
                        {applyCapo && capo > 0
                          ? `Forma ${displayedKey} (Capo ${capo}ª)`
                          : `Tom: ${displayedKey}`}
                      </Badge>
                    ) : null}
                    {transposed.autoOctaveShift !== 0 ? (
                      <Badge variant="secondary">
                        {transposed.autoOctaveShift > 0 ? '+1 oitava (auto)' : '-1 oitava (auto)'}
                      </Badge>
                    ) : null}
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Manual octave switcher */}
                    <div
                      role="group"
                      aria-label={`Ajustar oitava de ${partDisplay}`}
                      className={cn(
                        'flex items-center rounded-md border p-0.5 text-[11px]',
                        dark
                          ? 'border-neutral-700 bg-neutral-800'
                          : 'border-border bg-surface-muted',
                      )}
                    >
                      {([-1, 0, 1] as const).map((offset) => {
                        const active = manualOctave === offset;
                        const label = offset === -1 ? '-8ª' : offset === 1 ? '+8ª' : '0';
                        return (
                          <button
                            key={offset}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setTabOctave(tab.id, offset)}
                            className={cn(
                              'rounded px-1.5 py-0.5 font-semibold transition-colors',
                              active
                                ? dark
                                  ? 'bg-amber-400 text-neutral-950'
                                  : 'bg-primary text-primary-fg'
                                : dark
                                  ? 'text-neutral-200 hover:bg-neutral-700'
                                  : 'text-ink hover:bg-surface',
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyAscii(tab, fullAscii);
                      }}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors',
                        dark
                          ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                          : 'border-border bg-bg text-ink hover:bg-surface-muted',
                      )}
                    >
                      {copiedId === tab.id ? (
                        <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedId === tab.id ? 'Copiada!' : 'Copiar'}</span>
                    </button>

                    {!readOnly && onReorderTablatures && tablatures.length > 1 ? (
                      <>
                        <button
                          type="button"
                          disabled={fullIndex <= 0 || isMutating}
                          aria-label={`Mover ${partDisplay} para cima`}
                          onClick={() => handleMove(tab.id, -1)}
                          className={cn(
                            'inline-flex h-7 w-7 items-center justify-center rounded-md border disabled:opacity-35',
                            dark
                              ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                              : 'border-border bg-bg text-ink hover:bg-surface-muted',
                          )}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={fullIndex >= tablatures.length - 1 || isMutating}
                          aria-label={`Mover ${partDisplay} para baixo`}
                          onClick={() => handleMove(tab.id, 1)}
                          className={cn(
                            'inline-flex h-7 w-7 items-center justify-center rounded-md border disabled:opacity-35',
                            dark
                              ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                              : 'border-border bg-bg text-ink hover:bg-surface-muted',
                          )}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    ) : null}

                    {!readOnly && onEditTablature ? (
                      <button
                        type="button"
                        disabled={isMutating}
                        aria-label={`Editar ${partDisplay}`}
                        onClick={() => onEditTablature(tab)}
                        className={cn(
                          'inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors disabled:opacity-45',
                          dark
                            ? 'border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700'
                            : 'border-border bg-bg text-ink hover:bg-surface-muted',
                        )}
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Editar</span>
                      </button>
                    ) : null}

                    {!readOnly && onDeleteTablature ? (
                      confirmDeleteId === tab.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteTablature(tab);
                            }}
                            className="inline-flex h-7 items-center rounded-md bg-danger px-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex h-7 items-center rounded-md border border-border bg-bg px-2 text-xs font-medium text-ink hover:bg-surface-muted"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isMutating}
                          aria-label={`Excluir ${partDisplay}`}
                          onClick={() => setConfirmDeleteId(tab.id)}
                          className={cn(
                            'inline-flex h-7 w-7 items-center justify-center rounded-md border text-danger transition-colors disabled:opacity-45',
                            dark
                              ? 'border-neutral-700 bg-neutral-800 hover:bg-neutral-700'
                              : 'border-border bg-bg hover:bg-danger/10',
                          )}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )
                    ) : null}
                  </div>
                </div>

                {/* Notes */}
                {tab.notes ? (
                  <p
                    className={cn(
                      'rounded-md border px-2.5 py-1.5 text-xs',
                      dark
                        ? 'border-neutral-800 bg-neutral-950/60 text-neutral-300'
                        : 'border-border/70 bg-surface-muted/70 text-muted',
                    )}
                  >
                    {tab.notes}
                  </p>
                ) : null}

                {/* Out of range warning */}
                {transposed.outOfRangeCount > 0 ? (
                  <div
                    role="status"
                    className={cn(
                      'flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs',
                      dark
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                        : 'border-amber-300 bg-amber-50 text-amber-900',
                    )}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {transposed.outOfRangeCount}{' '}
                      {transposed.outOfRangeCount === 1
                        ? 'nota ficou fora do braço (0–24)'
                        : 'notas ficaram fora do braço (0–24)'}{' '}
                      nesta transposição. Experimente ajustar a oitava (-8ª / +8ª).
                    </span>
                  </div>
                ) : null}

                {/* Rendered Tablature Systems */}
                <div className="flex flex-col gap-3">
                  {blocks.map((block, blockIdx) => (
                    <div
                      key={blockIdx}
                      className={cn(
                        'overflow-x-auto rounded-lg border px-3 py-2.5 font-mono leading-snug',
                        dark
                          ? 'border-neutral-800 bg-neutral-950 text-neutral-100'
                          : 'border-border bg-bg text-ink',
                      )}
                      style={{ fontSize: Math.max(12, fontSize - 1) }}
                    >
                      {block.annotationLine ? (
                        <div
                          className={cn(
                            'whitespace-pre font-bold',
                            dark ? 'text-amber-300' : 'text-primary',
                          )}
                        >
                          {block.annotationLine}
                        </div>
                      ) : null}
                      <pre className="m-0 whitespace-pre font-mono leading-snug">
                        {block.stringLines.join('\n')}
                      </pre>
                    </div>
                  ))}
                </div>

                {/* Footer attribution */}
                {tab.baseKey || tab.updatedByName ? (
                  <p className={cn('text-[11px]', dark ? 'text-neutral-500' : 'text-muted')}>
                    {tab.baseKey ? `Tom original da tab: ${tab.baseKey}` : null}
                    {tab.baseKey && tab.updatedByName ? ' · ' : null}
                    {tab.updatedByName ? `Atualizada por ${tab.updatedByName}` : null}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
