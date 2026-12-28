import {
  CreateMyDependentSchema,
  GuardianRelationship,
  PersonGender,
  UpdateMyDependentSchema,
  type MyDependentDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  GUARDIAN_RELATIONSHIP_LABELS,
  getConflictReason,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useCreateMyDependentLinkRequestMutation,
  useCreateMyDependentMutation,
  useUpdateMyDependentMutation,
} from './people-hooks';

export interface DependentFormSheetProps {
  isOpen: boolean;
  dependent: MyDependentDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onUseFamilyCode?: () => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

interface InnerDependentFormProps {
  dependent: MyDependentDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onUseFamilyCode?: () => void;
}

function InnerDependentForm({
  dependent,
  onClose,
  onSaved,
  onUseFamilyCode,
}: InnerDependentFormProps) {
  const isEditing = dependent !== null;
  const createMutation = useCreateMyDependentMutation();
  const updateMutation = useUpdateMyDependentMutation();
  const linkRequestMutation = useCreateMyDependentLinkRequestMutation();

  const [fullName, setFullName] = useState(dependent?.fullName ?? '');
  const [displayName, setDisplayName] = useState(dependent?.displayName ?? '');
  const [birthDate, setBirthDate] = useState(dependent?.birthDate ?? '');
  const [gender, setGender] = useState<'' | PersonGender>(dependent?.gender ?? '');
  const [relationship, setRelationship] = useState<GuardianRelationship>(
    dependent?.relationship ?? GuardianRelationship.PARENT,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  const isSubmitting =
    createMutation.isPending || updateMutation.isPending || linkRequestMutation.isPending;

  async function handleRequestLink() {
    setErrorMessage(null);
    try {
      const response = await linkRequestMutation.mutateAsync({
        fullName: fullName.trim(),
        birthDate,
        relationship,
      });
      setDuplicateWarning(null);
      onSaved(response.message);
    } catch (error) {
      setErrorMessage(
        getPeopleErrorMessage(error, 'Não foi possível enviar a solicitação de vínculo.'),
      );
    }
  }

  async function submitCreate(confirmNotDuplicate: boolean) {
    setErrorMessage(null);

    const parsed = CreateMyDependentSchema.safeParse({
      fullName,
      displayName,
      birthDate,
      gender: gender || null,
      relationship,
      ...(confirmNotDuplicate ? { confirmNotDuplicate: true } : {}),
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      setDuplicateWarning(null);
      onSaved('Dependente cadastrado com sucesso.');
    } catch (error) {
      if (getConflictReason(error) === 'POSSIBLE_DUPLICATE_DEPENDENT') {
        setDuplicateWarning(
          getPeopleErrorMessage(
            error,
            'Encontramos um cadastro com a mesma data de nascimento e nome semelhante. Peça à equipe do infantil para vincular sua conta como 2º responsável ou confirme se for outra criança.',
          ),
        );
        return;
      }

      setDuplicateWarning(null);
      setErrorMessage(
        getPeopleErrorMessage(error, 'Não foi possível cadastrar o dependente. Tente novamente.'),
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!isEditing) {
      await submitCreate(false);
      return;
    }

    const parsed = UpdateMyDependentSchema.safeParse({
      fullName,
      displayName,
      birthDate: birthDate || undefined,
      gender: gender || null,
      relationship,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await updateMutation.mutateAsync({
        dependentId: dependent.dependentPersonId,
        input: parsed.data,
      });
      onSaved('Dados do dependente atualizados com sucesso.');
    } catch (error) {
      setErrorMessage(
        getPeopleErrorMessage(error, 'Não foi possível atualizar o dependente. Tente novamente.'),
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

      {duplicateWarning ? (
        <Alert variant="warning" title="Possível cadastro já existente">
          <p>{duplicateWarning}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                void handleRequestLink();
              }}
            >
              É o mesmo filho — solicitar vínculo
            </Button>
            {onUseFamilyCode ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={() => {
                  onClose();
                  onUseFamilyCode();
                }}
              >
                Usar código da família
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                void submitCreate(true);
              }}
            >
              É outra criança, cadastrar mesmo assim
            </Button>
          </div>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="dependent-full-name" className="text-sm font-medium text-ink">
          Nome completo
        </label>
        <Input
          id="dependent-full-name"
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value);
            if (duplicateWarning) {
              setDuplicateWarning(null);
            }
          }}
          placeholder="Ex.: Pedro Henrique Silva"
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dependent-display-name" className="text-sm font-medium text-ink">
            Apelido (como gosta de ser chamado)
          </label>
          <Input
            id="dependent-display-name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Ex.: Pedrinho"
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="dependent-birth-date" className="text-sm font-medium text-ink">
            Data de nascimento
          </label>
          <Input
            id="dependent-birth-date"
            type="date"
            value={birthDate}
            onChange={(event) => {
              setBirthDate(event.target.value);
              if (duplicateWarning) {
                setDuplicateWarning(null);
              }
            }}
            disabled={isSubmitting}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dependent-gender" className="text-sm font-medium text-ink">
            Gênero
          </label>
          <select
            id="dependent-gender"
            value={gender}
            onChange={(event) => setGender(event.target.value as '' | PersonGender)}
            disabled={isSubmitting}
            className={SELECT_CLASS}
          >
            <option value="">Não informado</option>
            <option value={PersonGender.MALE}>Masculino</option>
            <option value={PersonGender.FEMALE}>Feminino</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="dependent-relationship" className="text-sm font-medium text-ink">
            Parentesco
          </label>
          <select
            id="dependent-relationship"
            value={relationship}
            onChange={(event) => setRelationship(event.target.value as GuardianRelationship)}
            disabled={isSubmitting}
            className={SELECT_CLASS}
          >
            {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Adicionar dependente'}
        </Button>
      </div>
    </form>
  );
}

export function DependentFormSheet({
  isOpen,
  dependent,
  onClose,
  onSaved,
  onUseFamilyCode,
}: DependentFormSheetProps) {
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
        aria-labelledby="dependent-form-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="dependent-form-title" className="text-base font-semibold text-ink">
            {dependent ? 'Editar filho(a) ou dependente' : 'Adicionar filho(a)'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário de dependente"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerDependentForm
            key={dependent ? dependent.dependentPersonId : 'new-dependent'}
            dependent={dependent}
            onClose={onClose}
            onSaved={onSaved}
            onUseFamilyCode={onUseFamilyCode}
          />
        </div>
      </div>
    </div>
  );
}
