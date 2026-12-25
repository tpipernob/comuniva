import { CreateFamilySchema, FamilyMemberRole, type FamilyDto } from '@comuniva/shared';
import { Home, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  FAMILY_MEMBER_ROLE_LABELS,
  formatFamilyMemberRoleLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useAddFamilyMemberMutation,
  useCreateFamilyMutation,
  useDeleteFamilyMutation,
  useFamiliesListQuery,
  usePeopleListQuery,
  useRemoveFamilyMemberMutation,
  useUpdateFamilyMemberMutation,
  useUpdateFamilyMutation,
} from './people-hooks';

const PAGE_SIZE = 20;

export function FamiliesTab() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [familyNotes, setFamilyNotes] = useState('');

  const [editingFamily, setEditingFamily] = useState<FamilyDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [addingToFamilyId, setAddingToFamilyId] = useState<string | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [selectedRole, setSelectedRole] = useState<FamilyMemberRole>(FamilyMemberRole.SPOUSE);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const familiesQuery = useFamiliesListQuery({
    page,
    pageSize: PAGE_SIZE,
    ...(debouncedSearch.length > 0 ? { search: debouncedSearch } : {}),
  });
  const peopleQuery = usePeopleListQuery(
    { page: 1, pageSize: 100, isActive: true, hasFamily: false },
    addingToFamilyId !== null,
  );

  const createMutation = useCreateFamilyMutation();
  const updateMutation = useUpdateFamilyMutation();
  const deleteMutation = useDeleteFamilyMutation();
  const addMemberMutation = useAddFamilyMemberMutation();
  const updateMemberMutation = useUpdateFamilyMemberMutation();
  const removeMemberMutation = useRemoveFamilyMemberMutation();

  const families = familiesQuery.data?.data ?? [];
  const pagination = familiesQuery.data?.pagination;
  const availablePeople = peopleQuery.data?.data ?? [];

  async function handleCreateFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const parsed = CreateFamilySchema.safeParse({ name: familyName, notes: familyNotes });
    if (!parsed.success) {
      setFeedback({
        variant: 'danger',
        message: parsed.error.issues[0]?.message ?? 'Informe um nome válido para a família.',
      });
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      setFamilyName('');
      setFamilyNotes('');
      setCreateOpen(false);
      setFeedback({ variant: 'success', message: 'Família criada com sucesso.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível criar a família.'),
      });
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingFamily) {
      return;
    }
    setFeedback(null);
    try {
      await updateMutation.mutateAsync({
        familyId: editingFamily.id,
        input: { name: editName, notes: editNotes },
      });
      setEditingFamily(null);
      setFeedback({ variant: 'success', message: 'Família atualizada com sucesso.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível atualizar a família.'),
      });
    }
  }

  async function handleDeleteFamily(family: FamilyDto) {
    setFeedback(null);
    try {
      await deleteMutation.mutateAsync(family.id);
      setFeedback({
        variant: 'success',
        message: `Agrupamento "${family.name}" removido. Os cadastros das pessoas foram preservados.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível remover a família.'),
      });
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>, familyId: string) {
    event.preventDefault();
    if (!selectedPersonId) {
      return;
    }
    setFeedback(null);
    try {
      await addMemberMutation.mutateAsync({
        familyId,
        input: { personId: selectedPersonId, role: selectedRole },
      });
      setSelectedPersonId('');
      setAddingToFamilyId(null);
      setFeedback({ variant: 'success', message: 'Integrante adicionado à família.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível adicionar o integrante.'),
      });
    }
  }

  async function handleRoleChange(familyId: string, personId: string, role: FamilyMemberRole) {
    setFeedback(null);
    try {
      await updateMemberMutation.mutateAsync({ familyId, personId, input: { role } });
      setFeedback({ variant: 'success', message: 'Papel atualizado.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível atualizar o papel.'),
      });
    }
  }

  async function handleRemoveMember(familyId: string, personId: string) {
    setFeedback(null);
    try {
      await removeMemberMutation.mutateAsync({ familyId, personId });
      setFeedback({ variant: 'success', message: 'Integrante removido da família.' });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível remover o integrante.'),
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Buscar família ou integrante..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="pl-9"
            aria-label="Buscar família ou integrante"
          />
        </div>
        <Button type="button" onClick={() => setCreateOpen((prev) => !prev)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova família</span>
        </Button>
      </div>

      {feedback ? (
        <Alert variant={feedback.variant === 'success' ? 'success' : 'danger'}>
          {feedback.message}
        </Alert>
      ) : null}

      {createOpen ? (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={(event) => void handleCreateFamily(event)} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">Novo núcleo familiar</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCreateOpen(false)}
                  aria-label="Fechar formulário de família"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  placeholder="Ex.: Família Silva"
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  aria-label="Nome da família"
                  maxLength={120}
                  required
                />
                <Input
                  placeholder="Observações internas (opcional)"
                  value={familyNotes}
                  onChange={(event) => setFamilyNotes(event.target.value)}
                  aria-label="Observações da família"
                  maxLength={500}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Criando...' : 'Criar família'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {familiesQuery.isLoading ? (
        <p className="py-8 text-center text-sm text-muted">Carregando famílias...</p>
      ) : families.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Home className="mx-auto mb-2 h-8 w-8 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">Nenhuma família encontrada</p>
            <p className="mt-1 text-xs text-muted">
              Crie núcleos familiares para agrupar cônjuges, responsáveis e filhos.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {families.map((family) => {
            const isEditing = editingFamily?.id === family.id;
            const isAdding = addingToFamilyId === family.id;
            return (
              <Card key={family.id}>
                <CardContent className="space-y-3 pt-5">
                  {isEditing ? (
                    <form onSubmit={(event) => void handleSaveEdit(event)} className="space-y-3">
                      <Input
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                        aria-label="Editar nome da família"
                        required
                      />
                      <Input
                        value={editNotes}
                        onChange={(event) => setEditNotes(event.target.value)}
                        placeholder="Observações internas"
                        aria-label="Editar observações da família"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingFamily(null)}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" size="sm" disabled={updateMutation.isPending}>
                          Salvar
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-ink">{family.name}</h3>
                          <Badge variant="secondary">
                            {family.members.length}{' '}
                            {family.members.length === 1 ? 'integrante' : 'integrantes'}
                          </Badge>
                        </div>
                        {family.notes ? (
                          <p className="mt-1 text-xs text-muted">{family.notes}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setAddingToFamilyId(isAdding ? null : family.id);
                            setSelectedPersonId('');
                          }}
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Integrante</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingFamily(family);
                            setEditName(family.name);
                            setEditNotes(family.notes ?? '');
                          }}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteFamily(family)}
                          aria-label={`Remover família ${family.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  )}

                  {family.members.length > 0 ? (
                    <ul className="divide-y divide-border rounded-md border border-border">
                      {family.members.map((member) => (
                        <li
                          key={member.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-ink">{member.person.fullName}</span>
                            <span className="ml-2 text-xs text-muted">
                              {formatFamilyMemberRoleLabel(member.role)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Papel de ${member.person.fullName}`}
                              value={member.role}
                              onChange={(event) =>
                                void handleRoleChange(
                                  family.id,
                                  member.personId,
                                  event.target.value as FamilyMemberRole,
                                )
                              }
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
                              onClick={() => void handleRemoveMember(family.id, member.personId)}
                              aria-label={`Remover ${member.person.fullName} da família`}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted">Nenhum integrante adicionado ainda.</p>
                  )}

                  {isAdding ? (
                    <form
                      onSubmit={(event) => void handleAddMember(event, family.id)}
                      className="grid grid-cols-1 gap-2 rounded-md border border-border bg-surface-muted/40 p-3 sm:grid-cols-[1fr_160px_auto]"
                    >
                      <select
                        value={selectedPersonId}
                        onChange={(event) => setSelectedPersonId(event.target.value)}
                        aria-label="Selecionar pessoa sem família"
                        className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                        required
                      >
                        <option value="">
                          {peopleQuery.isLoading
                            ? 'Carregando pessoas...'
                            : 'Selecione uma pessoa sem família'}
                        </option>
                        {availablePeople.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.fullName}
                          </option>
                        ))}
                      </select>
                      <select
                        value={selectedRole}
                        onChange={(event) =>
                          setSelectedRole(event.target.value as FamilyMemberRole)
                        }
                        aria-label="Papel na família"
                        className="flex h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink"
                      >
                        {Object.values(FamilyMemberRole).map((role) => (
                          <option key={role} value={role}>
                            {FAMILY_MEMBER_ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                      <Button type="submit" size="sm" disabled={addMemberMutation.isPending}>
                        Adicionar
                      </Button>
                    </form>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between pt-2 text-sm text-muted">
          <span>
            Página {pagination.page} de {pagination.totalPages} ({pagination.totalItems} famílias)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((prev) => prev + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
