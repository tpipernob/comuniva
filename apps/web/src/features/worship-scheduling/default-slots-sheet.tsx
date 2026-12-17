import {
  ReplaceDefaultSlotsSchema,
  WorshipFunctionCategory,
  WorshipSlotGender,
  type WorshipDefaultSlotDto,
  type WorshipFunctionDto,
  type WorshipSlotInput,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getSchedulingErrorMessage } from './worship-scheduling-helpers';
import { useReplaceDefaultSlotsMutation } from './worship-scheduling-hooks';

export interface DefaultSlotsSheetProps {
  isOpen: boolean;
  functions: WorshipFunctionDto[];
  currentDefaults: WorshipDefaultSlotDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function buildInitialDefaultMap(
  functions: WorshipFunctionDto[],
  currentDefaults: WorshipDefaultSlotDto[],
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const fn of functions) {
    if (fn.category === WorshipFunctionCategory.VOCAL) {
      map[`${fn.id}:${WorshipSlotGender.MALE}`] = 0;
      map[`${fn.id}:${WorshipSlotGender.FEMALE}`] = 0;
      map[`${fn.id}:${WorshipSlotGender.ANY}`] = 0;
    } else {
      map[`${fn.id}:${WorshipSlotGender.ANY}`] = 0;
    }
  }
  for (const slot of currentDefaults) {
    map[`${slot.functionId}:${slot.vocalGender}`] = slot.requiredCount;
  }
  return map;
}

function InnerDefaultSlotsForm({
  functions,
  currentDefaults,
  onClose,
  onSaved,
}: Omit<DefaultSlotsSheetProps, 'isOpen'>) {
  const mutation = useReplaceDefaultSlotsMutation();
  const [slotMap, setSlotMap] = useState<Record<string, number>>(() =>
    buildInitialDefaultMap(functions, currentDefaults),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const slots: WorshipSlotInput[] = [];
    for (const fn of functions) {
      if (fn.category === WorshipFunctionCategory.VOCAL) {
        for (const gender of [
          WorshipSlotGender.MALE,
          WorshipSlotGender.FEMALE,
          WorshipSlotGender.ANY,
        ]) {
          const count = slotMap[`${fn.id}:${gender}`] ?? 0;
          if (count > 0) {
            slots.push({ functionId: fn.id, vocalGender: gender, requiredCount: count });
          }
        }
      } else {
        const count = slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0;
        if (count > 0) {
          slots.push({
            functionId: fn.id,
            vocalGender: WorshipSlotGender.ANY,
            requiredCount: count,
          });
        }
      }
    }

    const parsed = ReplaceDefaultSlotsSchema.safeParse({ slots });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Configuração de vagas inválida.');
      return;
    }

    try {
      await mutation.mutateAsync(parsed.data);
      onSaved('Vagas padrão da igreja atualizadas com sucesso.');
    } catch (error) {
      setErrorMessage(getSchedulingErrorMessage(error));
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

      <p className="text-xs leading-relaxed text-muted">
        Essas vagas serão pré-preenchidas nos novos cultos. Em funções de Vocal, o Ministro escalado
        abate automaticamente 1 vaga do respectivo gênero.
      </p>

      <div className="flex flex-col gap-2.5">
        {functions.map((fn) => {
          if (fn.category === WorshipFunctionCategory.VOCAL) {
            return (
              <div key={fn.id} className="rounded-lg border border-border bg-surface-muted/40 p-3">
                <p className="mb-2 text-sm font-medium text-ink">{fn.name}</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { gender: WorshipSlotGender.MALE, label: 'Masculino' },
                    { gender: WorshipSlotGender.FEMALE, label: 'Feminino' },
                    { gender: WorshipSlotGender.ANY, label: 'Indiferente' },
                  ].map((item) => (
                    <div key={item.gender} className="flex flex-col gap-1">
                      <label
                        htmlFor={`default-slot-${fn.id}-${item.gender}`}
                        className="text-xs text-muted"
                      >
                        {item.label}
                      </label>
                      <Input
                        id={`default-slot-${fn.id}-${item.gender}`}
                        type="number"
                        min={0}
                        max={20}
                        value={slotMap[`${fn.id}:${item.gender}`] ?? 0}
                        onChange={(event) =>
                          setSlotMap((prev) => ({
                            ...prev,
                            [`${fn.id}:${item.gender}`]: Math.max(
                              0,
                              Math.min(20, Number(event.target.value) || 0),
                            ),
                          }))
                        }
                        className="h-9 text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div
              key={fn.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
            >
              <label htmlFor={`default-slot-${fn.id}-ANY`} className="text-sm text-ink">
                {fn.name}
              </label>
              <Input
                id={`default-slot-${fn.id}-ANY`}
                type="number"
                min={0}
                max={20}
                value={slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0}
                onChange={(event) =>
                  setSlotMap((prev) => ({
                    ...prev,
                    [`${fn.id}:${WorshipSlotGender.ANY}`]: Math.max(
                      0,
                      Math.min(20, Number(event.target.value) || 0),
                    ),
                  }))
                }
                className="h-9 w-20 text-sm"
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Salvando...' : 'Salvar vagas padrão'}
        </Button>
      </div>
    </form>
  );
}

export function DefaultSlotsSheet({
  isOpen,
  functions,
  currentDefaults,
  onClose,
  onSaved,
}: DefaultSlotsSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="default-slots-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="default-slots-title" className="text-base font-semibold text-ink">
            Vagas padrão da igreja
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar vagas padrão"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerDefaultSlotsForm
            key={currentDefaults.map((d) => `${d.id}:${d.requiredCount}`).join(',')}
            functions={functions}
            currentDefaults={currentDefaults}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
