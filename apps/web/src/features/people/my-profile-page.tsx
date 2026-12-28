import {
  CreateMyPersonProfileSchema,
  PersonGender,
  PersonMaritalStatus,
  UpdateMyPersonProfileSchema,
  type BrazilianState,
  type MyDependentDto,
  type MyPersonProfileDto,
} from '@comuniva/shared';
import { ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { ChildCareSheet } from '@/features/kids/child-care-sheet';
import { useMyChildrenCareQuery } from '@/features/kids/kids-hooks';
import { AddressFieldsSection, type AddressFormValue } from './address-fields-section';
import { DependentFormSheet } from './dependent-form-sheet';
import { MyFamilySection } from './my-family-section';
import { MyRelationshipsCard } from './my-relationships-card';
import {
  PERSON_MARITAL_STATUS_LABELS,
  formatBirthDatePtBr,
  formatMembershipStatusLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useCreateMyProfileMutation,
  useMyDependentsQuery,
  useMyProfileQuery,
  useUpdateMyProfileMutation,
} from './people-hooks';

interface ProfileFormProps {
  mode: 'create' | 'edit';
  initialFullName: string;
  initialDisplayName: string;
  initialPhone: string;
  initialGender: '' | PersonGender;
  initialBirthDate: string;
  initialPerson: MyPersonProfileDto | null;
  accountEmail: string;
  isInactive: boolean;
  onSuccessMessage: (message: string) => void;
}

function ProfileForm({
  mode,
  initialFullName,
  initialDisplayName,
  initialPhone,
  initialGender,
  initialBirthDate,
  initialPerson,
  accountEmail,
  isInactive,
  onSuccessMessage,
}: ProfileFormProps) {
  const createMutation = useCreateMyProfileMutation();
  const updateMutation = useUpdateMyProfileMutation();

  const [fullName, setFullName] = useState(initialFullName);
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [phone, setPhone] = useState(initialPhone);
  const [gender, setGender] = useState<'' | PersonGender>(initialGender);
  const [birthDate, setBirthDate] = useState(initialBirthDate);
  const [maritalStatus, setMaritalStatus] = useState<'' | PersonMaritalStatus>(
    initialPerson?.maritalStatus ?? '',
  );
  const [isBaptized, setIsBaptized] = useState<'unknown' | 'yes' | 'no'>(
    initialPerson?.isBaptized === true
      ? 'yes'
      : initialPerson?.isBaptized === false
        ? 'no'
        : 'unknown',
  );
  const [baptismDate, setBaptismDate] = useState(initialPerson?.baptismDate ?? '');
  const [address, setAddress] = useState<AddressFormValue>({
    addressZipCode: initialPerson?.addressZipCode ?? '',
    addressStreet: initialPerson?.addressStreet ?? '',
    addressNumber: initialPerson?.addressNumber ?? '',
    addressComplement: initialPerson?.addressComplement ?? '',
    addressNeighborhood: initialPerson?.addressNeighborhood ?? '',
    addressCity: initialPerson?.addressCity ?? '',
    addressState: (initialPerson?.addressState ?? '') as '' | BrazilianState,
  });
  const [emergencyContactName, setEmergencyContactName] = useState(
    initialPerson?.emergencyContactName ?? '',
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    initialPerson?.emergencyContactPhone ?? '',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isInactive) {
      return;
    }

    setErrorMessage(null);

    const normalizedIsBaptized = isBaptized === 'yes' ? true : isBaptized === 'no' ? false : null;
    const normalizedBaptismDate = isBaptized === 'no' ? null : baptismDate || null;

    const payload = {
      fullName,
      displayName,
      phone,
      gender: gender || null,
      birthDate: birthDate || null,
      maritalStatus: maritalStatus || null,
      isBaptized: normalizedIsBaptized,
      baptismDate: normalizedBaptismDate,
      addressZipCode: address.addressZipCode || null,
      addressStreet: address.addressStreet || null,
      addressNumber: address.addressNumber || null,
      addressComplement: address.addressComplement || null,
      addressNeighborhood: address.addressNeighborhood || null,
      addressCity: address.addressCity || null,
      addressState: address.addressState || null,
      emergencyContactName: emergencyContactName || null,
      emergencyContactPhone: emergencyContactPhone || null,
    };

    if (mode === 'create') {
      const parsed = CreateMyPersonProfileSchema.safeParse(payload);

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        setErrorMessage(firstIssue?.message ?? 'Verifique os dados informados.');
        return;
      }

      try {
        await createMutation.mutateAsync(parsed.data);
        onSuccessMessage('Cadastro concluído com sucesso.');
      } catch (error) {
        setErrorMessage(
          getPeopleErrorMessage(error, 'Não foi possível concluir seu cadastro. Tente novamente.'),
        );
      }
      return;
    }

    const parsed = UpdateMyPersonProfileSchema.safeParse(payload);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(firstIssue?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await updateMutation.mutateAsync(parsed.data);
      onSuccessMessage('Perfil atualizado com sucesso.');
    } catch (error) {
      setErrorMessage(
        getPeopleErrorMessage(error, 'Não foi possível salvar suas alterações. Tente novamente.'),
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
        <label htmlFor="profile-email" className="text-sm font-medium text-ink">
          E-mail da conta vinculada
        </label>
        <Input id="profile-email" type="email" value={accountEmail} disabled readOnly />
        <p className="text-xs text-muted">Utilizado automaticamente pelo seu acesso na igreja.</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-full-name" className="text-sm font-medium text-ink">
          Nome completo
        </label>
        <Input
          id="profile-full-name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="Seu nome completo"
          disabled={isInactive || isSubmitting}
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-display-name" className="text-sm font-medium text-ink">
          Apelido (como prefere aparecer nas escalas)
        </label>
        <Input
          id="profile-display-name"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          placeholder="Ex.: JP, Clarinha"
          disabled={isInactive || isSubmitting}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-phone" className="text-sm font-medium text-ink">
            Telefone / WhatsApp
          </label>
          <Input
            id="profile-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="(11) 99999-0000"
            disabled={isInactive || isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-gender" className="text-sm font-medium text-ink">
            Gênero
          </label>
          <select
            id="profile-gender"
            value={gender}
            onChange={(event) => setGender(event.target.value as '' | PersonGender)}
            disabled={isInactive || isSubmitting}
            className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">Não informado</option>
            <option value={PersonGender.MALE}>Masculino</option>
            <option value={PersonGender.FEMALE}>Feminino</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-birth-date" className="text-sm font-medium text-ink">
            Data de nascimento
          </label>
          <Input
            id="profile-birth-date"
            type="date"
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
            disabled={isInactive || isSubmitting}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-marital-status" className="text-sm font-medium text-ink">
            Estado civil
          </label>
          <select
            id="profile-marital-status"
            value={maritalStatus}
            onChange={(event) => setMaritalStatus(event.target.value as '' | PersonMaritalStatus)}
            disabled={isInactive || isSubmitting}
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
          <label htmlFor="profile-is-baptized" className="text-sm font-medium text-ink">
            Batismo
          </label>
          <select
            id="profile-is-baptized"
            value={isBaptized}
            onChange={(event) => {
              const next = event.target.value as 'unknown' | 'yes' | 'no';
              setIsBaptized(next);
              if (next === 'no') {
                setBaptismDate('');
              }
            }}
            disabled={isInactive || isSubmitting}
            className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="unknown">Não informado</option>
            <option value="yes">Batizado(a)</option>
            <option value="no">Não batizado(a)</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-baptism-date" className="text-sm font-medium text-ink">
            Data de batismo
          </label>
          <Input
            id="profile-baptism-date"
            type="date"
            value={baptismDate}
            onChange={(event) => {
              setBaptismDate(event.target.value);
              if (event.target.value) {
                setIsBaptized('yes');
              }
            }}
            disabled={isInactive || isSubmitting || isBaptized === 'no'}
          />
        </div>
      </div>

      <AddressFieldsSection
        idPrefix="profile"
        value={address}
        disabled={isInactive || isSubmitting}
        onChange={setAddress}
      />

      <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3.5">
        <p className="text-sm font-medium text-ink">Contato de emergência</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-emergency-name" className="text-sm font-medium text-ink">
              Nome
            </label>
            <Input
              id="profile-emergency-name"
              value={emergencyContactName}
              onChange={(event) => setEmergencyContactName(event.target.value)}
              placeholder="Ex.: Maria Silva"
              disabled={isInactive || isSubmitting}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-emergency-phone" className="text-sm font-medium text-ink">
              Telefone
            </label>
            <Input
              id="profile-emergency-phone"
              type="tel"
              value={emergencyContactPhone}
              onChange={(event) => setEmergencyContactPhone(event.target.value)}
              placeholder="(11) 99999-0000"
              disabled={isInactive || isSubmitting}
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <Button type="submit" disabled={isInactive || isSubmitting}>
          {isSubmitting
            ? 'Salvando...'
            : mode === 'create'
              ? 'Salvar meu cadastro'
              : 'Salvar alterações'}
        </Button>
      </div>
    </form>
  );
}

function getFormKey(person: MyPersonProfileDto | null, fallbackName: string): string {
  if (!person) {
    return `create-${fallbackName}`;
  }
  return `edit-${person.id}-${person.fullName}-${person.displayName ?? ''}-${person.phone ?? ''}-${person.gender ?? ''}-${person.birthDate ?? ''}-${person.maritalStatus ?? ''}-${String(person.isBaptized)}-${person.baptismDate ?? ''}-${person.addressZipCode ?? ''}-${String(person.isActive)}`;
}

export function MyProfilePage() {
  const { user, church } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialInviteCode = searchParams.get('familyInvite');
  const profileQuery = useMyProfileQuery();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [dependentFeedback, setDependentFeedback] = useState<string | null>(null);
  const [dependentSheetOpen, setDependentSheetOpen] = useState(false);
  const [editingDependent, setEditingDependent] = useState<MyDependentDto | null>(null);
  const [careTarget, setCareTarget] = useState<MyDependentDto | null>(null);
  const [openCodeFormSignal, setOpenCodeFormSignal] = useState(0);

  function clearInviteQueryParam() {
    if (!searchParams.has('familyInvite')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('familyInvite');
    setSearchParams(next, { replace: true });
  }

  const person = profileQuery.data?.person ?? null;
  const canManageDependents = Boolean(person && person.isActive);
  const dependentsQuery = useMyDependentsQuery(canManageDependents);
  const dependents = dependentsQuery.data?.data ?? [];
  const careQuery = useMyChildrenCareQuery(canManageDependents && dependents.length > 0);
  const careByChildId = new Map(
    (careQuery.data?.data ?? []).map((item) => [item.childPersonId, item]),
  );

  if (!user || !church) {
    return null;
  }

  const isUnlinked = profileQuery.isSuccess && person === null;
  const isInactive = Boolean(person && !person.isActive);

  return (
    <AppShell>
      {profileQuery.isPending ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted">
            Carregando seu perfil...
          </CardContent>
        </Card>
      ) : null}

      {profileQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col gap-3 pt-6">
            <Alert variant="danger" title="Não foi possível carregar seu perfil">
              {getPeopleErrorMessage(
                profileQuery.error,
                'Ocorreu um erro ao buscar seus dados na igreja.',
              )}
            </Alert>
            <div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void profileQuery.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {profileQuery.isSuccess ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-lg">
                {isUnlinked ? 'Completar meu cadastro' : 'Meu Perfil'}
              </CardTitle>
              {person ? (
                <Badge variant={person.isActive ? 'primary' : 'warning'}>
                  {person.isActive ? 'Cadastro ativo' : 'Cadastro inativo'}
                </Badge>
              ) : null}
            </div>
            <CardDescription>
              {isUnlinked
                ? `Preencha seus dados básicos para concluir seu cadastro em ${church.name}.`
                : 'Mantenha seu nome, apelido, telefone, gênero e data de nascimento atualizados para os ministérios.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4 border-t border-border pt-5">
            {successMessage ? <Alert variant="success">{successMessage}</Alert> : null}

            {isInactive ? (
              <Alert variant="warning" title="Seu cadastro está inativo">
                Procure a liderança da igreja para reativar seu cadastro e voltar a editar seus
                dados.
              </Alert>
            ) : null}

            {person ? (
              <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
                <div className="mb-1 flex items-center gap-2 text-xs font-medium text-muted">
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Situação na igreja (somente leitura)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="primary">
                    {formatMembershipStatusLabel(person.membershipStatus)}
                  </Badge>
                  {person.joinedChurchAt ? (
                    <span className="text-xs text-muted">
                      Desde {formatBirthDatePtBr(person.joinedChurchAt)}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}

            <ProfileForm
              key={getFormKey(person, user.name)}
              mode={person ? 'edit' : 'create'}
              initialFullName={person ? person.fullName : user.name}
              initialDisplayName={person?.displayName ?? ''}
              initialPhone={person?.phone ?? ''}
              initialGender={person?.gender ?? ''}
              initialBirthDate={person?.birthDate ?? ''}
              initialPerson={person}
              accountEmail={person?.email ?? user.email}
              isInactive={isInactive}
              onSuccessMessage={(message) => setSuccessMessage(message)}
            />
          </CardContent>
        </Card>
      ) : null}

      {canManageDependents && person ? (
        <MyFamilySection
          personFullName={person.fullName}
          dependents={dependents}
          dependentsLoading={dependentsQuery.isPending}
          dependentsError={dependentsQuery.isError ? dependentsQuery.error : null}
          careByChildId={careByChildId}
          initialInviteCode={initialInviteCode}
          onClearInitialInviteCode={clearInviteQueryParam}
          onAddDependent={() => {
            setEditingDependent(null);
            setDependentSheetOpen(true);
          }}
          onEditDependent={(dep) => {
            setEditingDependent(dep);
            setDependentSheetOpen(true);
          }}
          onEditCare={(dep) => setCareTarget(dep)}
          openCodeFormSignal={openCodeFormSignal}
          feedback={dependentFeedback}
          onFeedback={setDependentFeedback}
        />
      ) : null}

      {canManageDependents ? <MyRelationshipsCard /> : null}

      <DependentFormSheet
        isOpen={dependentSheetOpen}
        dependent={editingDependent}
        onClose={() => setDependentSheetOpen(false)}
        onSaved={(message) => {
          setDependentSheetOpen(false);
          setDependentFeedback(message);
        }}
        onUseFamilyCode={() => {
          setDependentSheetOpen(false);
          setOpenCodeFormSignal((prev) => prev + 1);
        }}
      />

      <ChildCareSheet
        isOpen={careTarget !== null}
        mode="parent"
        childPersonId={careTarget?.dependentPersonId ?? null}
        childName={careTarget?.fullName ?? ''}
        initialAllergies={
          careTarget ? careByChildId.get(careTarget.dependentPersonId)?.allergies : null
        }
        initialMedicalNotes={
          careTarget ? careByChildId.get(careTarget.dependentPersonId)?.medicalNotes : null
        }
        initialSpecialNeeds={
          careTarget ? careByChildId.get(careTarget.dependentPersonId)?.specialNeeds : null
        }
        onClose={() => setCareTarget(null)}
        onSaved={(message) => {
          setCareTarget(null);
          setDependentFeedback(message);
        }}
      />
    </AppShell>
  );
}
