import {
  CreateWorshipSongSchema,
  CreateWorshipSongTagSchema,
  MUSICAL_KEYS,
  UpdateWorshipSongSchema,
  type MusicalKey,
  type WorshipSongDto,
  type WorshipSongTagDto,
} from '@comuniva/shared';
import { Plus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getRepertoireErrorMessage } from './worship-repertoire-helpers';
import {
  useCreateWorshipSongMutation,
  useCreateWorshipSongTagMutation,
  useUpdateWorshipSongMutation,
} from './worship-repertoire-hooks';

export interface SongEditorSheetProps {
  isOpen: boolean;
  song: WorshipSongDto | null;
  tags: WorshipSongTagDto[];
  canAuthorTags: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerSongEditorForm({
  song,
  tags,
  canAuthorTags,
  onClose,
  onSaved,
}: Omit<SongEditorSheetProps, 'isOpen'>) {
  const isEditing = song !== null;
  const createSongMutation = useCreateWorshipSongMutation();
  const updateSongMutation = useUpdateWorshipSongMutation();
  const createTagMutation = useCreateWorshipSongTagMutation();

  const [title, setTitle] = useState(song?.title ?? '');
  const [artist, setArtist] = useState(song?.artist ?? '');
  const [openingLine, setOpeningLine] = useState(song?.openingLine ?? '');
  const [defaultKey, setDefaultKey] = useState<string>(song?.defaultKey ?? '');
  const [frequentKeys, setFrequentKeys] = useState<MusicalKey[]>(song?.frequentKeys ?? []);
  const [chordChartUrl, setChordChartUrl] = useState(song?.chordChartUrl ?? '');
  const [referenceUrl, setReferenceUrl] = useState(song?.referenceUrl ?? '');
  const [lyrics, setLyrics] = useState(song?.lyrics ?? '');
  const [notes, setNotes] = useState(song?.notes ?? '');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(song?.tags.map((t) => t.id) ?? []);
  const [newTagName, setNewTagName] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createSongMutation.isPending || updateSongMutation.isPending;

  function toggleFrequentKey(key: MusicalKey) {
    setFrequentKeys((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  function toggleTag(tagId: string) {
    setSelectedTagIds((current) =>
      current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId],
    );
  }

  async function handleQuickCreateTag() {
    setErrorMessage(null);
    const parsed = CreateWorshipSongTagSchema.safeParse({ name: newTagName });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Informe um nome válido para a tag.');
      return;
    }

    try {
      const created = await createTagMutation.mutateAsync(parsed.data);
      setSelectedTagIds((current) =>
        current.includes(created.id) ? current : [...current, created.id],
      );
      setNewTagName('');
    } catch (error) {
      setErrorMessage(getRepertoireErrorMessage(error, 'Não foi possível criar a tag.'));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const payload = {
      title,
      artist,
      openingLine,
      defaultKey: defaultKey || null,
      frequentKeys,
      chordChartUrl,
      referenceUrl,
      lyrics,
      notes,
      tagIds: selectedTagIds,
    };

    try {
      if (isEditing) {
        const parsed = UpdateWorshipSongSchema.safeParse(payload);
        if (!parsed.success) {
          setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os campos da música.');
          return;
        }
        await updateSongMutation.mutateAsync({ songId: song.id, input: parsed.data });
        onSaved('Música atualizada no catálogo.');
      } else {
        const parsed = CreateWorshipSongSchema.safeParse(payload);
        if (!parsed.success) {
          setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os campos da música.');
          return;
        }
        await createSongMutation.mutateAsync(parsed.data);
        onSaved('Música cadastrada no catálogo.');
      }
      onClose();
    } catch (error) {
      setErrorMessage(getRepertoireErrorMessage(error, 'Não foi possível salvar a música.'));
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="song-title" className="text-sm font-medium text-ink">
            Título da música *
          </label>
          <Input
            id="song-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: A Casa É Sua"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="song-artist" className="text-sm font-medium text-ink">
            Artista / Ministério
          </label>
          <Input
            id="song-artist"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="Ex.: Casa Worship"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="song-opening-line" className="text-sm font-medium text-ink">
          Primeira frase da música
        </label>
        <Input
          id="song-opening-line"
          value={openingLine}
          onChange={(e) => setOpeningLine(e.target.value)}
          placeholder="Ex.: Você é bem-vindo aqui..."
        />
        <p className="text-xs text-muted">
          Ajuda a equipe a encontrar a canção na busca pela letra inicial.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="song-default-key" className="text-sm font-medium text-ink">
            Tom padrão
          </label>
          <select
            id="song-default-key"
            value={defaultKey}
            onChange={(e) => setDefaultKey(e.target.value)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="">Sem tom padrão</option>
            {MUSICAL_KEYS.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">Tons frequentes</span>
          <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-md border border-border bg-surface p-2">
            {MUSICAL_KEYS.map((key) => {
              const selected = frequentKeys.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleFrequentKey(key)}
                  aria-pressed={selected}
                  className={
                    selected
                      ? 'rounded-sm border border-primary bg-primary px-2 py-0.5 text-xs font-medium text-primary-fg'
                      : 'rounded-sm border border-border bg-surface-muted px-2 py-0.5 text-xs text-ink hover:border-primary'
                  }
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="song-chord-url" className="text-sm font-medium text-ink">
            Link da cifra (Google Docs / Cifra Club)
          </label>
          <Input
            id="song-chord-url"
            type="url"
            value={chordChartUrl}
            onChange={(e) => setChordChartUrl(e.target.value)}
            placeholder="https://docs.google.com/..."
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="song-reference-url" className="text-sm font-medium text-ink">
            Link de referência (YouTube / Spotify)
          </label>
          <Input
            id="song-reference-url"
            type="url"
            value={referenceUrl}
            onChange={(e) => setReferenceUrl(e.target.value)}
            placeholder="https://youtube.com/watch?v=..."
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-ink">Tags temáticas</span>
        {tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const selected = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  aria-pressed={selected}
                  className={
                    selected
                      ? 'rounded-sm border border-primary bg-success-bg px-2.5 py-1 text-xs font-medium text-success'
                      : 'rounded-sm border border-border bg-surface-muted px-2.5 py-1 text-xs text-ink hover:border-primary'
                  }
                >
                  {tag.name}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted">Nenhuma tag temática cadastrada ainda.</p>
        )}

        {canAuthorTags ? (
          <div className="flex items-center gap-2">
            <Input
              aria-label="Criar nova tag rápida"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="Nova tag temática..."
            />
            <Button
              variant="outline"
              size="sm"
              disabled={createTagMutation.isPending || newTagName.trim().length < 2}
              onClick={() => {
                void handleQuickCreateTag();
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Criar tag</span>
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="song-lyrics" className="text-sm font-medium text-ink">
          Letra completa
        </label>
        <textarea
          id="song-lyrics"
          rows={5}
          value={lyrics}
          onChange={(e) => setLyrics(e.target.value)}
          placeholder="Cole ou escreva a letra para consulta rápida da equipe..."
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="song-notes" className="text-sm font-medium text-ink">
          Observações gerais
        </label>
        <Input
          id="song-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: Modulação na última ponte"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-3">
        <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar música'}
        </Button>
      </div>
    </form>
  );
}

export function SongEditorSheet({
  isOpen,
  song,
  tags,
  canAuthorTags,
  onClose,
  onSaved,
}: SongEditorSheetProps) {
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
        aria-labelledby="song-editor-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
          <h2 id="song-editor-title" className="text-base font-semibold text-ink">
            {song ? 'Editar música' : 'Nova música no catálogo'}
          </h2>
          <Button variant="ghost" size="sm" aria-label="Fechar modal" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <InnerSongEditorForm
          key={song?.id ?? 'new'}
          song={song}
          tags={tags}
          canAuthorTags={canAuthorTags}
          onClose={onClose}
          onSaved={onSaved}
        />
      </div>
    </div>
  );
}
