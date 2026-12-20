import {
  CreatePersonGuardianSchema,
  GuardianRelationship,
  PersonAffiliation,
  UpdatePersonGuardianSchema,
  type PersonDto,
  type PersonGuardianDto,
} from '@comuniva/shared';
import { Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  GUARDIAN_RELATIONSHIP_LABELS,
  formatAgeLabel,
  formatBirthDatePtBr,
  formatRelationshipLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useLinkPersonGuardianMutation,
  usePeopleListQuery,
  usePersonGuardiansQuery,
  useUnlinkPersonGuardianMutation,
  useUpdatePersonGuardianMutation,
} from './people-hooks';

export interface PersonGuardiansSheetProps {
  isOpen: boolean;
  person: PersonDto | null;
  onClose: () => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

interface GuardianLinkRowProps {
  personId: string;
  link: PersonGuardianDto;
  onFeedback: (feedback: { variant: 'success' | 'danger'; message: string }) => void;
}

function GuardianLinkRow({ personId, link, onFeedback }: GuardianLinkRowProps) {
  const updateMutation = useUpdatePersonGuardianMutation();
  const unlinkMutation = useUnlinkPersonGuardianMutation();

  const [isEditing, setIsEditing] = useState(false);
  const [relationship, setRelationship] = useState<GuardianRelationship>(link.relationship);
  const [isPrimary, setIsPrimary] = useState(link.isPrimary);
  const [canPickup, setCanPickup] = useState(link.canPickup);
  const [notes, setNotes] = useState(link.notes ?? '');

  const isBusy = updateMutation.isPending || unlinkMutation.isPending;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = UpdatePersonGuardianSchema.safeParse({
      relationship,
      isPrimary,
      canPickup,
      notes,
    });
    if (!parsed.success) {
      onFeedback({
        variant: 'danger',
        message: parsed.error.issues[0]?.message ?? 'Verifique os dados do vínculo.',
      });
      return;
    }

    try {
      await updateMutation.mutateAsync({
        personId,
        linkId: link.id,
        input: parsed.data,
      });
      setIsEditing(false);
      onFeedback({ variant: 'success', message: 'Vínculo atualizado com sucesso.' });
    } catch (error) {
      onFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível atualizar o vínculo.'),
      });
    }
  }

  async function handleUnlink() {
    try {
      await unlinkMutation.mutateAsync({ personId, linkId: link.id });
      onFeedback({ variant: 'success', message: 'Vínculo removido com sucesso.' });
    } catch (error) {
      onFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível remover o vínculo.'),
      });
    }
  }

  return (
    <div className="rounded-md border border-border bg-surface p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-medium text-ink">{link.guardian.fullName}</p>
            <Badge variant="outline">{formatRelationshipLabel(link.relationship)}</Badge>
            {link.isPrimary ? <Badge variant="primary">Principal</Badge> : null}
            {link.canPickup ? <Badge variant="secondary">Pode retirar</Badge> : null}
            {link.guardian.affiliation === PersonAffiliation.VISITOR ? (
              <Badge variant="warning">Visitante</Badge>
            ) : null}
          </div>
          {link.guardian.phone ? (
            <p className="text-xs text-muted">Telefone: {link.guardian.phone}</p>
          ) : null}
          {link.notes && !isEditing ? (
            <p className="text-xs text-muted">Obs.: {link.notes}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => {
              setRelationship(link.relationship);
              setIsPrimary(link.isPrimary);
              setCanPickup(link.canPickup);
              setNotes(link.notes ?? '');
              setIsEditing((prev) => !prev);
            }}
          >
            {isEditing ? 'Fechar' : 'Editar'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            aria-label={`Desvincular ${link.guardian.fullName}`}
            onClick={() => {
              void handleUnlink();
            }}
          >
            <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
            <span>Desvincular</span>
          </Button>
        </div>
      </div>

      {isEditing ? (
        <form
          onSubmit={(event) => {
            void handleSave(event);
          }}
          className="mt-3 flex flex-col gap-3 border-t border-border pt-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor={`edit-rel-${link.id}`} className="text-xs font-medium text-muted">
                Parentesco
              </label>
              <select
                id={`edit-rel-${link.id}`}
                value={relationship}
                onChange={(event) => setRelationship(event.target.value as GuardianRelationship)}
                disabled={isBusy}
                className={SELECT_CLASS}
              >
                {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`edit-notes-${link.id}`} className="text-xs font-medium text-muted">
                Observações do vínculo
              </label>
              <Input
                id={`edit-notes-${link.id}`}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Ex.: autorizada a retirar aos domingos"
                disabled={isBusy}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-ink">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(event) => setIsPrimary(event.target.checked)}
                disabled={isBusy}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Contato principal</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={canPickup}
                onChange={(event) => setCanPickup(event.target.checked)}
                disabled={isBusy}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Autorizado(a) a retirar</span>
            </label>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={isBusy}>
              {updateMutation.isPending ? 'Salvando...' : 'Salvar vínculo'}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

interface InnerGuardiansProps {
  person: PersonDto;
  onClose: () => void;
}

function InnerGuardians({ person, onClose }: InnerGuardiansProps) {
  const guardiansQuery = usePersonGuardiansQuery(person.id, true);
  const candidatesQuery = usePeopleListQuery({ isActive: true, pageSize: 100 }, true);
  const linkMutation = useLinkPersonGuardianMutation();

  const [guardianPersonId, setGuardianPersonId] = useState('');
  const [relationship, setRelationship] = useState<GuardianRelationship>(
    GuardianRelationship.PARENT,
  );
  const [isPrimary, setIsPrimary] = useState(true);
  const [canPickup, setCanPickup] = useState(true);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  const guardians = guardiansQuery.data?.guardians ?? [];
  const dependents = guardiansQuery.data?.dependents ?? [];
  const linkedGuardianIds = new Set(guardians.map((g) => g.guardianPersonId));

  const availableCandidates = (candidatesQuery.data?.data ?? []).filter(
    (candidate) => candidate.id !== person.id && !linkedGuardianIds.has(candidate.id),
  );

  async function handleLinkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const parsed = CreatePersonGuardianSchema.safeParse({
      guardianPersonId,
      relationship,
      isPrimary,
      canPickup,
      notes,
    });

    if (!parsed.success) {
      setFeedback({
        variant: 'danger',
        message: parsed.error.issues[0]?.message ?? 'Selecione um responsável válido.',
      });
      return;
    }

    try {
      await linkMutation.mutateAsync({ personId: person.id, input: parsed.data });
      setGuardianPersonId('');
      setRelationship(GuardianRelationship.PARENT);
      setIsPrimary(true);
      setCanPickup(true);
      setNotes('');
      setFeedback({ variant: 'success', message: 'Responsável vinculado com sucesso.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível vincular o responsável.'),
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

      {guardiansQuery.isPending ? (
        <p className="py-4 text-center text-sm text-muted">Carregando vínculos familiares...</p>
      ) : null}

      {guardiansQuery.isError ? (
        <Alert variant="danger" title="Erro ao carregar família">
          {getPeopleErrorMessage(
            guardiansQuery.error,
            'Não foi possível carregar os vínculos familiares.',
          )}
        </Alert>
      ) : null}

      {guardiansQuery.isSuccess ? (
        <>
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">Responsáveis ({guardians.length})</h3>
            {guardians.length === 0 ? (
              <p className="text-xs text-muted">Nenhum responsável vinculado ainda.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {guardians.map((link) => (
                  <GuardianLinkRow
                    key={link.id}
                    personId={person.id}
                    link={link}
                    onFeedback={setFeedback}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-md border border-border bg-surface-muted/40 p-3.5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Vincular responsável</span>
            </div>

            <form
              onSubmit={(event) => {
                void handleLinkSubmit(event);
              }}
              className="flex flex-col gap-3"
              noValidate
            >
              <div className="flex flex-col gap-1">
                <label htmlFor="guardian-person-select" className="text-xs font-medium text-muted">
                  Pessoa responsável
                </label>
                <select
                  id="guardian-person-select"
                  value={guardianPersonId}
                  onChange={(event) => setGuardianPersonId(event.target.value)}
                  disabled={linkMutation.isPending || candidatesQuery.isPending}
                  className={SELECT_CLASS}
                >
                  <option value="">Selecione uma pessoa ativa...</option>
                  {availableCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.fullName}
                      {candidate.affiliation === PersonAffiliation.VISITOR ? ' (Visitante)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="guardian-relationship" className="text-xs font-medium text-muted">
                    Parentesco
                  </label>
                  <select
                    id="guardian-relationship"
                    value={relationship}
                    onChange={(event) =>
                      setRelationship(event.target.value as GuardianRelationship)
                    }
                    disabled={linkMutation.isPending}
                    className={SELECT_CLASS}
                  >
                    {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="guardian-notes" className="text-xs font-medium text-muted">
                    Observações internas (opcional)
                  </label>
                  <Input
                    id="guardian-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Ex.: 2º responsável / cônjuge"
                    disabled={linkMutation.isPending}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-ink">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isPrimary}
                    onChange={(event) => setIsPrimary(event.target.checked)}
                    disabled={linkMutation.isPending}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>Contato principal</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={canPickup}
                    onChange={(event) => setCanPickup(event.target.checked)}
                    disabled={linkMutation.isPending}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>Autorizado(a) a retirar</span>
                </label>
              </div>

              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={linkMutation.isPending}>
                  {linkMutation.isPending ? 'Vinculando...' : 'Vincular responsável'}
                </Button>
              </div>
            </form>
          </section>

          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">
              Dependentes / Filhos ({dependents.length})
            </h3>
            {dependents.length === 0 ? (
              <p className="text-xs text-muted">Nenhum dependente vinculado a esta pessoa.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {dependents.map((link) => {
                  const ageLabel = formatAgeLabel(link.dependent.birthDate);
                  return (
                    <div
                      key={link.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface p-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-medium text-ink">{link.dependent.fullName}</p>
                          <Badge variant="outline">
                            {formatRelationshipLabel(link.relationship)}
                          </Badge>
                          {link.dependent.affiliation === PersonAffiliation.VISITOR ? (
                            <Badge variant="warning">Visitante</Badge>
                          ) : null}
                        </div>
                        {link.dependent.birthDate ? (
                          <p className="text-xs text-muted">
                            {formatBirthDatePtBr(link.dependent.birthDate)}
                            {ageLabel ? ` · ${ageLabel}` : ''}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}

      <div className="flex justify-end border-t border-border pt-3">
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </div>
  );
}

export function PersonGuardiansSheet({ isOpen, person, onClose }: PersonGuardiansSheetProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !person) {
    return null;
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
        aria-labelledby="person-guardians-title"
        className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="person-guardians-title" className="text-base font-semibold text-ink">
              Família / Responsáveis
            </h2>
            <p className="truncate text-xs text-muted">{person.fullName}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar família"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerGuardians key={person.id} person={person} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
