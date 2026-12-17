import {
  CreateWorshipFunctionSchema,
  UpdateWorshipFunctionSchema,
  WorshipFunctionCategory,
  type WorshipFunctionDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WORSHIP_CATEGORY_LABELS, getWorshipTeamErrorMessage } from './worship-team-helpers';
import {
  useCreateWorshipFunctionMutation,
  useUpdateWorshipFunctionMutation,
} from './worship-team-hooks';

export interface WorshipFunctionSheetProps {
  isOpen: boolean;
  worshipFunction: WorshipFunctionDto | null;
  nextDisplayOrder?: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface InnerFunctionFormProps {
  worshipFunction: WorshipFunctionDto | null;
  nextDisplayOrder: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerFunctionForm({
  worshipFunction,
  nextDisplayOrder,
  onClose,
  onSaved,
}: InnerFunctionFormProps) {
  const isEditing = worshipFunction !== null;
  const createMutation = useCreateWorshipFunctionMutation();
  const updateMutation = useUpdateWorshipFunctionMutation();

  const [name, setName] = useState(worshipFunction?.name ?? '');
  const [category, setCategory] = useState<WorshipFunctionCategory>(
    worshipFunction?.category ?? WorshipFunctionCategory.INSTRUMENT,
  );
  const [isActive, setIsActive] = useState(worshipFunction?.isActive ?? true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!isEditing) {
      const parsed = CreateWorshipFunctionSchema.safeParse({
        name,
        category,
        displayOrder: nextDisplayOrder,
      });

      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
        return;
      }

      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Função criada com sucesso.');
      } catch (error) {
        setErrorMessage(
          getWorshipTeamErrorMessage(error, 'Não foi possível criar a função. Tente novamente.'),
        );
      }
      return;
    }

    const parsed = UpdateWorshipFunctionSchema.safeParse({
      name,
      category,
      isActive,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: worshipFunction.id, input: parsed.data });
      onSaved('Função atualizada com sucesso.');
    } catch (error) {
      setErrorMessage(
        getWorshipTeamErrorMessage(error, 'Não foi possível atualizar a função. Tente novamente.'),
      );
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="worship-fn-name" className="text-sm font-medium text-ink">
          Nome da função ou instrumento *
        </label>
        <Input
          id="worship-fn-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Cajón, Saxofone, Projeção"
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="worship-fn-category" className="text-sm font-medium text-ink">
          Categoria
        </label>
        <select
          id="worship-fn-category"
          value={category}
          onChange={(event) => setCategory(event.target.value as WorshipFunctionCategory)}
          disabled={isSubmitting}
          className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {Object.values(WorshipFunctionCategory).map((value) => (
            <option key={value} value={value}>
              {WORSHIP_CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>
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
          <span>Função ativa</span>
        </label>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar função' : 'Criar função'}
        </Button>
      </div>
    </form>
  );
}

export function WorshipFunctionSheet({
  isOpen,
  worshipFunction,
  nextDisplayOrder = 10,
  onClose,
  onSaved,
}: WorshipFunctionSheetProps) {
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
        aria-labelledby="worship-fn-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="worship-fn-title" className="text-base font-semibold text-ink">
            {worshipFunction ? 'Editar função' : 'Nova função'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário de função"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerFunctionForm
            key={worshipFunction ? `${worshipFunction.id}-${worshipFunction.updatedAt}` : 'new-fn'}
            worshipFunction={worshipFunction}
            nextDisplayOrder={nextDisplayOrder}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
