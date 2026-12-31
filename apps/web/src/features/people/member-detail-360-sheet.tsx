import {
  ChurchRole,
  MinistryCode,
  PersonMembershipStatus,
  formatMinistryMembershipLabel,
  type KidsMinistryRole,
  type PersonDto,
  type WorshipMinistryRole,
} from '@comuniva/shared';
import {
  Cake,
  GitMerge,
  HandHeart,
  Home,
  Link2,
  Mail,
  MapPin,
  Phone,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { CHURCH_ROLE_LABELS, getUserInitials } from '@/features/auth/auth-helpers';
import { MinistryMembershipSheet } from '@/features/users/ministry-membership-sheet';
import {
  findMinistryRole,
  getUsersErrorMessage,
  isMinistryLeaderRole,
} from '@/features/users/users-helpers';
import {
  useMemberDetail360Query,
  useUpdatePersonMinistriesMutation,
} from './members-overview-hooks';
import {
  formatAgeLabel,
  formatBirthDatePtBr,
  formatFamilyMemberRoleLabel,
  formatGenderLabel,
  formatMaritalStatusLabel,
  formatMembershipStatusLabel,
  formatPersonRelationshipLabel,
  formatRelationshipLabel,
  getPeopleErrorMessage,
} from './people-helpers';

export interface MemberDetail360SheetProps {
  personId: string | null;
  onClose: () => void;
  onEdit: (person: PersonDto) => void;
  onManageFamily: (person: PersonDto) => void;
  onMerge?: (person: PersonDto) => void;
}

function formatFullAddress(person: PersonDto): string | null {
  const streetLine = [
    person.addressStreet,
    person.addressNumber ? `nº ${person.addressNumber}` : null,
    person.addressComplement,
  ]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(', ');

  const cityState = [person.addressCity, person.addressState].filter(Boolean).join('/');
  const zip = person.addressZipCode ? `CEP ${person.addressZipCode}` : null;

  const full = [streetLine, person.addressNeighborhood, cityState, zip]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' · ');

  return full.length > 0 ? full : null;
}

export function MemberDetail360Sheet({
  personId,
  onClose,
  onEdit,
  onManageFamily,
  onMerge,
}: MemberDetail360SheetProps) {
  const { role } = useAuth();
  const navigate = useNavigate();
  const isAdmin = role === ChurchRole.ADMIN;
  const detailQuery = useMemberDetail360Query(personId, personId !== null);
  const updateMinistriesMutation = useUpdatePersonMinistriesMutation();
  const [isMinistrySheetOpen, setIsMinistrySheetOpen] = useState(false);
  const [ministryError, setMinistryError] = useState<string | null>(null);
  const [ministrySuccess, setMinistrySuccess] = useState<string | null>(null);

  if (!personId) {
    return null;
  }

  const detail = detailQuery.data;
  const person = detail?.person;
  const accessEmail = person?.linkedUser?.email ?? detail?.accountAccess?.email ?? null;
  const ageLabel = person ? formatAgeLabel(person.birthDate) : null;
  const formattedAddress = person ? formatFullAddress(person) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-detail-360-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {person ? (
              person.linkedUser?.avatarUrl ? (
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
              )
            ) : null}
            <div className="min-w-0">
              <h2 id="member-detail-360-title" className="text-lg font-semibold text-ink">
                {person ? person.fullName : 'Ficha 360º'}
              </h2>
              {person?.displayName ? (
                <p className="text-sm text-muted">{person.displayName}</p>
              ) : null}
              {person ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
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
                  {ageLabel ? <Badge variant="secondary">{ageLabel}</Badge> : null}
                  {person.isBaptized === true ? <Badge variant="success">Batizado(a)</Badge> : null}
                </div>
              ) : null}
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Fechar ficha 360º"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {detailQuery.isPending ? (
          <p className="py-8 text-center text-sm text-muted">Carregando ficha completa...</p>
        ) : null}

        {detailQuery.isError ? (
          <Alert variant="danger" title="Erro ao carregar ficha">
            {getPeopleErrorMessage(
              detailQuery.error,
              'Não foi possível carregar os dados desta pessoa.',
            )}
          </Alert>
        ) : null}

        {detail && person ? (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  onEdit(person);
                }}
              >
                Editar cadastro
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  onManageFamily(person);
                }}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Gerenciar família</span>
              </Button>
              {isAdmin && onMerge ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onMerge(person);
                  }}
                >
                  <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mesclar cadastro</span>
                </Button>
              ) : null}
              {isAdmin && accessEmail ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate(`/users?search=${encodeURIComponent(accessEmail)}`);
                  }}
                >
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gerenciar acesso</span>
                </Button>
              ) : isAdmin && person.email ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate(
                      `/users?action=pre-register&name=${encodeURIComponent(person.fullName)}&email=${encodeURIComponent(person.email!)}`,
                    );
                  }}
                >
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Liberar acesso</span>
                </Button>
              ) : null}
            </div>

            <section className="space-y-2 rounded-lg border border-border p-4">
              <h3 className="text-sm font-semibold text-ink">Dados pessoais e marcos</h3>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">Gênero</dt>
                  <dd className="text-ink">{formatGenderLabel(person.gender)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Estado civil</dt>
                  <dd className="text-ink">{formatMaritalStatusLabel(person.maritalStatus)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Nascimento</dt>
                  <dd className="inline-flex items-center gap-1.5 text-ink">
                    <Cake className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    <span>
                      {person.birthDate
                        ? `${formatBirthDatePtBr(person.birthDate)}${ageLabel ? ` (${ageLabel})` : ''}`
                        : 'Não informado'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Batismo</dt>
                  <dd className="text-ink">
                    {person.isBaptized === true
                      ? person.baptismDate
                        ? `Sim · ${formatBirthDatePtBr(person.baptismDate)}`
                        : 'Sim'
                      : person.isBaptized === false
                        ? 'Não'
                        : 'Não informado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Entrada na igreja</dt>
                  <dd className="text-ink">
                    {person.joinedChurchAt
                      ? formatBirthDatePtBr(person.joinedChurchAt)
                      : 'Não informada'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Conta de acesso</dt>
                  <dd className="flex flex-wrap items-center gap-1.5 text-ink">
                    <Link2 className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    <span>{accessEmail ?? 'Sem conta vinculada'}</span>
                    {detail.accountAccess ? (
                      <>
                        <Badge
                          variant={
                            detail.accountAccess.role === ChurchRole.ADMIN ? 'primary' : 'secondary'
                          }
                        >
                          {CHURCH_ROLE_LABELS[detail.accountAccess.role]}
                        </Badge>
                        {!detail.accountAccess.isActive ? (
                          <Badge variant="danger">Desativado</Badge>
                        ) : !detail.accountAccess.hasLoggedIn ? (
                          <Badge variant="warning">Aguardando 1º acesso</Badge>
                        ) : null}
                      </>
                    ) : null}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="space-y-2 rounded-lg border border-border p-4">
              <h3 className="text-sm font-semibold text-ink">Contato, endereço e emergência</h3>
              <div className="space-y-2 text-sm">
                <p className="inline-flex items-center gap-2 text-ink">
                  <Phone className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{person.phone ?? 'Telefone não informado'}</span>
                </p>
                <p className="flex items-center gap-2 text-ink">
                  <Mail className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{person.email ?? 'E-mail não informado'}</span>
                </p>
                <p className="flex items-start gap-2 text-ink">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  <span>{formattedAddress ?? 'Endereço não informado'}</span>
                </p>
                <p className="flex items-start gap-2 text-ink">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <span>
                    {person.emergencyContactName || person.emergencyContactPhone
                      ? `Emergência: ${[person.emergencyContactName, person.emergencyContactPhone]
                          .filter(Boolean)
                          .join(' · ')}`
                      : 'Contato de emergência não informado'}
                  </span>
                </p>
                {person.notes ? (
                  <p className="rounded bg-surface-muted/60 px-3 py-2 text-xs text-muted">
                    {person.notes}
                  </p>
                ) : null}
              </div>
            </section>

            <section className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Home className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Família e responsáveis</span>
              </div>

              {detail.family ? (
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-ink">{detail.family.name}</p>
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {detail.family.members.map((member) => (
                      <li
                        key={member.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <span className="text-ink">{member.person.fullName}</span>
                        <Badge variant="outline">{formatFamilyMemberRoleLabel(member.role)}</Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-xs text-muted">Não vinculada a um núcleo familiar.</p>
              )}

              {detail.guardians.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Responsáveis autorizados</span>
                  </p>
                  <ul className="space-y-1 text-sm">
                    {detail.guardians.map((link) => (
                      <li key={link.id} className="text-ink">
                        {link.guardian.fullName} · {formatRelationshipLabel(link.relationship)}
                        {link.canPickup ? ' (pode retirar)' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {detail.dependents.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted">Dependentes</p>
                  <ul className="space-y-1 text-sm">
                    {detail.dependents.map((link) => (
                      <li key={link.id} className="text-ink">
                        {link.dependent.fullName} · {formatRelationshipLabel(link.relationship)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {detail.relationships.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted">
                    Parentescos (mesma casa ou outros lares)
                  </p>
                  <ul className="space-y-1 text-sm">
                    {detail.relationships.map((rel) => (
                      <li key={rel.id} className="flex flex-wrap items-center gap-2 text-ink">
                        <span>{rel.relatedPerson.fullName}</span>
                        <Badge variant="outline">
                          {formatPersonRelationshipLabel(rel.relation, rel.relatedPerson.gender)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <section className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <HandHeart className="h-4 w-4 text-success" aria-hidden="true" />
                  <span>Ministérios em que serve</span>
                </div>
                {isAdmin && person.isActive ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMinistryError(null);
                      setMinistrySuccess(null);
                      setIsMinistrySheetOpen(true);
                    }}
                  >
                    Gerenciar ministérios
                  </Button>
                ) : null}
              </div>

              {ministrySuccess ? <Alert variant="success">{ministrySuccess}</Alert> : null}

              {detail.ministries.length === 0 ? (
                <p className="text-xs text-muted">Não serve em nenhum ministério ativo.</p>
              ) : (
                <div className="space-y-2">
                  {detail.ministries.map((membership) => (
                    <div
                      key={`${membership.ministry}-${membership.role}`}
                      className="rounded-md border border-border p-3"
                    >
                      <Badge
                        variant={isMinistryLeaderRole(membership.role) ? 'warning' : 'success'}
                      >
                        {formatMinistryMembershipLabel(membership)}
                      </Badge>
                      {membership.skills.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {membership.skills.map((skill) => (
                            <Badge key={skill} variant="outline">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : null}
      </div>

      {detail && person ? (
        <MinistryMembershipSheet
          open={isMinistrySheetOpen}
          subjectName={person.fullName}
          subjectSubtitle={accessEmail ?? 'Sem conta vinculada'}
          initialWorshipRole={
            findMinistryRole(detail.ministries, MinistryCode.WORSHIP) as WorshipMinistryRole | null
          }
          initialKidsRole={
            findMinistryRole(detail.ministries, MinistryCode.KIDS) as KidsMinistryRole | null
          }
          isSubmitting={updateMinistriesMutation.isPending}
          errorMessage={ministryError}
          onClose={() => {
            setIsMinistrySheetOpen(false);
            setMinistryError(null);
          }}
          onSave={(value) => {
            setMinistryError(null);
            setMinistrySuccess(null);
            void updateMinistriesMutation
              .mutateAsync({ personId: person.id, input: value })
              .then(() => {
                setIsMinistrySheetOpen(false);
                setMinistrySuccess('Participação em ministérios atualizada.');
              })
              .catch((error) => {
                setMinistryError(
                  getUsersErrorMessage(error, 'Não foi possível atualizar os ministérios.'),
                );
              });
          }}
        />
      ) : null}
    </div>
  );
}
