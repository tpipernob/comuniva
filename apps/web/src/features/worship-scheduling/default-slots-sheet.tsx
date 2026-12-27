import {
  ReplaceDefaultSlotsSchema,
  type WorshipDefaultSlotDto,
  type WorshipFunctionDto,
  type WorshipScheduleServiceDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SlotStepperEditor } from './slot-stepper-editor';
import {
  buildSlotMap,
  formatMonthYearPtBr,
  formatServiceDatePtBr,
  getSchedulingErrorMessage,
  slotMapToInputs,
} from './worship-scheduling-helpers';
import {
  useApplyDefaultSlotsMutation,
  useReplaceDefaultSlotsMutation,
} from './worship-scheduling-hooks';

export interface DefaultSlotsActiveSchedule {
  id: string;
  year: number;
  month: number;
  services: WorshipScheduleServiceDto[];
}

export interface DefaultSlotsSheetProps {
  isOpen: boolean;
  functions: WorshipFunctionDto[];
  currentDefaults: WorshipDefaultSlotDto[];
  activeSchedule?: DefaultSlotsActiveSchedule | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerDefaultSlotsForm({
  functions,
  currentDefaults,
  activeSchedule = null,
  onClose,
  onSaved,
}: Omit<DefaultSlotsSheetProps, 'isOpen'>) {
  const replaceMutation = useReplaceDefaultSlotsMutation();
  const applyMutation = useApplyDefaultSlotsMutation(activeSchedule?.id ?? 'none');
  const [slotMap, setSlotMap] = useState<Record<string, number>>(() =>
    buildSlotMap(
      functions,
      currentDefaults.map((slot) => ({
        functionId: slot.functionId,
        vocalGender: slot.vocalGender,
        requiredCount: slot.requiredCount,
      })),
    ),
  );
  const [applyToMonth, setApplyToMonth] = useState(false);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() =>
    activeSchedule ? activeSchedule.services.map((svc) => svc.id) : [],
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = replaceMutation.isPending || applyMutation.isPending;
  const monthServices = activeSchedule?.services ?? [];
  const monthLabel = activeSchedule
    ? formatMonthYearPtBr(activeSchedule.year, activeSchedule.month)
    : '';

  function toggleService(serviceId: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (applyToMonth && activeSchedule && selectedServiceIds.length === 0) {
      setErrorMessage(
        'Selecione ao menos um culto para atualizar ou desmarque a opção de atualizar o mês.',
      );
      return;
    }

    const slots = slotMapToInputs(functions, slotMap);
    const parsed = ReplaceDefaultSlotsSchema.safeParse({ slots });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Configuração de formação inválida.');
      return;
    }

    try {
      await replaceMutation.mutateAsync(parsed.data);
    } catch (error) {
      setErrorMessage(getSchedulingErrorMessage(error));
      return;
    }

    if (applyToMonth && activeSchedule && selectedServiceIds.length > 0) {
      try {
        await applyMutation.mutateAsync({ serviceIds: selectedServiceIds });
        onSaved(
          `Formação padrão atualizada e aplicada a ${selectedServiceIds.length} ${selectedServiceIds.length === 1 ? 'culto' : 'cultos'} de ${monthLabel}.`,
        );
      } catch (error) {
        setErrorMessage(
          `A formação padrão foi salva, mas não foi possível aplicar aos cultos de ${monthLabel}: ${getSchedulingErrorMessage(error)}`,
        );
      }
      return;
    }

    onSaved('Formação padrão atualizada com sucesso.');
  }

  const submitLabel = isSubmitting
    ? 'Salvando...'
    : applyToMonth && selectedServiceIds.length > 0
      ? `Salvar e atualizar ${selectedServiceIds.length} ${selectedServiceIds.length === 1 ? 'culto' : 'cultos'}`
      : 'Salvar formação padrão';

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <p className="text-xs leading-relaxed text-muted">
        Defina a formação padrão de instrumentos e vozes usada automaticamente ao criar novos
        cultos.
      </p>

      <SlotStepperEditor
        functions={functions}
        slotMap={slotMap}
        idPrefix="default-slot"
        disabled={isSubmitting}
        onChange={(key, nextValue) =>
          setSlotMap((prev) => ({
            ...prev,
            [key]: nextValue,
          }))
        }
      />

      {activeSchedule && monthServices.length > 0 ? (
        <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-muted/30 p-3">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={applyToMonth}
              disabled={isSubmitting}
              onChange={(event) => {
                const checked = event.target.checked;
                setApplyToMonth(checked);
                if (checked && selectedServiceIds.length === 0) {
                  setSelectedServiceIds(monthServices.map((svc) => svc.id));
                }
              }}
              className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            <span>Atualizar também os cultos de {monthLabel}</span>
          </label>

          {applyToMonth ? (
            <div className="flex flex-col gap-2 pl-6">
              <p className="text-xs text-muted">
                As vagas dos cultos marcados serão substituídas pela formação acima (atribuições já
                feitas não são apagadas).
              </p>

              <div className="flex flex-col gap-1.5">
                {monthServices.map((svc) => (
                  <label
                    key={svc.id}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-xs text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={selectedServiceIds.includes(svc.id)}
                      disabled={isSubmitting}
                      onChange={() => toggleService(svc.id)}
                      className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="truncate font-medium">{svc.title}</span>
                    <span className="shrink-0 text-muted">
                      — {formatServiceDatePtBr(svc.serviceDate)} às {svc.startTime}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function DefaultSlotsSheet({
  isOpen,
  functions,
  currentDefaults,
  activeSchedule = null,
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
            Formação padrão dos cultos
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formação padrão"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerDefaultSlotsForm
            key={`${currentDefaults.map((d) => `${d.id}:${d.requiredCount}`).join(',')}-${activeSchedule?.id ?? 'none'}-${activeSchedule?.services.length ?? 0}`}
            functions={functions}
            currentDefaults={currentDefaults}
            activeSchedule={activeSchedule}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
