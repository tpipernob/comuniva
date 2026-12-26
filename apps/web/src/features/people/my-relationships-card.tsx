import { PersonRelationshipPerspective } from '@comuniva/shared';
import { HeartHandshake, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  PERSON_RELATIONSHIP_PERSPECTIVE_OPTIONS,
  formatPersonRelationshipLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useCreateMyRelationshipMutation,
  useDeleteMyRelationshipMutation,
  useMyRelationshipCandidatesQuery,
  useMyRelationshipsQuery,
} from './people-hooks';

export function MyRelationshipsCard() {
  const relationshipsQuery = useMyRelationshipsQuery(true);
  const createMutation = useCreateMyRelationshipMutation();
  const deleteMutation = useDeleteMyRelationshipMutation();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [relation, setRelation] = useState<PersonRelationshipPerspective>(
    PersonRelationshipPerspective.PARENT,
  );
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const candidatesQuery = useMyRelationshipCandidatesQuery(
    debouncedSearch,
    debouncedSearch.length >= 3,
  );

  const relationships = relationshipsQuery.data?.data ?? [];
  const candidates = candidatesQuery.data?.data ?? [];

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPersonId) return;
    setFeedback(null);
    try {
      await createMutation.mutateAsync({ relatedPersonId: selectedPersonId, relation });
      setSearchInput('');
      setDebouncedSearch('');
      setSelectedPersonId('');
      setFeedback({ variant: 'success', message: 'Parentesco adicionado com sucesso.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível adicionar o parentesco.'),
      });
    }
  }

  async function handleRemove(relationshipId: string) {
    setFeedback(null);
    try {
      await deleteMutation.mutateAsync(relationshipId);
      setFeedback({ variant: 'success', message: 'Parentesco removido.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível remover o parentesco.'),
      });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <HeartHandshake className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Meus parentescos</span>
        </CardTitle>
        <CardDescription>
          Registre vínculos com familiares da igreja (mesma casa ou outros lares). A permissão de
          retirada no Ministério Infantil continua separada em Meus Filhos e Dependentes.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 border-t border-border pt-5">
        {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

        {relationshipsQuery.isPending ? (
          <p className="text-sm text-muted">Carregando parentescos...</p>
        ) : null}

        {relationshipsQuery.isSuccess && relationships.length === 0 ? (
          <p className="text-sm text-muted">Nenhum parentesco registrado ainda.</p>
        ) : null}

        {relationships.length > 0 ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {relationships.map((rel) => (
              <li
                key={rel.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{rel.relatedPerson.fullName}</span>
                  <Badge variant="outline">
                    {formatPersonRelationshipLabel(rel.relation, rel.relatedPerson.gender)}
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remover parentesco com ${rel.relatedPerson.fullName}`}
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    void handleRemove(rel.id);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remover</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : null}

        <form
          onSubmit={(event) => {
            void handleAdd(event);
          }}
          className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3.5"
        >
          <p className="text-sm font-medium text-ink">Adicionar parente</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="my-rel-search" className="text-xs font-medium text-muted">
                Buscar por nome (mín. 3 letras)
              </label>
              <Input
                id="my-rel-search"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setSelectedPersonId('');
                }}
                placeholder="Ex.: Maria..."
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="my-rel-type" className="text-xs font-medium text-muted">
                Esta pessoa é meu/minha
              </label>
              <select
                id="my-rel-type"
                value={relation}
                onChange={(event) =>
                  setRelation(event.target.value as PersonRelationshipPerspective)
                }
                className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {PERSON_RELATIONSHIP_PERSPECTIVE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {debouncedSearch.length >= 3 ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="my-rel-candidate" className="text-xs font-medium text-muted">
                Selecionar pessoa
              </label>
              <select
                id="my-rel-candidate"
                value={selectedPersonId}
                onChange={(event) => setSelectedPersonId(event.target.value)}
                className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value="">
                  {candidatesQuery.isPending
                    ? 'Buscando...'
                    : candidates.length === 0
                      ? 'Nenhuma pessoa encontrada'
                      : 'Selecione...'}
                </option>
                {candidates.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.fullName}
                    {candidate.displayName ? ` (${candidate.displayName})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={!selectedPersonId || createMutation.isPending}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Adicionar parentesco</span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
