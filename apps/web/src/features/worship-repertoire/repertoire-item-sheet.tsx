import {
  AddRepertoireItemSchema,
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
  useUpdateRepertoireItemMutation,
} from './worship-repertoire-hooks';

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
  const updateMutation = useUpdateRepertoireItemMutation(service.serviceId);

  const defaultMinisterId =
    editingItem?.ministerTeamMemberId ??
    (service.ministers.length === 1 ? (service.ministers[0]?.teamMemberId ?? '') : '');

  const [search, setSearch] = useState('');
  const [selectedTagId, setSelectedTagId] = useState('');
  const [selectedSongId, setSelectedSongId] = useState<string>(editingItem?.songId ?? '');
  const [ministerTeamMemberId, setMinisterTeamMemberId] = useState<string>(defaultMinisterId);

  const initialSelectedSong = useMemo(
    () => songs.find((s) => s.id === (editingItem?.songId ?? '')),
    [songs, editingItem],
  );
  const initialSuggestion = useMemo(() => {
    if (editingItem) {
      return {
        suggestedKey: editingItem.musicalKey,
        source: WorshipKeySuggestionSource.NONE,
      };
    }
    if (!initialSelectedSong) {
      return { suggestedKey: null, source: WorshipKeySuggestionSource.NONE };
    }
    return suggestKeyForSongAndMinister(initialSelectedSong, defaultMinisterId || null);
  }, [editingItem, initialSelectedSong, defaultMinisterId]);

  const [musicalKey, setMusicalKey] = useState<string>(initialSuggestion.suggestedKey ?? '');
  const [suggestionSource, setSuggestionSource] = useState<WorshipKeySuggestionSource>(
    initialSuggestion.source,
  );
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) ?? null,
    [songs, selectedSongId],
  );

  const selectedMinisterName = useMemo(
    () =>
      service.ministers.find((m) => m.teamMemberId === ministerTeamMemberId)?.memberName ?? null,
    [service.ministers, ministerTeamMemberId],
  );

  const isSubmitting = addMutation.isPending || updateMutation.isPending;

  function applySuggestedKey(song: WorshipSongDto, ministerId: string) {
    const suggestion = suggestKeyForSongAndMinister(song, ministerId || null);
    setMusicalKey(suggestion.suggestedKey ?? '');
    setSuggestionSource(suggestion.source);
  }

  function handleSelectSong(song: WorshipSongDto) {
    setSelectedSongId(song.id);
    applySuggestedKey(song, ministerTeamMemberId);
  }

  function handleMinisterChange(nextMinisterId: string) {
    setMinisterTeamMemberId(nextMinisterId);
    if (!isEditing && selectedSong) {
      applySuggestedKey(selectedSong, nextMinisterId);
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
      } else {
        const parsed = AddRepertoireItemSchema.safeParse({
          songId: selectedSongId,
          musicalKey: musicalKey || null,
          ministerTeamMemberId: ministerTeamMemberId || null,
          notes,
        });
        if (!parsed.success) {
          setErrorMessage(
            parsed.error.issues[0]?.message ?? 'Selecione uma música válida para adicionar.',
          );
          return;
        }
        await addMutation.mutateAsync(parsed.data);
        onSaved('Música adicionada ao repertório do culto.');
      }
      onClose();
    } catch (error) {
      setErrorMessage(
        getRepertoireErrorMessage(error, 'Não foi possível salvar a música no repertório.'),
      );
    }
  }

  const suggestionHint = formatKeySuggestionSourcePtBr(suggestionSource, selectedMinisterName);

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
              aria-label="Filtrar músicas por tag"
              value={selectedTagId}
              onChange={(e) => setSelectedTagId(e.target.value)}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Todas as tags</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto rounded-md border border-border bg-bg p-2">
            {filteredSongs.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">
                Nenhuma música ativa encontrada.
              </p>
            ) : (
              filteredSongs.map((song) => {
                const isAlreadyInService = alreadyAddedSongIds.has(song.id);
                const isSelected = selectedSongId === song.id;
                const reps = service.songRepetitionsBySongId[song.id] ?? [];

                return (
                  <button
                    key={song.id}
                    type="button"
                    disabled={isAlreadyInService}
                    onClick={() => handleSelectSong(song)}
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
                          <Check className="h-4 w-4 text-primary" aria-hidden="true" />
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

      {selectedSongId && (service.songRepetitionsBySongId[selectedSongId]?.length ?? 0) > 0 ? (
        <Alert variant="warning">
          <div className="flex flex-col gap-1">
            <span className="font-medium">Alerta de repetição nos últimos/próximos 30 dias:</span>
            {service.songRepetitionsBySongId[selectedSongId]!.map((rep) => (
              <span key={rep.serviceId} className="text-xs">
                • {formatRepetitionAlertPtBr(rep)}
              </span>
            ))}
          </div>
        </Alert>
      ) : null}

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
            value={musicalKey}
            onChange={(e) => {
              setMusicalKey(e.target.value);
              setSuggestionSource(WorshipKeySuggestionSource.NONE);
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
          {suggestionHint ? <p className="text-xs text-primary">{suggestionHint}</p> : null}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="repertoire-item-notes" className="text-sm font-medium text-ink">
          Observação para o culto
        </label>
        <Input
          id="repertoire-item-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: Começar só voz e teclado"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-3">
        <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting || (!isEditing && !selectedSongId)}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar ajustes' : 'Adicionar ao culto'}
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
            {editingItem ? 'Editar música no culto' : 'Adicionar música ao culto'}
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
