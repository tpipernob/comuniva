import {
  APP_BRAND,
  MEMBERS_EXPORT_MAX_ITEMS,
  MinistryFilter,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
  buildMembersCsv,
  formatBirthdaysForWhatsApp,
  formatMembersListForWhatsApp,
  formatMinistryMembershipLabel,
  type MembersExportQuery,
  type PersonDto,
} from '@comuniva/shared';
import {
  Cake,
  Copy,
  Download,
  Eye,
  GitMerge,
  Home,
  Link2,
  Mail,
  Phone,
  Plus,
  Search,
  UserX,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { getUserInitials } from '@/features/auth/auth-helpers';
import { FamiliesTab } from './families-tab';
import { MemberDetail360Sheet } from './member-detail-360-sheet';
import {
  useExportMembersOverviewMutation,
  useMembersOverviewPeopleQuery,
  useMembersSummaryQuery,
} from './members-overview-hooks';
import { MembersSummaryBar } from './members-summary-bar';
import {
  MONTH_LABELS,
  PERSON_MARITAL_STATUS_LABELS,
  canManagePeople,
  formatAgeLabel,
  formatBirthDatePtBr,
  formatGenderLabel,
  formatMembershipStatusLabel,
  formatRelationshipLabel,
  getPeopleErrorMessage,
  getTodayIsoLocal,
} from './people-helpers';
import {
  useApproveDependentLinkRequestByAdminMutation,
  usePendingDependentLinkRequestsQuery,
  useRejectDependentLinkRequestByAdminMutation,
  useUpdatePersonMutation,
} from './people-hooks';
import { PersonFamilySheet } from './person-family-sheet';
import { PersonFormSheet } from './person-form-sheet';
import { PersonMergeSheet } from './person-merge-sheet';

type PeopleTab = 'people' | 'families';
type StatusFilter = 'active' | 'inactive' | 'all';
type GenderFilter = 'all' | PersonGender;
type AccountFilter = 'all' | 'linked' | 'unlinked';
type AffiliationFilter = 'all' | PersonAffiliation;
type MembershipFilter = 'all' | PersonMembershipStatus;
type MaritalFilter = 'all' | PersonMaritalStatus;
type BaptizedFilter = 'all' | 'yes' | 'no';
type FamilyFilter = 'all' | 'with' | 'without';
type MinistrySelectFilter = 'all' | MinistryFilter;

const PAGE_SIZE = 20;

const MINISTRY_FILTER_LABELS: Record<MinistryFilter, string> = {
  [MinistryFilter.WORSHIP]: 'Louvor',
  [MinistryFilter.KIDS]: 'Infantil',
  [MinistryFilter.ANY]: 'Com ministério',
  [MinistryFilter.NONE]: 'Sem ministério',
};

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function PeoplePage() {
  const { role } = useAuth();
  const isAllowed = canManagePeople(role);

  const [activeTab, setActiveTab] = useState<PeopleTab>('people');
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [affiliationFilter, setAffiliationFilter] = useState<AffiliationFilter>(
    PersonAffiliation.CHURCH,
  );
  const [membershipFilter, setMembershipFilter] = useState<MembershipFilter>('all');
  const [maritalFilter, setMaritalFilter] = useState<MaritalFilter>('all');
  const [baptizedFilter, setBaptizedFilter] = useState<BaptizedFilter>('all');
  const [birthMonthFilter, setBirthMonthFilter] = useState<string>('all');
  const [familyFilter, setFamilyFilter] = useState<FamilyFilter>('all');
  const [ministryFilter, setMinistryFilter] = useState<MinistrySelectFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonDto | null>(null);
  const [familySheetPerson, setFamilySheetPerson] = useState<PersonDto | null>(null);
  const [mergeSheetPerson, setMergeSheetPerson] = useState<PersonDto | null>(null);
  const [detailPersonId, setDetailPersonId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'danger';
    message: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filterParams: Partial<MembersExportQuery> = {
    ...(debouncedSearch.length > 0 ? { search: debouncedSearch } : {}),
    ...(membershipFilter !== 'all'
      ? { membershipStatus: membershipFilter }
      : affiliationFilter !== 'all'
        ? { affiliation: affiliationFilter }
        : {}),
    ...(maritalFilter !== 'all' ? { maritalStatus: maritalFilter } : {}),
    ...(baptizedFilter === 'yes'
      ? { isBaptized: true }
      : baptizedFilter === 'no'
        ? { isBaptized: false }
        : {}),
    ...(birthMonthFilter !== 'all' ? { birthMonth: Number(birthMonthFilter) } : {}),
    ...(familyFilter === 'with'
      ? { hasFamily: true }
      : familyFilter === 'without'
        ? { hasFamily: false }
        : {}),
    ...(ministryFilter !== 'all' ? { ministry: ministryFilter } : {}),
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

  const queryParams = {
    page,
    pageSize: PAGE_SIZE,
    ...filterParams,
  };

  const summaryQuery = useMembersSummaryQuery(undefined, isAllowed && activeTab === 'people');
  const peopleQuery = useMembersOverviewPeopleQuery(
    queryParams,
    isAllowed && activeTab === 'people',
  );
  const updatePersonMutation = useUpdatePersonMutation();
  const exportMutation = useExportMembersOverviewMutation();
  const pendingLinkRequestsQuery = usePendingDependentLinkRequestsQuery(isAllowed);
  const approveLinkRequestMutation = useApproveDependentLinkRequestByAdminMutation();
  const rejectLinkRequestMutation = useRejectDependentLinkRequestByAdminMutation();

  if (!isAllowed) {
    return <Navigate to="/profile" replace />;
  }

  const people = peopleQuery.data?.data ?? [];
  const pagination = peopleQuery.data?.pagination;
  const hasActiveFilters =
    debouncedSearch.length > 0 ||
    affiliationFilter !== PersonAffiliation.CHURCH ||
    membershipFilter !== 'all' ||
    maritalFilter !== 'all' ||
    baptizedFilter !== 'all' ||
    birthMonthFilter !== 'all' ||
    familyFilter !== 'all' ||
    ministryFilter !== 'all' ||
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
    setMembershipFilter('all');
    setMaritalFilter('all');
    setBaptizedFilter('all');
    setBirthMonthFilter('all');
    setFamilyFilter('all');
    setMinistryFilter('all');
    setStatusFilter('active');
    setGenderFilter('all');
    setAccountFilter('all');
    setPage(1);
  }

  function handleToggleBirthdaysFilter(month: number) {
    setBirthMonthFilter((prev) => (prev === String(month) ? 'all' : String(month)));
    setPage(1);
  }

  function buildWhatsAppTitle(): string {
    if (ministryFilter !== 'all') {
      return `Pessoas — ${MINISTRY_FILTER_LABELS[ministryFilter]}`;
    }
    if (membershipFilter === PersonMembershipStatus.MEMBER) {
      return 'Membros da igreja';
    }
    if (membershipFilter === PersonMembershipStatus.ATTENDEE) {
      return 'Congregados';
    }
    if (membershipFilter === PersonMembershipStatus.VISITOR) {
      return 'Visitantes';
    }
    return 'Lista de pessoas';
  }

  async function handleExportCsv() {
    setFeedback(null);
    try {
      const result = await exportMutation.mutateAsync(filterParams);
      const csv = buildMembersCsv(result.data);
      triggerCsvDownload(csv, `pessoas-${APP_BRAND.slug}-${getTodayIsoLocal()}.csv`);
      if (result.truncated) {
        setFeedback({
          variant: 'warning',
          message: `CSV exportado com os primeiros ${MEMBERS_EXPORT_MAX_ITEMS} de ${result.totalItems} registros. Refine os filtros para exportar o restante.`,
        });
      } else {
        setFeedback({
          variant: 'success',
          message: `CSV exportado com ${result.data.length} ${result.data.length === 1 ? 'registro' : 'registros'}.`,
        });
      }
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível exportar o CSV.'),
      });
    }
  }

  async function handleCopyWhatsApp() {
    setFeedback(null);
    try {
      const result = await exportMutation.mutateAsync(filterParams);
      const text =
        birthMonthFilter !== 'all'
          ? formatBirthdaysForWhatsApp(result.data, Number(birthMonthFilter))
          : formatMembersListForWhatsApp(result.data, buildWhatsAppTitle());

      if (!navigator.clipboard?.writeText) {
        setFeedback({
          variant: 'danger',
          message: 'Área de transferência indisponível neste navegador.',
        });
        return;
      }

      await navigator.clipboard.writeText(text);
      if (result.truncated) {
        setFeedback({
          variant: 'warning',
          message: `Lista copiada com os primeiros ${MEMBERS_EXPORT_MAX_ITEMS} de ${result.totalItems} registros. Refine os filtros para copiar todos.`,
        });
      } else {
        setFeedback({
          variant: 'success',
          message: 'Lista copiada para o WhatsApp.',
        });
      }
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getPeopleErrorMessage(error, 'Não foi possível copiar a lista para o WhatsApp.'),
      });
    }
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

        {activeTab === 'people' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={exportMutation.isPending}
              onClick={() => {
                void handleExportCsv();
              }}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Exportar CSV</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={exportMutation.isPending}
              onClick={() => {
                void handleCopyWhatsApp();
              }}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copiar WhatsApp</span>
            </Button>
            <Button onClick={openCreateSheet}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nova pessoa</span>
            </Button>
          </div>
        ) : null}
      </div>

      {(pendingLinkRequestsQuery.data?.data.length ?? 0) > 0 ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="space-y-3 pt-4">
            <p className="text-sm font-semibold text-ink">
              Solicitações pendentes de vínculo familiar
            </p>
            <div className="space-y-2">
              {(pendingLinkRequestsQuery.data?.data ?? []).map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm">
                    <p className="font-medium text-ink">
                      {req.requesterFullName} informou ser responsável por {req.dependentFullName}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{formatRelationshipLabel(req.relationship)}</span>
                      {!req.hasAccountGuardian ? (
                        <Badge variant="warning">Sem responsável com conta</Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      disabled={approveLinkRequestMutation.isPending}
                      onClick={() => {
                        void approveLinkRequestMutation
                          .mutateAsync(req.id)
                          .then(() =>
                            setFeedback({
                              variant: 'success',
                              message: `Vínculo aprovado para ${req.requesterFullName}.`,
                            }),
                          )
                          .catch((err) =>
                            setFeedback({
                              variant: 'danger',
                              message: getPeopleErrorMessage(
                                err,
                                'Não foi possível aprovar a solicitação.',
                              ),
                            }),
                          );
                      }}
                    >
                      Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={rejectLinkRequestMutation.isPending}
                      onClick={() => {
                        void rejectLinkRequestMutation.mutateAsync(req.id).then(() =>
                          setFeedback({
                            variant: 'success',
                            message: 'Solicitação recusada.',
                          }),
                        );
                      }}
                    >
                      Recusar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex gap-1 rounded-lg border border-border bg-surface-muted/50 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('people')}
          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
            activeTab === 'people' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          Pessoas
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('families')}
          className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
            activeTab === 'families' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          Famílias
        </button>
      </div>

      {activeTab === 'families' ? (
        <FamiliesTab />
      ) : (
        <>
          <MembersSummaryBar
            summary={summaryQuery.data}
            isPending={summaryQuery.isPending}
            isError={summaryQuery.isError}
            activeBirthMonth={birthMonthFilter}
            onToggleBirthdaysFilter={handleToggleBirthdaysFilter}
          />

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
                  placeholder="Buscar por nome, apelido, e-mail ou telefone..."
                  className="pl-9"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="filter-affiliation" className="text-xs font-medium text-muted">
                    Situação
                  </label>
                  <select
                    id="filter-affiliation"
                    value={membershipFilter !== 'all' ? membershipFilter : affiliationFilter}
                    onChange={(event) => {
                      const val = event.target.value;
                      if (
                        val === PersonMembershipStatus.MEMBER ||
                        val === PersonMembershipStatus.ATTENDEE ||
                        val === PersonMembershipStatus.VISITOR
                      ) {
                        setMembershipFilter(val);
                        setAffiliationFilter('all');
                      } else {
                        setMembershipFilter('all');
                        setAffiliationFilter(val as AffiliationFilter);
                      }
                      setPage(1);
                    }}
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <option value={PersonAffiliation.CHURCH}>Da igreja</option>
                    <option value={PersonMembershipStatus.MEMBER}>Membros</option>
                    <option value={PersonMembershipStatus.ATTENDEE}>Congregados</option>
                    <option value={PersonMembershipStatus.VISITOR}>Visitantes</option>
                    <option value="all">Todos</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="filter-ministry" className="text-xs font-medium text-muted">
                    Ministério
                  </label>
                  <select
                    id="filter-ministry"
                    value={ministryFilter}
                    onChange={(event) => {
                      setMinistryFilter(event.target.value as MinistrySelectFilter);
                      setPage(1);
                    }}
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <option value="all">Todos</option>
                    <option value={MinistryFilter.WORSHIP}>Louvor</option>
                    <option value={MinistryFilter.KIDS}>Infantil</option>
                    <option value={MinistryFilter.ANY}>Com ministério</option>
                    <option value={MinistryFilter.NONE}>Sem ministério</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="filter-marital-status" className="text-xs font-medium text-muted">
                    Estado civil
                  </label>
                  <select
                    id="filter-marital-status"
                    value={maritalFilter}
                    onChange={(event) => {
                      setMaritalFilter(event.target.value as MaritalFilter);
                      setPage(1);
                    }}
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <option value="all">Todos</option>
                    {Object.values(PersonMaritalStatus).map((status) => (
                      <option key={status} value={status}>
                        {PERSON_MARITAL_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="filter-baptized" className="text-xs font-medium text-muted">
                    Batismo
                  </label>
                  <select
                    id="filter-baptized"
                    value={baptizedFilter}
                    onChange={(event) => {
                      setBaptizedFilter(event.target.value as BaptizedFilter);
                      setPage(1);
                    }}
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <option value="all">Todos</option>
                    <option value="yes">Batizados</option>
                    <option value="no">Não batizados</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="filter-birth-month" className="text-xs font-medium text-muted">
                    Aniversariantes
                  </label>
                  <select
                    id="filter-birth-month"
                    value={birthMonthFilter}
                    onChange={(event) => {
                      setBirthMonthFilter(event.target.value);
                      setPage(1);
                    }}
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <option value="all">Todos os meses</option>
                    {MONTH_LABELS.map((month) => (
                      <option key={month.value} value={String(month.value)}>
                        {month.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="filter-family" className="text-xs font-medium text-muted">
                    Família
                  </label>
                  <select
                    id="filter-family"
                    value={familyFilter}
                    onChange={(event) => {
                      setFamilyFilter(event.target.value as FamilyFilter);
                      setPage(1);
                    }}
                    className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <option value="all">Todas</option>
                    <option value="with">Com família</option>
                    <option value="without">Sem família</option>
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
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {person.linkedUser?.avatarUrl ? (
                          <img
                            src={person.linkedUser.avatarUrl}
                            alt={`Foto de ${person.fullName}`}
                            width={40}
                            height={40}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded-full border border-border object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary"
                          >
                            {getUserInitials(person.fullName)}
                          </span>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-ink">{person.fullName}</h2>
                          {person.displayName ? (
                            <span className="text-sm text-muted">({person.displayName})</span>
                          ) : null}
                          <Badge variant={person.isActive ? 'primary' : 'warning'}>
                            {person.isActive ? 'Ativa' : 'Inativa'}
                          </Badge>
                          <Badge
                            variant={
                              person.membershipStatus === PersonMembershipStatus.VISITOR
                                ? 'warning'
                                : person.membershipStatus === PersonMembershipStatus.MEMBER
                                  ? 'primary'
                                  : 'secondary'
                            }
                          >
                            {formatMembershipStatusLabel(person.membershipStatus)}
                          </Badge>
                          {person.gender ? (
                            <Badge variant="outline">{formatGenderLabel(person.gender)}</Badge>
                          ) : null}
                          {ageLabel ? <Badge variant="secondary">{ageLabel}</Badge> : null}
                          {person.family ? (
                            <Badge variant="outline">
                              <Home className="mr-1 h-3 w-3" aria-hidden="true" />
                              {person.family.name}
                            </Badge>
                          ) : null}
                          {person.ministries.map((membership) => (
                            <Badge key={`${person.id}-${membership.ministry}`} variant="success">
                              {formatMinistryMembershipLabel(membership)}
                            </Badge>
                          ))}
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
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDetailPersonId(person.id)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ver ficha</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setFamilySheetPerson(person)}
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Família</span>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openEditSheet(person)}>
                          Editar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setMergeSheetPerson(person)}
                        >
                          <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mesclar</span>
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

          <PersonFamilySheet
            person={familySheetPerson}
            onClose={() => setFamilySheetPerson(null)}
          />

          <MemberDetail360Sheet
            personId={detailPersonId}
            onClose={() => setDetailPersonId(null)}
            onEdit={(person) => openEditSheet(person)}
            onManageFamily={(person) => setFamilySheetPerson(person)}
            onMerge={(person) => setMergeSheetPerson(person)}
          />

          <PersonMergeSheet
            person={mergeSheetPerson}
            onClose={() => setMergeSheetPerson(null)}
            onMerged={(message) => {
              setMergeSheetPerson(null);
              setFeedback({ variant: 'success', message });
            }}
          />
        </>
      )}
    </AppShell>
  );
}
