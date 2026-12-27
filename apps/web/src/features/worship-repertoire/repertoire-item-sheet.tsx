import {
  AddRepertoireItemSchema,
  AddRepertoireItemsBatchSchema,
  MUSICAL_KEYS,
  UpdateRepertoireItemSchema,
  WorshipKeySuggestionSource,
  suggestKeyForSongAndMinister,
  type WorshipServiceRepertoireDetailDto,
  type WorshipServiceRepertoireItemDto,
  type WorshipSongDto,
  type WorshipSongTagDto,
} from '@comuniva/shared';
import { AlertTriangle, Check, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  formatKeySuggestionSourcePtBr,
  formatRepetitionAlertPtBr,
  getRepertoireErrorMessage,
} from './worship-repertoire-helpers';
import {
  useAddRepertoireItemMutation,
  useAddRepertoireItemsBatchMutation,
  useUpdateRepertoireItemMutation,
} from './worship-repertoire-hooks';

interface SelectedSongDraft {
  songId: string;
  musicalKey: string;
  suggestionSource: WorshipKeySuggestionSource;
  keyManuallyEdited: boolean;
  notes: string;
}

export interface RepertoireItemSheetProps {
  isOpen: boolean;
  service: WorshipServiceRepertoireDetailDto;
  editingItem: WorshipServiceRepertoireItemDto | null;
  songs: WorshipSongDto[];
  tags: WorshipSongTagDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerRepertoireItemForm({
  service,
  editingItem,
  songs,
  tags,
  onClose,
  onSaved,
}: Omit<RepertoireItemSheetProps, 'isOpen'>) {
  const isEditing = editingItem !== null;
  const addMutation = useAddRepertoireItemMutation(service.serviceId);
  const addBatchMutation = useAddRepertoireItemsBatchMutation(service.serviceId);
  const updateMutation = useUpdateRepertoireItemMutation(service.serviceId);

  const defaultMinisterId =
    editingItem?.ministerTeamMemberId ??
    (service.ministers.length === 1 ? (service.ministers[0]?.teamMemberId ?? '') : '');

  const [search, setSearch] = useState('');
  const [selectedTagId, setSelectedTagId] = useState('');
  const [ministerTeamMemberId, setMinisterTeamMemberId] = useState<string>(defaultMinisterId);

  // Add mode state (supports selecting 1 or more songs while keeping order)
  const [selectedDrafts, setSelectedDrafts] = useState<SelectedSongDraft[]>([]);

  // Edit mode state (unchanged single-item editing)
  const [musicalKey, setMusicalKey] = useState<string>(editingItem?.musicalKey ?? '');
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const songsById = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);

  const alreadyAddedSongIds = useMemo(
    () => new Set(service.items.map((item) => item.songId)),
    [service.items],
  );

  const filteredSongs = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return songs.filter((song) => {
      if (!song.isActive) return false;
      if (selectedTagId && !song.tags.some((t) => t.id === selectedTagId)) {
        return false;
      }
      if (!needle) return true;
      return (
        song.title.toLowerCase().includes(needle) ||
        (song.artist ?? '').toLowerCase().includes(needle) ||
        (song.openingLine ?? '').toLowerCase().includes(needle)
      );
    });
  }, [songs, search, selectedTagId]);

  const selectedIndexBySongId = useMemo(() => {
    const map = new Map<string, number>();
    selectedDrafts.forEach((draft, idx) => map.set(draft.songId, idx));
    return map;
  }, [selectedDrafts]);

  const selectedMinisterName = useMemo(
    () =>
      service.ministers.find((m) => m.teamMemberId === ministerTeamMemberId)?.memberName ?? null,
    [service.ministers, ministerTeamMemberId],
  );

  const isSubmitting =
    addMutation.isPending || addBatchMutation.isPending || updateMutation.isPending;

  const singleDraft = selectedDrafts.length === 1 ? selectedDrafts[0]! : null;
  const isMultiSelect = !isEditing && selectedDrafts.length > 1;

  const repeatedDrafts = useMemo(() => {
    if (isEditing) return [];
    return selectedDrafts
      .map((draft) => {
        const song = songsById.get(draft.songId);
        const reps = service.songRepetitionsBySongId[draft.songId] ?? [];
        if (!song || reps.length === 0) return null;
        return { song, reps };
      })
      .filter(
        (
          entry,
        ): entry is {
          song: WorshipSongDto;
          reps: (typeof service.songRepetitionsBySongId)[string];
        } => entry !== null,
      );
  }, [isEditing, selectedDrafts, songsById, service.songRepetitionsBySongId]);

  function handleToggleSong(song: WorshipSongDto) {
    setSelectedDrafts((prev) => {
      const existingIndex = prev.findIndex((draft) => draft.songId === song.id);
      if (existingIndex >= 0) {
        return prev.filter((draft) => draft.songId !== song.id);
      }
      const suggestion = suggestKeyForSongAndMinister(song, ministerTeamMemberId || null);
      return [
        ...prev,
        {
          songId: song.id,
          musicalKey: suggestion.suggestedKey ?? '',
          suggestionSource: suggestion.source,
          keyManuallyEdited: false,
          notes: '',
        },
      ];
    });
  }

  function handleRemoveDraft(songId: string) {
    setSelectedDrafts((prev) => prev.filter((draft) => draft.songId !== songId));
  }

  function handleDraftKeyChange(songId: string, nextKey: string) {
    setSelectedDrafts((prev) =>
      prev.map((draft) =>
        draft.songId === songId
          ? {
              ...draft,
              musicalKey: nextKey,
              suggestionSource: WorshipKeySuggestionSource.NONE,
              keyManuallyEdited: true,
            }
          : draft,
      ),
    );
  }

  function handleDraftNotesChange(songId: string, nextNotes: string) {
    setSelectedDrafts((prev) =>
      prev.map((draft) => (draft.songId === songId ? { ...draft, notes: nextNotes } : draft)),
    );
  }

  function handleMinisterChange(nextMinisterId: string) {
    setMinisterTeamMemberId(nextMinisterId);
    if (!isEditing) {
      setSelectedDrafts((prev) =>
        prev.map((draft) => {
          if (draft.keyManuallyEdited) return draft;
          const song = songsById.get(draft.songId);
          if (!song) return draft;
          const suggestion = suggestKeyForSongAndMinister(song, nextMinisterId || null);
          return {
            ...draft,
            musicalKey: suggestion.suggestedKey ?? '',
            suggestionSource: suggestion.source,
          };
        }),
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    try {
      if (isEditing) {
        const parsed = UpdateRepertoireItemSchema.safeParse({
          musicalKey: musicalKey || null,
          ministerTeamMemberId: ministerTeamMemberId || null,
          notes,
        });
        if (!parsed.success) {
          setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
          return;
        }
        await updateMutation.mutateAsync({ itemId: editingItem.id, input: parsed.data });
        onSaved('Item do repertório atualizado.');
      } else if (selectedDrafts.length === 1) {
        const draft = selectedDrafts[0]!;
        const parsed = AddRepertoireItemSchema.safeParse({
          songId: draft.songId,
          musicalKey: draft.musicalKey || null,
          ministerTeamMemberId: ministerTeamMemberId || null,
          notes: draft.notes,
        });
        if (!parsed.success) {
          setErrorMessage(
            parsed.error.issues[0]?.message ?? 'Selecione uma música válida para adicionar.',
          );
          return;
        }
        await addMutation.mutateAsync(parsed.data);
        onSaved('Música adicionada ao repertório do culto.');
      } else {
        const parsed = AddRepertoireItemsBatchSchema.safeParse({
          items: selectedDrafts.map((draft) => ({
            songId: draft.songId,
            musicalKey: draft.musicalKey || null,
            ministerTeamMemberId: ministerTeamMemberId || null,
            notes: draft.notes,
          })),
        });
        if (!parsed.success) {
          setErrorMessage(
            parsed.error.issues[0]?.message ?? 'Selecione ao menos uma música válida.',
          );
          return;
        }
        await addBatchMutation.mutateAsync(parsed.data);
        onSaved(`${parsed.data.items.length} músicas adicionadas ao repertório do culto.`);
      }
      onClose();
    } catch (error) {
      setErrorMessage(
        getRepertoireErrorMessage(error, 'Não foi possível salvar a música no repertório.'),
      );
    }
  }

  const singleSuggestionHint =
    !isEditing && singleDraft
      ? formatKeySuggestionSourcePtBr(singleDraft.suggestionSource, selectedMinisterName)
      : null;

  const submitLabel = isSubmitting
    ? 'Salvando...'
    : isEditing
      ? 'Salvar ajustes'
      : selectedDrafts.length > 1
        ? `Adicionar ${selectedDrafts.length} músicas ao culto`
        : 'Adicionar ao culto';

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      {!isEditing ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted"
                aria-hidden="true"
              />
              <Input
                aria-label="Buscar música no catálogo"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar título, artista ou 1ª frase..."
                className="pl-9"
              />
            </div>
            <select
              aria-label="Filtrar músicas por tema"
              value={selectedTagId}
              onChange={(e) => setSelectedTagId(e.target.value)}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Todos os temas</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>Selecione uma ou mais músicas</span>
            {selectedDrafts.length > 0 ? (
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink">
                  {selectedDrafts.length}{' '}
                  {selectedDrafts.length === 1 ? 'selecionada' : 'selecionadas'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDrafts([])}
                  className="font-medium text-primary hover:underline"
                >
                  Limpar seleção
                </button>
              </div>
            ) : null}
          </div>

          <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto rounded-md border border-border bg-bg p-2">
            {filteredSongs.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">
                Nenhuma música ativa encontrada.
              </p>
            ) : (
              filteredSongs.map((song) => {
                const isAlreadyInService = alreadyAddedSongIds.has(song.id);
                const selectedIndex = selectedIndexBySongId.get(song.id);
                const isSelected = selectedIndex !== undefined;
                const reps = service.songRepetitionsBySongId[song.id] ?? [];

                return (
                  <button
                    key={song.id}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={isAlreadyInService}
                    onClick={() => handleToggleSong(song)}
                    className={`flex flex-col gap-1 rounded-md border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-primary bg-success-bg/60'
                        : isAlreadyInService
                          ? 'cursor-not-allowed border-border bg-surface-muted opacity-60'
                          : 'border-border bg-surface hover:border-primary'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {song.title}
                          {song.artist ? (
                            <span className="font-normal text-muted"> — {song.artist}</span>
                          ) : null}
                        </p>
                        {song.openingLine ? (
                          <p className="truncate text-xs italic text-muted">“{song.openingLine}”</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {song.defaultKey ? (
                          <Badge variant="outline">Padrão: {song.defaultKey}</Badge>
                        ) : null}
                        {isAlreadyInService ? (
                          <Badge variant="secondary">Já no culto</Badge>
                        ) : isSelected ? (
                          <Badge variant="primary" className="gap-1">
                            <span>#{selectedIndex + 1}</span>
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    {reps.length > 0 ? (
                      <div className="flex items-center gap-1 text-xs text-warning">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{formatRepetitionAlertPtBr(reps[0]!)}</span>
                      </div>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-border bg-surface-muted/50 p-3">
          <p className="text-sm font-semibold text-ink">
            {editingItem.title}
            {editingItem.artist ? (
              <span className="font-normal text-muted"> — {editingItem.artist}</span>
            ) : null}
          </p>
          {editingItem.openingLine ? (
            <p className="text-xs italic text-muted">“{editingItem.openingLine}”</p>
          ) : null}
        </div>
      )}

      {repeatedDrafts.length > 0 ? (
        <Alert variant="warning">
          <div className="flex flex-col gap-1">
            <span className="font-medium">Alerta de repetição nos últimos/próximos 30 dias:</span>
            {repeatedDrafts.flatMap(({ song, reps }) =>
              reps.map((rep) => (
                <span key={`${song.id}:${rep.serviceId}`} className="text-xs">
                  •{' '}
                  {isMultiSelect ? (
                    <>
                      <strong className="font-medium">{song.title}:</strong>{' '}
                    </>
                  ) : null}
                  {formatRepetitionAlertPtBr(rep)}
                </span>
              )),
            )}
          </div>
        </Alert>
      ) : null}

      {isMultiSelect ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="repertoire-minister" className="text-sm font-medium text-ink">
              Ministro responsável (memória de tom)
            </label>
            <select
              id="repertoire-minister"
              value={ministerTeamMemberId}
              onChange={(e) => handleMinisterChange(e.target.value)}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Sem ministro definido</option>
              {service.ministers.map((minister) => (
                <option key={minister.teamMemberId} value={minister.teamMemberId}>
                  {minister.memberName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">
              Músicas selecionadas ({selectedDrafts.length})
            </p>
            <div className="flex flex-col gap-2">
              {selectedDrafts.map((draft, index) => {
                const song = songsById.get(draft.songId);
                if (!song) return null;
                const hint = formatKeySuggestionSourcePtBr(
                  draft.suggestionSource,
                  selectedMinisterName,
                );
                return (
                  <div
                    key={draft.songId}
                    className="flex flex-col gap-2 rounded-md border border-border bg-surface-muted/40 p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge variant="outline" className="shrink-0">
                          #{index + 1}
                        </Badge>
                        <p className="truncate text-sm font-medium text-ink">
                          {song.title}
                          {song.artist ? (
                            <span className="font-normal text-muted"> — {song.artist}</span>
                          ) : null}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remover ${song.title} da seleção`}
                        onClick={() => handleRemoveDraft(draft.songId)}
                        className="h-7 w-7 shrink-0 p-0"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="flex flex-col gap-1">
                        <select
                          aria-label={`Tom para ${song.title}`}
                          value={draft.musicalKey}
                          onChange={(e) => handleDraftKeyChange(draft.songId, e.target.value)}
                          className="h-9 rounded-md border border-border bg-surface px-2.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <option value="">Definir depois</option>
                          {MUSICAL_KEYS.map((key) => (
                            <option key={key} value={key}>
                              {key}
                            </option>
                          ))}
                        </select>
                        {hint ? <p className="text-[11px] text-primary">{hint}</p> : null}
                      </div>
                      <Input
                        aria-label={`Observação para ${song.title}`}
                        value={draft.notes}
                        onChange={(e) => handleDraftNotesChange(draft.songId, e.target.value)}
                        placeholder="Observação (opcional)"
                        className="h-9 sm:col-span-2"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="repertoire-minister" className="text-sm font-medium text-ink">
                Ministro responsável (memória de tom)
              </label>
              <select
                id="repertoire-minister"
                value={ministerTeamMemberId}
                onChange={(e) => handleMinisterChange(e.target.value)}
                className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">Sem ministro definido</option>
                {service.ministers.map((minister) => (
                  <option key={minister.teamMemberId} value={minister.teamMemberId}>
                    {minister.memberName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="repertoire-key" className="text-sm font-medium text-ink">
                Tom neste culto
              </label>
              <select
                id="repertoire-key"
                value={isEditing ? musicalKey : (singleDraft?.musicalKey ?? '')}
                onChange={(e) => {
                  if (isEditing) {
                    setMusicalKey(e.target.value);
                  } else if (singleDraft) {
                    handleDraftKeyChange(singleDraft.songId, e.target.value);
                  }
                }}
                className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">Definir depois</option>
                {MUSICAL_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
              {singleSuggestionHint ? (
                <p className="text-xs text-primary">{singleSuggestionHint}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="repertoire-item-notes" className="text-sm font-medium text-ink">
              Observação para o culto
            </label>
            <Input
              id="repertoire-item-notes"
              value={isEditing ? notes : (singleDraft?.notes ?? '')}
              onChange={(e) => {
                if (isEditing) {
                  setNotes(e.target.value);
                } else if (singleDraft) {
                  handleDraftNotesChange(singleDraft.songId, e.target.value);
                }
              }}
              placeholder="Ex.: Começar só voz e teclado"
            />
          </div>
        </>
      )}

      <div className="flex justify-end gap-2 border-t border-border pt-3">
        <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || (!isEditing && selectedDrafts.length === 0)}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function RepertoireItemSheet({
  isOpen,
  service,
  editingItem,
  songs,
  tags,
  onClose,
  onSaved,
}: RepertoireItemSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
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
        aria-labelledby="repertoire-item-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
          <h2 id="repertoire-item-title" className="text-base font-semibold text-ink">
            {editingItem ? 'Editar música no culto' : 'Adicionar músicas ao culto'}
          </h2>
          <Button variant="ghost" size="sm" aria-label="Fechar modal" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <InnerRepertoireItemForm
          key={`${service.serviceId}:${editingItem?.id ?? 'new'}`}
          service={service}
          editingItem={editingItem}
          songs={songs}
          tags={tags}
          onClose={onClose}
          onSaved={onSaved}
        />
      </div>
    </div>
  );
}
