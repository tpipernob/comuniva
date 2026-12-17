import {
  BatchCreateWorshipServicesSchema,
  CreateWorshipServiceSchema,
  UpdateWorshipServiceSchema,
  WorshipFunctionCategory,
  WorshipSlotGender,
  type RecurrenceRuleInput,
  type WorshipFunctionDto,
  type WorshipScheduleServiceDto,
  type WorshipSlotInput,
} from '@comuniva/shared';
import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WEEKDAY_NAMES_PT_BR, getSchedulingErrorMessage } from './worship-scheduling-helpers';
import {
  useBatchCreateWorshipServicesMutation,
  useCreateWorshipServiceMutation,
  useUpdateWorshipServiceMutation,
} from './worship-scheduling-hooks';

export interface ServiceEditorSheetProps {
  isOpen: boolean;
  mode: 'single' | 'batch';
  scheduleId: string;
  year: number;
  month: number;
  service: WorshipScheduleServiceDto | null;
  functions: WorshipFunctionDto[];
  defaultSlots: WorshipSlotInput[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function buildSlotMap(
  functions: WorshipFunctionDto[],
  initialSlots: WorshipSlotInput[],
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
  for (const slot of initialSlots) {
    map[`${slot.functionId}:${slot.vocalGender}`] = slot.requiredCount;
  }
  return map;
}

function slotMapToInputs(
  functions: WorshipFunctionDto[],
  slotMap: Record<string, number>,
): WorshipSlotInput[] {
  const result: WorshipSlotInput[] = [];
  for (const fn of functions) {
    if (fn.category === WorshipFunctionCategory.VOCAL) {
      for (const gender of [
        WorshipSlotGender.MALE,
        WorshipSlotGender.FEMALE,
        WorshipSlotGender.ANY,
      ]) {
        const count = slotMap[`${fn.id}:${gender}`] ?? 0;
        if (count > 0) {
          result.push({ functionId: fn.id, vocalGender: gender, requiredCount: count });
        }
      }
    } else {
      const count = slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0;
      if (count > 0) {
        result.push({
          functionId: fn.id,
          vocalGender: WorshipSlotGender.ANY,
          requiredCount: count,
        });
      }
    }
  }
  return result;
}

function InnerServiceForm({
  mode,
  scheduleId,
  year,
  month,
  service,
  functions,
  defaultSlots,
  onClose,
  onSaved,
}: Omit<ServiceEditorSheetProps, 'isOpen'>) {
  const isEditing = service !== null;
  const createMutation = useCreateWorshipServiceMutation(scheduleId);
  const updateMutation = useUpdateWorshipServiceMutation(scheduleId);
  const batchMutation = useBatchCreateWorshipServicesMutation(scheduleId);

  const defaultDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const [title, setTitle] = useState(service?.title ?? '');
  const [serviceDate, setServiceDate] = useState(service?.serviceDate ?? defaultDate);
  const [startTime, setStartTime] = useState(service?.startTime ?? '19:00');
  const [notes, setNotes] = useState(service?.notes ?? '');
  const [slotMap, setSlotMap] = useState<Record<string, number>>(() =>
    buildSlotMap(
      functions,
      service
        ? service.slots.map((s) => ({
            functionId: s.functionId,
            vocalGender: s.vocalGender,
            requiredCount: s.requiredCount,
          }))
        : defaultSlots,
    ),
  );
  const [recurrences, setRecurrences] = useState<RecurrenceRuleInput[]>([
    { weekday: 0, startTime: '19:00', title: 'Culto Domingo Noite', notes: null },
  ]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting =
    createMutation.isPending || updateMutation.isPending || batchMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (mode === 'batch') {
      const parsed = BatchCreateWorshipServicesSchema.safeParse({ recurrences });
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique as regras semanais.');
        return;
      }
      try {
        await batchMutation.mutateAsync(parsed.data);
        onSaved('Cultos gerados em lote com sucesso.');
      } catch (error) {
        setErrorMessage(getSchedulingErrorMessage(error));
      }
      return;
    }

    const slots = slotMapToInputs(functions, slotMap);

    if (!isEditing) {
      const parsed = CreateWorshipServiceSchema.safeParse({
        title,
        serviceDate,
        startTime,
        notes: notes.trim() || null,
        slots,
      });
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do culto.');
        return;
      }
      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Culto adicionado com sucesso.');
      } catch (error) {
        setErrorMessage(getSchedulingErrorMessage(error));
      }
      return;
    }

    const parsed = UpdateWorshipServiceSchema.safeParse({
      title,
      serviceDate,
      startTime,
      notes: notes.trim() || null,
      slots,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do culto.');
      return;
    }
    try {
      await updateMutation.mutateAsync({ serviceId: service.id, input: parsed.data });
      onSaved('Culto atualizado com sucesso.');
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

      {mode === 'batch' ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted">
              Gera automaticamente todas as datas do mês para cada regra semanal (usando as vagas
              padrão atuais).
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRecurrences((prev) => [
                  ...prev,
                  { weekday: 3, startTime: '20:00', title: 'Culto Quarta', notes: null },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Regra</span>
            </Button>
          </div>

          {recurrences.map((rule, idx) => (
            <div
              key={idx}
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px_auto]">
                <select
                  aria-label={`Dia da semana lote ${idx + 1}`}
                  value={rule.weekday}
                  onChange={(event) =>
                    setRecurrences((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, weekday: Number(event.target.value) } : r,
                      ),
                    )
                  }
                  className="h-9 rounded-md border border-border bg-surface px-2.5 text-sm text-ink"
                >
                  {WEEKDAY_NAMES_PT_BR.map((wd, wIdx) => (
                    <option key={wd} value={wIdx}>
                      {wd}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label={`Horário lote ${idx + 1}`}
                  type="time"
                  value={rule.startTime}
                  onChange={(event) =>
                    setRecurrences((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, startTime: event.target.value } : r)),
                    )
                  }
                  className="h-9"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remover regra lote ${idx + 1}`}
                  onClick={() => setRecurrences((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <Input
                aria-label={`Título lote ${idx + 1}`}
                value={rule.title}
                onChange={(event) =>
                  setRecurrences((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, title: event.target.value } : r)),
                  )
                }
                placeholder="Ex.: Culto Domingo Noite"
              />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="service-title" className="text-sm font-medium text-ink">
              Título do culto *
            </label>
            <Input
              id="service-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: Culto Domingo Noite"
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="service-date" className="text-sm font-medium text-ink">
                Data *
              </label>
              <Input
                id="service-date"
                type="date"
                value={serviceDate}
                onChange={(event) => setServiceDate(event.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="service-time" className="text-sm font-medium text-ink">
                Horário *
              </label>
              <Input
                id="service-time"
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="service-notes" className="text-sm font-medium text-ink">
              Observação do culto (vai para o WhatsApp)
            </label>
            <textarea
              id="service-notes"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ex.: Santa Ceia — ensaio às 17h30"
              disabled={isSubmitting}
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-medium text-ink">Vagas do culto</p>
              <p className="text-xs text-muted">
                Em Vocal, informe o total de vozes M/F desejado no culto (o Ministro escalado abate
                automaticamente 1 vaga do seu gênero).
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              {functions.map((fn) => {
                if (fn.category === WorshipFunctionCategory.VOCAL) {
                  return (
                    <div key={fn.id} className="rounded-md bg-surface-muted/40 p-2.5">
                      <p className="mb-2 text-xs font-semibold text-ink">{fn.name}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { gender: WorshipSlotGender.MALE, label: 'Masc.' },
                          { gender: WorshipSlotGender.FEMALE, label: 'Fem.' },
                          { gender: WorshipSlotGender.ANY, label: 'Indif.' },
                        ].map((g) => (
                          <div key={g.gender} className="flex flex-col gap-1">
                            <label
                              htmlFor={`slot-${fn.id}-${g.gender}`}
                              className="text-[11px] text-muted"
                            >
                              {g.label}
                            </label>
                            <Input
                              id={`slot-${fn.id}-${g.gender}`}
                              type="number"
                              min={0}
                              max={20}
                              value={slotMap[`${fn.id}:${g.gender}`] ?? 0}
                              onChange={(event) =>
                                setSlotMap((prev) => ({
                                  ...prev,
                                  [`${fn.id}:${g.gender}`]: Math.max(
                                    0,
                                    Math.min(20, Number(event.target.value) || 0),
                                  ),
                                }))
                              }
                              className="h-8 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={fn.id} className="flex items-center justify-between gap-3">
                    <label htmlFor={`slot-${fn.id}-ANY`} className="text-sm text-ink">
                      {fn.name}
                    </label>
                    <Input
                      id={`slot-${fn.id}-ANY`}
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
                      className="h-8 w-20 text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? 'Salvando...'
            : mode === 'batch'
              ? 'Gerar cultos'
              : isEditing
                ? 'Salvar culto'
                : 'Adicionar culto'}
        </Button>
      </div>
    </form>
  );
}

export function ServiceEditorSheet({
  isOpen,
  mode,
  scheduleId,
  year,
  month,
  service,
  functions,
  defaultSlots,
  onClose,
  onSaved,
}: ServiceEditorSheetProps) {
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
        aria-labelledby="service-editor-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="service-editor-title" className="text-base font-semibold text-ink">
            {mode === 'batch'
              ? 'Gerar cultos em lote'
              : service
                ? 'Editar culto e vagas'
                : 'Novo culto'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário de culto"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerServiceForm
            key={`${mode}-${service ? `${service.id}-${service.title}-${service.serviceDate}-${service.startTime}-${service.slots.length}` : 'new'}`}
            mode={mode}
            scheduleId={scheduleId}
            year={year}
            month={month}
            service={service}
            functions={functions}
            defaultSlots={defaultSlots}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
