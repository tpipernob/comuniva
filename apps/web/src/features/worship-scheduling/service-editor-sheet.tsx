import {
  BatchCreateWorshipServicesSchema,
  CreateWorshipServiceSchema,
  UpdateWorshipServiceSchema,
  type RecurrenceRuleInput,
  type WorshipFunctionDto,
  type WorshipScheduleServiceDto,
  type WorshipSlotInput,
} from '@comuniva/shared';
import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { SlotStepperEditor } from './slot-stepper-editor';
import {
  WEEKDAY_NAMES_PT_BR,
  buildSlotMap,
  formatMonthYearPtBr,
  formatShortDayMonth,
  getSchedulingErrorMessage,
  getWeekdayDatesInMonth,
  slotMapToInputs,
} from './worship-scheduling-helpers';
import {
  useBatchCreateWorshipServicesMutation,
  useCreateWorshipServiceMutation,
  useUpdateWorshipServiceMutation,
} from './worship-scheduling-hooks';

export interface ServiceEditorSheetProps {
  isOpen: boolean;
  initialMode?: 'single' | 'batch';
  scheduleId: string;
  year: number;
  month: number;
  service: WorshipScheduleServiceDto | null;
  functions: WorshipFunctionDto[];
  defaultSlots: WorshipSlotInput[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerServiceForm({
  initialMode = 'single',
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

  const [mode, setMode] = useState<'single' | 'batch'>(isEditing ? 'single' : initialMode);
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
  const monthLabel = formatMonthYearPtBr(year, month);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!isEditing && mode === 'batch') {
      const parsed = BatchCreateWorshipServicesSchema.safeParse({ recurrences });
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dias semanais.');
        return;
      }
      try {
        await batchMutation.mutateAsync(parsed.data);
        onSaved('Cultos semanais criados com sucesso.');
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

      {!isEditing ? (
        <div
          role="tablist"
          aria-label="Modo de criação de cultos"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-muted/50 p-1"
        >
          {[
            { key: 'single' as const, label: 'Culto avulso' },
            { key: 'batch' as const, label: 'Cultos semanais' },
          ].map((option) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={mode === option.key}
              disabled={isSubmitting}
              onClick={() => {
                setMode(option.key);
                setErrorMessage(null);
              }}
              className={cn(
                'min-h-9 cursor-pointer rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                mode === option.key
                  ? 'bg-surface font-medium text-ink shadow-xs'
                  : 'text-muted hover:text-ink',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}

      {!isEditing && mode === 'batch' ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-relaxed text-muted">
              Cria todas as datas do mês para os dias escolhidos usando a Formação padrão atual.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() =>
                setRecurrences((prev) => [
                  ...prev,
                  { weekday: 3, startTime: '20:00', title: 'Culto Quarta', notes: null },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Adicionar dia semanal</span>
            </Button>
          </div>

          {recurrences.map((rule, idx) => {
            const previewDates = getWeekdayDatesInMonth(year, month, rule.weekday);
            return (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_110px_auto]">
                  <select
                    aria-label={`Dia da semana ${idx + 1}`}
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
                    aria-label={`Horário ${idx + 1}`}
                    type="time"
                    value={rule.startTime}
                    onChange={(event) =>
                      setRecurrences((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, startTime: event.target.value } : r,
                        ),
                      )
                    }
                    className="h-9"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remover dia semanal ${idx + 1}`}
                    onClick={() => setRecurrences((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <Input
                  aria-label={`Título ${idx + 1}`}
                  value={rule.title}
                  onChange={(event) =>
                    setRecurrences((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, title: event.target.value } : r)),
                    )
                  }
                  placeholder="Ex.: Culto Domingo Noite"
                />
                <p className="text-[11px] text-muted">
                  {previewDates.length} {previewDates.length === 1 ? 'data' : 'datas'} em{' '}
                  {monthLabel}: {previewDates.map(formatShortDayMonth).join(', ')}
                </p>
              </div>
            );
          })}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">Vagas do culto</p>
            <SlotStepperEditor
              functions={functions}
              slotMap={slotMap}
              idPrefix="slot"
              disabled={isSubmitting}
              onChange={(key, nextValue) =>
                setSlotMap((prev) => ({
                  ...prev,
                  [key]: nextValue,
                }))
              }
              headerAction={
                isEditing && defaultSlots.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => setSlotMap(buildSlotMap(functions, defaultSlots))}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restaurar formação padrão</span>
                  </Button>
                ) : undefined
              }
            />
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
            : !isEditing && mode === 'batch'
              ? 'Criar cultos semanais'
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
  initialMode = 'single',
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
            {service ? 'Editar culto e vagas' : 'Adicionar cultos'}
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
            key={`${initialMode}-${service ? `${service.id}-${service.title}-${service.serviceDate}-${service.startTime}-${service.slots.length}` : 'new'}`}
            initialMode={initialMode}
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
