import { PersonAffiliation, PersonGender, type PersonDto } from '@comuniva/shared';
import { Cake, Link2, Mail, Phone, Plus, Search, UserX, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import {
  canManagePeople,
  formatAgeLabel,
  formatBirthDatePtBr,
  formatGenderLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import { usePeopleListQuery, useUpdatePersonMutation } from './people-hooks';
import { PersonFormSheet } from './person-form-sheet';
import { PersonGuardiansSheet } from './person-guardians-sheet';

type StatusFilter = 'active' | 'inactive' | 'all';
type GenderFilter = 'all' | PersonGender;
type AccountFilter = 'all' | 'linked' | 'unlinked';
type AffiliationFilter = 'all' | PersonAffiliation;

const PAGE_SIZE = 20;

export function PeoplePage() {
  const { role } = useAuth();
  const isAllowed = canManagePeople(role);

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [affiliationFilter, setAffiliationFilter] = useState<AffiliationFilter>(
    PersonAffiliation.CHURCH,
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonDto | null>(null);
  const [guardiansPerson, setGuardiansPerson] = useState<PersonDto | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = {
    page,
    pageSize: PAGE_SIZE,
    ...(debouncedSearch.length > 0 ? { search: debouncedSearch } : {}),
    ...(affiliationFilter !== 'all' ? { affiliation: affiliationFilter } : {}),
    ...(genderFilter !== 'all' ? { gender: genderFilter } : {}),
    ...(statusFilter === 'active'
      ? { isActive: true }
      : statusFilter === 'inactive'
        ? { isActive: false }
        : {}),
    ...(accountFilter === 'linked'
      ? { hasUser: true }
      : accountFilter === 'unlinked'
        ? { hasUser: false }
        : {}),
  };

  const peopleQuery = usePeopleListQuery(queryParams, isAllowed);
  const updatePersonMutation = useUpdatePersonMutation();

  if (!isAllowed) {
    return <Navigate to="/profile" replace />;
  }

  const people = peopleQuery.data?.data ?? [];
  const pagination = peopleQuery.data?.pagination;
  const hasActiveFilters =
    debouncedSearch.length > 0 ||
    affiliationFilter !== PersonAffiliation.CHURCH ||
    statusFilter !== 'active' ||
    genderFilter !== 'all' ||
    accountFilter !== 'all';

  function openCreateSheet() {
    setEditingPerson(null);
    setSheetOpen(true);
  }

  function openEditSheet(person: PersonDto) {
    setEditingPerson(person);
    setSheetOpen(true);
  }

  function handleClearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setAffiliationFilter(PersonAffiliation.CHURCH);
    setStatusFilter('active');
    setGenderFilter('all');
    setAccountFilter('all');
    setPage(1);
  }

  async function handleToggleActive(person: PersonDto) {
    setFeedback(null);
    try {
      await updatePersonMutation.mutateAsync({
        id: person.id,
        input: { isActive: !person.isActive },
      });
      setFeedback({
        variant: 'success',
        message: person.isActive
          ? `${person.fullName} foi desativada.`
          : `${person.fullName} foi reativada.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível alterar o status do cadastro.'),
      });
    }
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-3xl">
            Pessoas
          </h1>
          <p className="text-sm text-muted">
            {pagination
              ? `${pagination.totalItems} ${pagination.totalItems === 1 ? 'pessoa encontrada' : 'pessoas encontradas'}`
              : 'Cadastro compartilhado de membros e voluntários'}
          </p>
        </div>

        <Button onClick={openCreateSheet}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova pessoa</span>
        </Button>
      </div>

      {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

      <Card>
        <CardContent className="flex flex-col gap-3 pt-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Buscar pessoas"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Buscar por nome, apelido ou e-mail..."
              className="pl-9"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="filter-affiliation" className="text-xs font-medium text-muted">
                Vínculo
              </label>
              <select
                id="filter-affiliation"
                value={affiliationFilter}
                onChange={(event) => {
                  setAffiliationFilter(event.target.value as AffiliationFilter);
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <option value={PersonAffiliation.CHURCH}>Da igreja</option>
                <option value={PersonAffiliation.VISITOR}>Visitantes</option>
                <option value="all">Todos</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="filter-status" className="text-xs font-medium text-muted">
                Status
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter);
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <option value="active">Ativas</option>
                <option value="inactive">Inativas</option>
                <option value="all">Todas</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="filter-gender" className="text-xs font-medium text-muted">
                Gênero
              </label>
              <select
                id="filter-gender"
                value={genderFilter}
                onChange={(event) => {
                  setGenderFilter(event.target.value as GenderFilter);
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <option value="all">Todos</option>
                <option value={PersonGender.MALE}>Masculino</option>
                <option value={PersonGender.FEMALE}>Feminino</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="filter-account" className="text-xs font-medium text-muted">
                Conta de acesso
              </label>
              <select
                id="filter-account"
                value={accountFilter}
                onChange={(event) => {
                  setAccountFilter(event.target.value as AccountFilter);
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <option value="all">Todas</option>
                <option value="linked">Com conta</option>
                <option value="unlinked">Sem conta</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {peopleQuery.isPending ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Carregando pessoas...
          </CardContent>
        </Card>
      ) : null}

      {peopleQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col gap-3 pt-5">
            <Alert variant="danger" title="Erro ao carregar pessoas">
              {getPeopleErrorMessage(
                peopleQuery.error,
                'Não foi possível carregar o diretório de pessoas.',
              )}
            </Alert>
            <div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void peopleQuery.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {peopleQuery.isSuccess && people.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm font-medium text-ink">Nenhuma pessoa encontrada</p>
            <p className="max-w-sm text-xs text-muted">
              {hasActiveFilters
                ? 'Tente ajustar os filtros ou a busca para ver outros cadastros.'
                : 'Cadastre a primeira pessoa da igreja para iniciar a equipe.'}
            </p>
            {hasActiveFilters ? (
              <Button variant="outline" size="sm" onClick={handleClearFilters}>
                Limpar filtros
              </Button>
            ) : (
              <Button size="sm" onClick={openCreateSheet}>
                Cadastrar primeira pessoa
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}

      {peopleQuery.isSuccess && people.length > 0 ? (
        <div className="flex flex-col gap-3">
          {people.map((person) => {
            const ageLabel = formatAgeLabel(person.birthDate);
            return (
              <Card key={person.id}>
                <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-ink">{person.fullName}</h2>
                      {person.displayName ? (
                        <span className="text-sm text-muted">({person.displayName})</span>
                      ) : null}
                      <Badge variant={person.isActive ? 'primary' : 'warning'}>
                        {person.isActive ? 'Ativa' : 'Inativa'}
                      </Badge>
                      {person.affiliation === PersonAffiliation.VISITOR ? (
                        <Badge variant="warning">Visitante</Badge>
                      ) : null}
                      {person.gender ? (
                        <Badge variant="outline">{formatGenderLabel(person.gender)}</Badge>
                      ) : null}
                      {ageLabel ? <Badge variant="secondary">{ageLabel}</Badge> : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      {person.birthDate ? (
                        <span className="inline-flex items-center gap-1">
                          <Cake className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{formatBirthDatePtBr(person.birthDate)}</span>
                        </span>
                      ) : null}
                      {person.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{person.email}</span>
                        </span>
                      ) : null}
                      {person.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{person.phone}</span>
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1">
                        {person.linkedUser ? (
                          <>
                            <Link2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            <span className="text-ink">Conta: {person.linkedUser.email}</span>
                          </>
                        ) : (
                          <>
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sem conta vinculada</span>
                          </>
                        )}
                      </span>
                    </div>

                    {person.notes ? (
                      <p className="rounded bg-surface-muted/60 px-2.5 py-1.5 text-xs text-muted">
                        {person.notes}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setGuardiansPerson(person)}>
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Família</span>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEditSheet(person)}>
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={updatePersonMutation.isPending}
                      onClick={() => {
                        void handleToggleActive(person);
                      }}
                    >
                      {person.isActive ? 'Desativar' : 'Reativar'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-2 pt-1">
          <p className="text-xs text-muted">
            Página {pagination.page} de {pagination.totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Anterior
            </Button>
            <Button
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

      <PersonFormSheet
        isOpen={sheetOpen}
        person={editingPerson}
        onClose={() => setSheetOpen(false)}
        onSaved={(message) => {
          setSheetOpen(false);
          setFeedback({ variant: 'success', message });
        }}
      />

      <PersonGuardiansSheet
        isOpen={guardiansPerson !== null}
        person={guardiansPerson}
        onClose={() => setGuardiansPerson(null)}
      />
    </AppShell>
  );
}
