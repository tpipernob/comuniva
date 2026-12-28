import { GuardianRelationship, type KidsCheckinDto } from '@comuniva/shared';
import { Search, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GUARDIAN_RELATIONSHIP_LABELS } from '@/features/people/people-helpers';
import { getKidsErrorMessage } from './kids-helpers';
import { useKidsGuardianCandidatesQuery, useLinkKidsChildGuardianMutation } from './kids-hooks';

export interface LinkChildGuardianSheetProps {
  target: KidsCheckinDto | null;
  onClose: () => void;
  onLinked: (message: string) => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export function LinkChildGuardianSheet({ target, onClose, onLinked }: LinkChildGuardianSheetProps) {
  const linkMutation = useLinkKidsChildGuardianMutation();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [guardianPersonId, setGuardianPersonId] = useState('');
  const [relationship, setRelationship] = useState<GuardianRelationship>(
    GuardianRelationship.PARENT,
  );
  const [canPickup, setCanPickup] = useState(true);
  const [isPrimary, setIsPrimary] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!target) {
      setSearchInput('');
      setDebouncedSearch('');
      setGuardianPersonId('');
      setErrorMessage(null);
    }
  }, [target]);

  const candidatesQuery = useKidsGuardianCandidatesQuery(debouncedSearch, target !== null);
  if (!target) {
    return null;
  }

  const existingGuardianIds = new Set(target.guardians.map((g) => g.guardianPersonId));
  const candidates = (candidatesQuery.data?.data ?? []).filter(
    (person) => person.id !== target.childPersonId && !existingGuardianIds.has(person.id),
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || !guardianPersonId) {
      setErrorMessage('Selecione o responsável para vincular.');
      return;
    }
    setErrorMessage(null);
    try {
      await linkMutation.mutateAsync({
        childPersonId: target.childPersonId,
        input: { guardianPersonId, relationship, canPickup, isPrimary },
      });
      onLinked(`Responsável vinculado a ${target.childFullName}.`);
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível vincular o responsável.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kids-link-guardian-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 id="kids-link-guardian-title" className="text-base font-semibold text-ink">
              Vincular responsável
            </h2>
            <p className="text-xs text-muted">{target.childFullName}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar vínculo de responsável"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          className="space-y-4 overflow-y-auto px-5 py-4"
        >
          {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

          <div className="space-y-2">
            <label htmlFor="kids-guardian-search" className="text-sm font-medium text-ink">
              Buscar pessoa cadastrada
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <Input
                id="kids-guardian-search"
                className="pl-9"
                placeholder="Digite o nome..."
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setGuardianPersonId('');
                }}
              />
            </div>

            <select
              aria-label="Selecionar responsável"
              value={guardianPersonId}
              onChange={(event) => setGuardianPersonId(event.target.value)}
              className={SELECT_CLASS}
              required
            >
              <option value="">
                {candidatesQuery.isPending
                  ? 'Carregando...'
                  : candidates.length === 0
                    ? 'Nenhuma pessoa disponível'
                    : 'Selecione...'}
              </option>
              {candidates.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.fullName}
                  {person.phone ? ` (${person.phone})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="kids-guardian-relationship" className="text-sm font-medium text-ink">
              Parentesco
            </label>
            <select
              id="kids-guardian-relationship"
              value={relationship}
              onChange={(event) => setRelationship(event.target.value as GuardianRelationship)}
              className={SELECT_CLASS}
            >
              {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-4 text-sm text-ink">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={canPickup}
                onChange={(event) => setCanPickup(event.target.checked)}
              />
              <span>Autorizado a retirar</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(event) => setIsPrimary(event.target.checked)}
              />
              <span>Responsável principal</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!guardianPersonId || linkMutation.isPending}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{linkMutation.isPending ? 'Vinculando...' : 'Vincular responsável'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
