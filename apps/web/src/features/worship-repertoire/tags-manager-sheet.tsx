import {
  CreateWorshipSongTagSchema,
  UpdateWorshipSongTagSchema,
  type WorshipSongTagDto,
} from '@comuniva/shared';
import { Check, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getRepertoireErrorMessage } from './worship-repertoire-helpers';
import {
  useCreateWorshipSongTagMutation,
  useDeleteWorshipSongTagMutation,
  useSeedDefaultWorshipTagsMutation,
  useUpdateWorshipSongTagMutation,
} from './worship-repertoire-hooks';

export interface TagsManagerSheetProps {
  isOpen: boolean;
  tags: WorshipSongTagDto[];
  onClose: () => void;
  onFeedback: (message: string) => void;
}

export function TagsManagerSheet({ isOpen, tags, onClose, onFeedback }: TagsManagerSheetProps) {
  const seedMutation = useSeedDefaultWorshipTagsMutation();
  const createMutation = useCreateWorshipSongTagMutation();
  const updateMutation = useUpdateWorshipSongTagMutation();
  const deleteMutation = useDeleteWorshipSongTagMutation();

  const [newTagName, setNewTagName] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  async function handleSeedDefaults() {
    setErrorMessage(null);
    try {
      const res = await seedMutation.mutateAsync();
      onFeedback(
        res.createdCount > 0
          ? `${res.createdCount} ${res.createdCount === 1 ? 'tema padrão carregado.' : 'temas padrão carregados.'}`
          : 'Todos os temas padrão já estavam cadastrados.',
      );
    } catch (error) {
      setErrorMessage(getRepertoireErrorMessage(error, 'Erro ao carregar temas padrão.'));
    }
  }

  async function handleCreateTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const parsed = CreateWorshipSongTagSchema.safeParse({ name: newTagName });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Informe um nome válido.');
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      setNewTagName('');
      onFeedback('Tema criado.');
    } catch (error) {
      setErrorMessage(getRepertoireErrorMessage(error, 'Não foi possível criar o tema.'));
    }
  }

  async function handleSaveRename(tagId: string) {
    setErrorMessage(null);
    const parsed = UpdateWorshipSongTagSchema.safeParse({ name: editingName });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Informe um nome válido.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ tagId, input: parsed.data });
      setEditingTagId(null);
      setEditingName('');
      onFeedback('Tema renomeado.');
    } catch (error) {
      setErrorMessage(getRepertoireErrorMessage(error, 'Não foi possível renomear o tema.'));
    }
  }

  async function handleDelete(tagId: string) {
    setErrorMessage(null);
    try {
      await deleteMutation.mutateAsync(tagId);
      onFeedback('Tema removido.');
    } catch (error) {
      setErrorMessage(getRepertoireErrorMessage(error, 'Não foi possível remover o tema.'));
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
        aria-labelledby="tags-manager-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
          <h2 id="tags-manager-title" className="text-base font-semibold text-ink">
            Gerenciar temas
          </h2>
          <Button variant="ghost" size="sm" aria-label="Fechar modal de temas" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-muted/50 p-3">
            <p className="text-xs text-muted">
              Carregue sugestões prontas (Celebração, Adoração / Lenta, Santa Ceia...)
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={seedMutation.isPending}
              onClick={() => {
                void handleSeedDefaults();
              }}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Carregar temas padrão</span>
            </Button>
          </div>

          <form
            onSubmit={(e) => {
              void handleCreateTag(e);
            }}
            className="flex items-center gap-2"
          >
            <Input
              aria-label="Nome do novo tema"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="Ex.: Ofertório"
            />
            <Button type="submit" size="sm" disabled={createMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Adicionar</span>
            </Button>
          </form>

          <div className="flex flex-col gap-2">
            {tags.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">Nenhum tema cadastrado ainda.</p>
            ) : (
              tags.map((tag) => (
                <div
                  key={tag.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2"
                >
                  {editingTagId === tag.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        aria-label={`Editar nome do tema ${tag.name}`}
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                      />
                      <Button
                        size="sm"
                        aria-label="Confirmar edição do tema"
                        disabled={updateMutation.isPending}
                        onClick={() => {
                          void handleSaveRename(tag.id);
                        }}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Cancelar edição do tema"
                        onClick={() => {
                          setEditingTagId(null);
                          setEditingName('');
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{tag.name}</span>
                        <Badge variant="outline">
                          {tag.songCount} {tag.songCount === 1 ? 'música' : 'músicas'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Renomear tema ${tag.name}`}
                          onClick={() => {
                            setEditingTagId(tag.id);
                            setEditingName(tag.name);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Excluir tema ${tag.name}`}
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            void handleDelete(tag.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
