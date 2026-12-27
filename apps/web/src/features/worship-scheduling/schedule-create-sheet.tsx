import {
  CreateWorshipScheduleSchema,
  ScheduleSlotSource,
  UpdateWorshipScheduleSchema,
  type RecurrenceRuleInput,
  type WorshipScheduleSummaryDto,
} from '@comuniva/shared';
import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  MONTH_NAMES_PT_BR,
  WEEKDAY_NAMES_PT_BR,
  formatMonthYearPtBr,
  formatShortDayMonth,
  getSchedulingErrorMessage,
  getWeekdayDatesInMonth,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from './worship-scheduling-helpers';
import {
  useCreateWorshipScheduleMutation,
  useUpdateWorshipScheduleMutation,
} from './worship-scheduling-hooks';

export interface ScheduleCreateSheetProps {
  isOpen: boolean;
  schedule: WorshipScheduleSummaryDto | null;
  hasDefaultSlots?: boolean;
  onClose: () => void;
  onSaved: (scheduleId: string, message: string) => void;
}

function getDefaultNextMonth(): { year: number; month: number } {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { year: next.getFullYear(), month: next.getMonth() + 1 };
}

function InnerScheduleForm({
  schedule,
  hasDefaultSlots = true,
  onClose,
  onSaved,
}: Omit<ScheduleCreateSheetProps, 'isOpen'>) {
  const isEditing = schedule !== null;
  const defaults = getDefaultNextMonth();
  const createMutation = useCreateWorshipScheduleMutation();
  const updateMutation = useUpdateWorshipScheduleMutation(schedule?.id ?? 'none');

  const [year, setYear] = useState(schedule?.year ?? defaults.year);
  const [month, setMonth] = useState(schedule?.month ?? defaults.month);
  const [deadlineLocal, setDeadlineLocal] = useState(
    isoToLocalDateTimeInput(schedule?.constraintDeadlineAt ?? null),
  );
  const [notes, setNotes] = useState(schedule?.notes ?? '');
  const [recurrences, setRecurrences] = useState<RecurrenceRuleInput[]>([
    { weekday: 0, startTime: '19:00', title: 'Culto Domingo Noite', notes: null },
  ]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;
  const monthLabel = formatMonthYearPtBr(Number(year), Number(month));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const deadlineIso = localDateTimeInputToIso(deadlineLocal);

    if (!isEditing) {
      const parsed = CreateWorshipScheduleSchema.safeParse({
        year: Number(year),
        month: Number(month),
        constraintDeadlineAt: deadlineIso,
        notes: notes.trim() || null,
        slotSource: ScheduleSlotSource.DEFAULT,
        previousScheduleId: null,
        recurrences: recurrences.length > 0 ? recurrences : undefined,
      });

      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do mês.');
        return;
      }

      try {
        const created = await createMutation.mutateAsync(parsed.data);
        onSaved(created.schedule.id, 'Escala mensal criada com sucesso.');
      } catch (error) {
        setErrorMessage(getSchedulingErrorMessage(error));
      }
      return;
    }

    const parsed = UpdateWorshipScheduleSchema.safeParse({
      constraintDeadlineAt: deadlineIso,
      notes: notes.trim() || null,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      const updated = await updateMutation.mutateAsync(parsed.data);
      onSaved(updated.schedule.id, 'Detalhes do mês atualizados.');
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
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="schedule-month" className="text-sm font-medium text-ink">
              Mês *
            </label>
            <select
              id="schedule-month"
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
              disabled={isSubmitting}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {MONTH_NAMES_PT_BR.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="schedule-year" className="text-sm font-medium text-ink">
              Ano *
            </label>
            <Input
              id="schedule-year"
              type="number"
              min={2020}
              max={2100}
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
              disabled={isSubmitting}
              required
            />
          </div>
        </div>
      ) : (
        <p className="text-sm font-medium text-ink">
          Escala: {formatMonthYearPtBr(schedule.year, schedule.month)}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="schedule-deadline" className="text-sm font-medium text-ink">
          Prazo visual para restrições (opcional)
        </label>
        <Input
          id="schedule-deadline"
          type="datetime-local"
          value={deadlineLocal}
          onChange={(event) => setDeadlineLocal(event.target.value)}
          disabled={isSubmitting}
        />
        <p className="text-xs text-muted">
          Apenas informativo para orientar a equipe; nunca bloqueia envios ou edições.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="schedule-notes" className="text-sm font-medium text-ink">
          Observações do mês (aparece no WhatsApp)
        </label>
        <textarea
          id="schedule-notes"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Ex.: Ensaio geral às quintas 20h"
          disabled={isSubmitting}
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>

      {!isEditing ? (
        <>
          {!hasDefaultSlots ? (
            <Alert variant="neutral">
              <p className="text-xs leading-relaxed">
                A Formação padrão ainda está vazia — os cultos serão criados sem vagas até você
                configurá-la em <strong>Formação padrão</strong>.
              </p>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">Cultos semanais</span>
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

            {recurrences.length === 0 ? (
              <p className="text-xs text-muted">
                Nenhum dia semanal selecionado; você poderá cadastrar cultos depois.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {recurrences.map((rule, idx) => {
                  const previewDates = getWeekdayDatesInMonth(
                    Number(year),
                    Number(month),
                    rule.weekday,
                  );
                  return (
                    <div
                      key={idx}
                      className="flex flex-col gap-1.5 rounded-md border border-border bg-surface p-2.5"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_92px_1.3fr_auto]">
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
                          className="h-9 rounded-md border border-border bg-surface px-2 text-xs text-ink"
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
                          className="h-9 text-xs"
                        />
                        <Input
                          aria-label={`Título ${idx + 1}`}
                          value={rule.title}
                          onChange={(event) =>
                            setRecurrences((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, title: event.target.value } : r,
                              ),
                            )
                          }
                          placeholder="Título do culto"
                          className="h-9 text-xs"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remover dia semanal ${idx + 1}`}
                          onClick={() => setRecurrences((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                      {previewDates.length > 0 ? (
                        <p className="text-[11px] text-muted">
                          {previewDates.length} {previewDates.length === 1 ? 'data' : 'datas'} em{' '}
                          {monthLabel}: {previewDates.map(formatShortDayMonth).join(', ')}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Criar escala mensal'}
        </Button>
      </div>
    </form>
  );
}

export function ScheduleCreateSheet({
  isOpen,
  schedule,
  hasDefaultSlots = true,
  onClose,
  onSaved,
}: ScheduleCreateSheetProps) {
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
        aria-labelledby="schedule-create-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="schedule-create-title" className="text-base font-semibold text-ink">
            {schedule ? 'Editar detalhes do mês' : 'Nova escala mensal'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário de escala"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerScheduleForm
            key={schedule ? `${schedule.id}-${schedule.updatedAt}` : 'new-schedule'}
            schedule={schedule}
            hasDefaultSlots={hasDefaultSlots}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
