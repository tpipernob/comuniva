import { FamilyMemberRole, GuardianRelationship, type PersonDto } from '@comuniva/shared';
import { Home, Plus, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  FAMILY_MEMBER_ROLE_LABELS,
  GUARDIAN_RELATIONSHIP_LABELS,
  formatAgeLabel,
  formatFamilyMemberRoleLabel,
  formatRelationshipLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useAddFamilyMemberMutation,
  useCreateFamilyMutation,
  useFamiliesListQuery,
  useLinkPersonGuardianMutation,
  usePeopleListQuery,
  usePersonFamilyQuery,
  useRemoveFamilyMemberMutation,
  useUnlinkPersonGuardianMutation,
  useUpdateFamilyMemberMutation,
} from './people-hooks';

export interface PersonFamilySheetProps {
  person: PersonDto | null;
  onClose: () => void;
}

export function PersonFamilySheet({ person, onClose }: PersonFamilySheetProps) {
  const familyDetailQuery = usePersonFamilyQuery(person?.id ?? null, person !== null);
  const familiesListQuery = useFamiliesListQuery({ page: 1, pageSize: 100 }, person !== null);
  const activePeopleQuery = usePeopleListQuery(
    { page: 1, pageSize: 100, isActive: true },
    person !== null,
  );

  const createFamilyMutation = useCreateFamilyMutation();
  const addMemberMutation = useAddFamilyMemberMutation();
  const updateMemberMutation = useUpdateFamilyMemberMutation();
  const removeMemberMutation = useRemoveFamilyMemberMutation();
  const linkGuardianMutation = useLinkPersonGuardianMutation();
  const unlinkGuardianMutation = useUnlinkPersonGuardianMutation();

  const [newFamilyName, setNewFamilyName] = useState('');
  const [myFamilyRole, setMyFamilyRole] = useState<FamilyMemberRole>(FamilyMemberRole.SPOUSE);
  const [existingFamilyId, setExistingFamilyId] = useState('');
  const [addMemberPersonId, setAddMemberPersonId] = useState('');
  const [addMemberRole, setAddMemberRole] = useState<FamilyMemberRole>(FamilyMemberRole.SPOUSE);

  const [guardianPersonId, setGuardianPersonId] = useState('');
  const [relationship, setRelationship] = useState<GuardianRelationship>(
    GuardianRelationship.PARENT,
  );
  const [canPickup, setCanPickup] = useState(true);
  const [isPrimary, setIsPrimary] = useState(false);

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  if (!person) {
    return null;
  }

  const family = familyDetailQuery.data?.family ?? null;
  const guardians = familyDetailQuery.data?.guardians ?? [];
  const dependents = familyDetailQuery.data?.dependents ?? [];
  const allFamilies = familiesListQuery.data?.data ?? [];
  const candidatePeople = (activePeopleQuery.data?.data ?? []).filter((p) => p.id !== person.id);
  const ungroupedPeople = candidatePeople.filter((p) => !p.family);

  async function handleCreateFamilyForPerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    setFeedback(null);
    const trimmedName =
      newFamilyName.trim() || `Família ${person.fullName.split(' ').slice(-1)[0]}`;
    try {
      await createFamilyMutation.mutateAsync({
        name: trimmedName,
        members: [{ personId: person.id, role: myFamilyRole }],
      });
      setNewFamilyName('');
      setFeedback({ variant: 'success', message: 'Núcleo familiar criado.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível criar o núcleo familiar.'),
      });
    }
  }

  async function handleJoinExistingFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person || !existingFamilyId) return;
    setFeedback(null);
    try {
      await addMemberMutation.mutateAsync({
        familyId: existingFamilyId,
        input: { personId: person.id, role: myFamilyRole },
      });
      setExistingFamilyId('');
      setFeedback({ variant: 'success', message: 'Pessoa adicionada à família.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível vincular à família.'),
      });
    }
  }

  async function handleAddMemberToCurrentFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!family || !addMemberPersonId) return;
    setFeedback(null);
    try {
      await addMemberMutation.mutateAsync({
        familyId: family.id,
        input: { personId: addMemberPersonId, role: addMemberRole },
      });
      setAddMemberPersonId('');
      setFeedback({ variant: 'success', message: 'Integrante adicionado ao núcleo familiar.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível adicionar o integrante.'),
      });
    }
  }

  async function handleLinkGuardian(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person || !guardianPersonId) return;
    setFeedback(null);
    try {
      await linkGuardianMutation.mutateAsync({
        personId: person.id,
        input: { guardianPersonId, relationship, canPickup, isPrimary },
      });
      setGuardianPersonId('');
      setFeedback({ variant: 'success', message: 'Responsável vinculado com sucesso.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível vincular o responsável.'),
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-family-sheet-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="person-family-sheet-title" className="text-lg font-semibold text-ink">
              Família & Responsáveis
            </h2>
            <p className="text-sm text-muted">
              {person.fullName}
              {person.birthDate ? ` · ${formatAgeLabel(person.birthDate)}` : ''}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Fechar painel de família"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {feedback ? (
          <div className="mb-4">
            <Alert variant={feedback.variant === 'success' ? 'success' : 'danger'}>
              {feedback.message}
            </Alert>
          </div>
        ) : null}

        {familyDetailQuery.isLoading ? (
          <p className="py-6 text-center text-sm text-muted">Carregando vínculos familiares...</p>
        ) : (
          <div className="space-y-6">
            {/* Núcleo familiar (V3) */}
            <section className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Home className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Núcleo familiar</span>
              </div>

              {family ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-ink">{family.name}</p>
                    <Badge variant="secondary">
                      {family.members.length}{' '}
                      {family.members.length === 1 ? 'integrante' : 'integrantes'}
                    </Badge>
                  </div>

                  <ul className="divide-y divide-border rounded-md border border-border">
                    {family.members.map((member) => (
                      <li
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <div>
                          <span className="font-medium text-ink">{member.person.fullName}</span>
                          <span className="ml-2 text-xs text-muted">
                            {formatFamilyMemberRoleLabel(member.role)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Alterar papel de ${member.person.fullName}`}
                            value={member.role}
                            onChange={(event) => {
                              setFeedback(null);
                              void updateMemberMutation
                                .mutateAsync({
                                  familyId: family.id,
                                  personId: member.personId,
                                  input: { role: event.target.value as FamilyMemberRole },
                                })
                                .catch((error) =>
                                  setFeedback({
                                    variant: 'danger',
                                    message: getPeopleErrorMessage(
                                      error,
                                      'Não foi possível atualizar o papel.',
                                    ),
                                  }),
                                );
                            }}
                            className="h-8 rounded-md border border-border bg-surface px-2 text-xs text-ink"
                          >
                            {Object.values(FamilyMemberRole).map((role) => (
                              <option key={role} value={role}>
                                {FAMILY_MEMBER_ROLE_LABELS[role]}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Remover ${member.person.fullName} do núcleo`}
                            onClick={() => {
                              setFeedback(null);
                              void removeMemberMutation
                                .mutateAsync({ familyId: family.id, personId: member.personId })
                                .then(() =>
                                  setFeedback({
                                    variant: 'success',
                                    message: 'Integrante removido do núcleo.',
                                  }),
                                )
                                .catch((error) =>
                                  setFeedback({
                                    variant: 'danger',
                                    message: getPeopleErrorMessage(
                                      error,
                                      'Não foi possível remover o integrante.',
                                    ),
                                  }),
                                );
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-danger" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <form
                    onSubmit={(event) => void handleAddMemberToCurrentFamily(event)}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px_auto]"
                  >
                    <select
                      value={addMemberPersonId}
                      onChange={(event) => setAddMemberPersonId(event.target.value)}
                      aria-label="Adicionar familiar"
                      className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                    >
                      <option value="">Adicionar familiar...</option>
                      {ungroupedPeople.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.fullName}
                        </option>
                      ))}
                    </select>
                    <select
                      value={addMemberRole}
                      onChange={(event) => setAddMemberRole(event.target.value as FamilyMemberRole)}
                      aria-label="Papel do novo familiar"
                      className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                    >
                      {Object.values(FamilyMemberRole).map((role) => (
                        <option key={role} value={role}>
                          {FAMILY_MEMBER_ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!addMemberPersonId || addMemberMutation.isPending}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </form>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-muted">
                    Esta pessoa ainda não pertence a um núcleo familiar.
                  </p>
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <label htmlFor="person-my-family-role">Papel nesta família:</label>
                    <select
                      id="person-my-family-role"
                      value={myFamilyRole}
                      onChange={(event) => setMyFamilyRole(event.target.value as FamilyMemberRole)}
                      className="h-8 rounded-md border border-border bg-surface px-2 text-xs text-ink"
                    >
                      {Object.values(FamilyMemberRole).map((role) => (
                        <option key={role} value={role}>
                          {FAMILY_MEMBER_ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <form
                    onSubmit={(event) => void handleCreateFamilyForPerson(event)}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <Input
                      placeholder={`Ex.: Família ${person.fullName.split(' ').slice(-1)[0]}`}
                      value={newFamilyName}
                      onChange={(event) => setNewFamilyName(event.target.value)}
                      aria-label="Nome da nova família"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={createFamilyMutation.isPending}
                      className="shrink-0"
                    >
                      Criar núcleo
                    </Button>
                  </form>

                  {allFamilies.length > 0 ? (
                    <form
                      onSubmit={(event) => void handleJoinExistingFamily(event)}
                      className="flex flex-col gap-2 sm:flex-row"
                    >
                      <select
                        value={existingFamilyId}
                        onChange={(event) => setExistingFamilyId(event.target.value)}
                        aria-label="Vincular a família existente"
                        className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                      >
                        <option value="">Ou vincular a família existente...</option>
                        {allFamilies.map((fam) => (
                          <option key={fam.id} value={fam.id}>
                            {fam.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        disabled={!existingFamilyId || addMemberMutation.isPending}
                        className="shrink-0"
                      >
                        Vincular
                      </Button>
                    </form>
                  ) : null}
                </div>
              )}
            </section>

            {/* Responsáveis / Guarda (V2 Infantil) */}
            <section className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Responsáveis autorizados (retirada no Infantil)</span>
              </div>

              {guardians.length > 0 ? (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {guardians.map((link) => (
                    <li
                      key={link.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium text-ink">{link.guardian.fullName}</span>
                        <span className="ml-2 text-xs text-muted">
                          {formatRelationshipLabel(link.relationship)}
                        </span>
                        {link.isPrimary ? (
                          <Badge variant="primary" className="ml-2">
                            Principal
                          </Badge>
                        ) : null}
                        {!link.canPickup ? (
                          <Badge variant="warning" className="ml-2">
                            Sem retirada
                          </Badge>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Desvincular responsável ${link.guardian.fullName}`}
                        onClick={() => {
                          setFeedback(null);
                          void unlinkGuardianMutation
                            .mutateAsync({ personId: person.id, linkId: link.id })
                            .then(() =>
                              setFeedback({
                                variant: 'success',
                                message: 'Vínculo de responsável removido.',
                              }),
                            )
                            .catch((error) =>
                              setFeedback({
                                variant: 'danger',
                                message: getPeopleErrorMessage(
                                  error,
                                  'Não foi possível remover o vínculo.',
                                ),
                              }),
                            );
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">Nenhum responsável vinculado.</p>
              )}

              <form onSubmit={(event) => void handleLinkGuardian(event)} className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_150px]">
                  <select
                    value={guardianPersonId}
                    onChange={(event) => setGuardianPersonId(event.target.value)}
                    aria-label="Selecionar responsável"
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                  >
                    <option value="">Vincular responsável...</option>
                    {candidatePeople.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={relationship}
                    onChange={(event) =>
                      setRelationship(event.target.value as GuardianRelationship)
                    }
                    aria-label="Parentesco do responsável"
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                  >
                    {Object.values(GuardianRelationship).map((rel) => (
                      <option key={rel} value={rel}>
                        {GUARDIAN_RELATIONSHIP_LABELS[rel]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-4 text-xs text-ink">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={canPickup}
                        onChange={(event) => setCanPickup(event.target.checked)}
                      />
                      <span>Autorizado a retirar</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={isPrimary}
                        onChange={(event) => setIsPrimary(event.target.checked)}
                      />
                      <span>Principal</span>
                    </label>
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={!guardianPersonId || linkGuardianMutation.isPending}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Vincular responsável</span>
                  </Button>
                </div>
              </form>

              {dependents.length > 0 ? (
                <div className="pt-2">
                  <p className="mb-1.5 text-xs font-medium text-muted">
                    Dependentes vinculados a esta pessoa:
                  </p>
                  <ul className="space-y-1 text-xs text-ink">
                    {dependents.map((dep) => (
                      <li key={dep.id} className="flex items-center justify-between">
                        <span>
                          {dep.dependent.fullName} ({formatRelationshipLabel(dep.relationship)})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
