import {
  CreatePersonSchema,
  PersonAffiliation,
  PersonGender,
  PersonMaritalStatus,
  PersonMembershipStatus,
  UpdatePersonSchema,
  type BrazilianState,
  type LinkableUserDto,
  type PersonDto,
  type UpdatePersonInput,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CHURCH_ROLE_LABELS } from '@/features/auth/auth-helpers';
import { AddressFieldsSection, type AddressFormValue } from './address-fields-section';
import {
  PERSON_MARITAL_STATUS_LABELS,
  PERSON_MEMBERSHIP_STATUS_LABELS,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useCreatePersonMutation,
  useLinkableUsersQuery,
  useUpdatePersonMutation,
} from './people-hooks';

export interface PersonFormSheetProps {
  isOpen: boolean;
  person: PersonDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface InnerPersonFormProps {
  person: PersonDto | null;
  linkableUsers: LinkableUserDto[];
  isLoadingUsers: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerPersonForm({
  person,
  linkableUsers,
  isLoadingUsers,
  onClose,
  onSaved,
}: InnerPersonFormProps) {
  const isEditing = person !== null;
  const createMutation = useCreatePersonMutation();
  const updateMutation = useUpdatePersonMutation();

  const [fullName, setFullName] = useState(person?.fullName ?? '');
  const [displayName, setDisplayName] = useState(person?.displayName ?? '');
  const [gender, setGender] = useState<'' | PersonGender>(person?.gender ?? '');
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? '');
  const [affiliation, setAffiliation] = useState<PersonAffiliation>(
    person?.affiliation ?? PersonAffiliation.CHURCH,
  );
  const [membershipStatus, setMembershipStatus] = useState<PersonMembershipStatus>(
    person?.membershipStatus ??
      (person?.affiliation === PersonAffiliation.VISITOR
        ? PersonMembershipStatus.VISITOR
        : PersonMembershipStatus.ATTENDEE),
  );
  const [maritalStatus, setMaritalStatus] = useState<'' | PersonMaritalStatus>(
    person?.maritalStatus ?? '',
  );
  const [isBaptized, setIsBaptized] = useState<'unknown' | 'yes' | 'no'>(
    person?.isBaptized === true ? 'yes' : person?.isBaptized === false ? 'no' : 'unknown',
  );
  const [baptismDate, setBaptismDate] = useState(person?.baptismDate ?? '');
  const [joinedChurchAt, setJoinedChurchAt] = useState(person?.joinedChurchAt ?? '');
  const [address, setAddress] = useState<AddressFormValue>({
    addressZipCode: person?.addressZipCode ?? '',
    addressStreet: person?.addressStreet ?? '',
    addressNumber: person?.addressNumber ?? '',
    addressComplement: person?.addressComplement ?? '',
    addressNeighborhood: person?.addressNeighborhood ?? '',
    addressCity: person?.addressCity ?? '',
    addressState: (person?.addressState ?? '') as '' | BrazilianState,
  });
  const [emergencyContactName, setEmergencyContactName] = useState(
    person?.emergencyContactName ?? '',
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    person?.emergencyContactPhone ?? '',
  );
  const [email, setEmail] = useState(person?.email ?? '');
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [userId, setUserId] = useState(person?.userId ?? '');
  const [notes, setNotes] = useState(person?.notes ?? '');
  const [isActive, setIsActive] = useState(person?.isActive ?? true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const userOptions: Array<{ id: string; label: string }> = linkableUsers.map((account) => ({
    id: account.id,
    label: `${account.name} (${account.email}) — ${CHURCH_ROLE_LABELS[account.role]}`,
  }));

  if (person?.linkedUser && !userOptions.some((option) => option.id === person.linkedUser?.id)) {
    userOptions.unshift({
      id: person.linkedUser.id,
      label: `${person.linkedUser.name} (${person.linkedUser.email})`,
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedIsBaptized = isBaptized === 'yes' ? true : isBaptized === 'no' ? false : null;
    const normalizedBaptismDate = isBaptized === 'no' ? null : baptismDate || null;

    if (!isEditing) {
      const parsed = CreatePersonSchema.safeParse({
        fullName,
        displayName,
        gender: gender || null,
        birthDate: birthDate || null,
        affiliation,
        membershipStatus,
        maritalStatus: maritalStatus || null,
        isBaptized: normalizedIsBaptized,
        baptismDate: normalizedBaptismDate,
        joinedChurchAt: joinedChurchAt || null,
        addressZipCode: address.addressZipCode || null,
        addressStreet: address.addressStreet || null,
        addressNumber: address.addressNumber || null,
        addressComplement: address.addressComplement || null,
        addressNeighborhood: address.addressNeighborhood || null,
        addressCity: address.addressCity || null,
        addressState: address.addressState || null,
        emergencyContactName: emergencyContactName || null,
        emergencyContactPhone: emergencyContactPhone || null,
        email,
        phone,
        notes,
        userId: userId.trim().length > 0 ? userId : undefined,
      });

      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
        return;
      }

      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Pessoa cadastrada com sucesso.');
      } catch (error) {
        setErrorMessage(
          getPeopleErrorMessage(error, 'Não foi possível cadastrar a pessoa. Tente novamente.'),
        );
      }
      return;
    }

    const originalUserId = person.userId ?? '';
    let nextUserId: string | null | undefined;
    if (userId !== originalUserId) {
      nextUserId = userId.trim().length > 0 ? userId : null;
    }

    const rawUpdate: UpdatePersonInput = {
      fullName,
      displayName,
      gender: gender || null,
      birthDate: birthDate || null,
      affiliation,
      membershipStatus,
      maritalStatus: maritalStatus || null,
      isBaptized: normalizedIsBaptized,
      baptismDate: normalizedBaptismDate,
      joinedChurchAt: joinedChurchAt || null,
      addressZipCode: address.addressZipCode || null,
      addressStreet: address.addressStreet || null,
      addressNumber: address.addressNumber || null,
      addressComplement: address.addressComplement || null,
      addressNeighborhood: address.addressNeighborhood || null,
      addressCity: address.addressCity || null,
      addressState: address.addressState || null,
      emergencyContactName: emergencyContactName || null,
      emergencyContactPhone: emergencyContactPhone || null,
      email,
      phone,
      notes,
      isActive,
      ...(nextUserId !== undefined ? { userId: nextUserId } : {}),
    };

    const parsed = UpdatePersonSchema.safeParse(rawUpdate);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: person.id, input: parsed.data });
      onSaved('Cadastro atualizado com sucesso.');
    } catch (error) {
      setErrorMessage(
        getPeopleErrorMessage(error, 'Não foi possível atualizar o cadastro. Tente novamente.'),
      );
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="person-full-name" className="text-sm font-medium text-ink">
          Nome completo
        </label>
        <Input
          id="person-full-name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="Ex.: João Pedro Silva"
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="person-display-name" className="text-sm font-medium text-ink">
            Apelido (nome nas escalas)
          </label>
          <Input
            id="person-display-name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Ex.: JP"
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="person-gender" className="text-sm font-medium text-ink">
            Gênero
          </label>
          <select
            id="person-gender"
            value={gender}
            onChange={(event) => setGender(event.target.value as '' | PersonGender)}
            disabled={isSubmitting}
            className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">Não informado</option>
            <option value={PersonGender.MALE}>Masculino</option>
            <option value={PersonGender.FEMALE}>Feminino</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="person-birth-date" className="text-sm font-medium text-ink">
            Data de nascimento
          </label>
          <Input
            id="person-birth-date"
            type="date"
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="person-affiliation" className="text-sm font-medium text-ink">
            Situação na igreja
          </label>
          <select
            id="person-affiliation"
            value={membershipStatus}
            onChange={(event) => {
              const nextStatus = event.target.value as PersonMembershipStatus;
              setMembershipStatus(nextStatus);
              setAffiliation(
                nextStatus === PersonMembershipStatus.VISITOR
                  ? PersonAffiliation.VISITOR
                  : PersonAffiliation.CHURCH,
              );
            }}
            disabled={isSubmitting}
            className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {Object.values(PersonMembershipStatus).map((status) => (
              <option key={status} value={status}>
                {PERSON_MEMBERSHIP_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3.5">
        <p className="text-sm font-medium text-ink">Membresia & Marcos</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="person-marital-status" className="text-sm font-medium text-ink">
              Estado civil
            </label>
            <select
              id="person-marital-status"
              value={maritalStatus}
              onChange={(event) => setMaritalStatus(event.target.value as '' | PersonMaritalStatus)}
              disabled={isSubmitting}
              className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Não informado</option>
              {Object.values(PersonMaritalStatus).map((status) => (
                <option key={status} value={status}>
                  {PERSON_MARITAL_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="person-joined-church-at" className="text-sm font-medium text-ink">
              Data de entrada
            </label>
            <Input
              id="person-joined-church-at"
              type="date"
              value={joinedChurchAt}
              onChange={(event) => setJoinedChurchAt(event.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="person-is-baptized" className="text-sm font-medium text-ink">
              Batismo
            </label>
            <select
              id="person-is-baptized"
              value={isBaptized}
              onChange={(event) => {
                const next = event.target.value as 'unknown' | 'yes' | 'no';
                setIsBaptized(next);
                if (next === 'no') {
                  setBaptismDate('');
                }
              }}
              disabled={isSubmitting}
              className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="unknown">Não informado</option>
              <option value="yes">Batizado(a)</option>
              <option value="no">Não batizado(a)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="person-baptism-date" className="text-sm font-medium text-ink">
              Data de batismo
            </label>
            <Input
              id="person-baptism-date"
              type="date"
              value={baptismDate}
              onChange={(event) => {
                setBaptismDate(event.target.value);
                if (event.target.value) {
                  setIsBaptized('yes');
                }
              }}
              disabled={isSubmitting || isBaptized === 'no'}
            />
          </div>
        </div>
      </div>

      <AddressFieldsSection
        idPrefix="person"
        value={address}
        disabled={isSubmitting}
        onChange={setAddress}
      />

      <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3.5">
        <p className="text-sm font-medium text-ink">Contato de emergência</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="person-emergency-name" className="text-sm font-medium text-ink">
              Nome
            </label>
            <Input
              id="person-emergency-name"
              value={emergencyContactName}
              onChange={(event) => setEmergencyContactName(event.target.value)}
              placeholder="Ex.: Maria Silva"
              disabled={isSubmitting}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="person-emergency-phone" className="text-sm font-medium text-ink">
              Telefone
            </label>
            <Input
              id="person-emergency-phone"
              type="tel"
              value={emergencyContactPhone}
              onChange={(event) => setEmergencyContactPhone(event.target.value)}
              placeholder="(11) 99999-0000"
              disabled={isSubmitting}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="person-email" className="text-sm font-medium text-ink">
            E-mail
          </label>
          <Input
            id="person-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nome@gmail.com"
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="person-phone" className="text-sm font-medium text-ink">
            Telefone / WhatsApp
          </label>
          <Input
            id="person-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="(11) 99999-0000"
            disabled={isSubmitting}
          />
        </div>
      </div>

      <p className="-mt-2 text-xs text-muted">
        Se já existir (ou for criada depois) uma conta com o mesmo e-mail, o vínculo ocorre
        automaticamente.
      </p>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="person-user-id" className="text-sm font-medium text-ink">
          Conta vinculada
        </label>
        <select
          id="person-user-id"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
          disabled={isSubmitting || isLoadingUsers}
          className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="">
            {isEditing
              ? 'Sem conta vinculada'
              : 'Vincular automaticamente pelo e-mail (ou sem conta)'}
          </option>
          {userOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="person-notes" className="text-sm font-medium text-ink">
          Observações internas (liderança)
        </label>
        <textarea
          id="person-notes"
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Anotações visíveis apenas para líderes e administradores..."
          disabled={isSubmitting}
          className="flex w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      {isEditing ? (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            disabled={isSubmitting}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          <span>Cadastro ativo</span>
        </label>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar pessoa'}
        </Button>
      </div>
    </form>
  );
}

export function PersonFormSheet({ isOpen, person, onClose, onSaved }: PersonFormSheetProps) {
  const linkableUsersQuery = useLinkableUsersQuery(
    { includeUserId: person?.userId ?? undefined },
    isOpen,
  );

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

  if (!isOpen) {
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
        aria-labelledby="person-form-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="person-form-title" className="text-base font-semibold text-ink">
            {person ? 'Editar pessoa' : 'Nova pessoa'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerPersonForm
            key={person ? `${person.id}-${person.updatedAt}` : 'new-person'}
            person={person}
            linkableUsers={linkableUsersQuery.data?.data ?? []}
            isLoadingUsers={linkableUsersQuery.isPending}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
