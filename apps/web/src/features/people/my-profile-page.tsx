import {
  CreateMyPersonProfileSchema,
  PersonGender,
  UpdateMyPersonProfileSchema,
  type MyPersonProfileDto,
} from '@comuniva/shared';
import { useState, type FormEvent } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { getPeopleErrorMessage } from './people-helpers';
import {
  useCreateMyProfileMutation,
  useMyProfileQuery,
  useUpdateMyProfileMutation,
} from './people-hooks';

interface ProfileFormProps {
  mode: 'create' | 'edit';
  initialFullName: string;
  initialDisplayName: string;
  initialPhone: string;
  initialGender: '' | PersonGender;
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isInactive) {
      return;
    }

    setErrorMessage(null);

    if (mode === 'create') {
      const parsed = CreateMyPersonProfileSchema.safeParse({
        fullName,
        displayName,
        phone,
        gender: gender || null,
      });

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

    const parsed = UpdateMyPersonProfileSchema.safeParse({
      fullName,
      displayName,
      phone,
      gender: gender || null,
    });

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
  return `edit-${person.id}-${person.fullName}-${person.displayName ?? ''}-${person.phone ?? ''}-${person.gender ?? ''}-${String(person.isActive)}`;
}

export function MyProfilePage() {
  const { user, church } = useAuth();
  const profileQuery = useMyProfileQuery();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!user || !church) {
    return null;
  }

  const person = profileQuery.data?.person ?? null;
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
                : 'Mantenha seu nome, apelido, telefone e gênero atualizados para os ministérios.'}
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

            <ProfileForm
              key={getFormKey(person, user.name)}
              mode={person ? 'edit' : 'create'}
              initialFullName={person ? person.fullName : user.name}
              initialDisplayName={person?.displayName ?? ''}
              initialPhone={person?.phone ?? ''}
              initialGender={person?.gender ?? ''}
              accountEmail={person?.email ?? user.email}
              isInactive={isInactive}
              onSuccessMessage={(message) => setSuccessMessage(message)}
            />
          </CardContent>
        </Card>
      ) : null}
    </AppShell>
  );
}
