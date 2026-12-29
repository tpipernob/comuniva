import {
  CreateKidsServiceScheduleSchema,
  DEFAULT_KIDS_OPEN_MINUTES_BEFORE,
  UpdateKidsServiceScheduleSchema,
  parseTimeToMinutes,
  subtractMinutesFromTime,
  type KidsServiceScheduleDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KIDS_WEEKDAY_LABELS, getKidsErrorMessage } from './kids-helpers';
import { useCreateKidsScheduleMutation, useUpdateKidsScheduleMutation } from './kids-hooks';

export interface KidsScheduleSheetProps {
  isOpen: boolean;
  schedule: KidsServiceScheduleDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function InnerScheduleForm({ schedule, onClose, onSaved }: Omit<KidsScheduleSheetProps, 'isOpen'>) {
  const isEditing = schedule !== null;
  const createMutation = useCreateKidsScheduleMutation();
  const updateMutation = useUpdateKidsScheduleMutation();

  const [title, setTitle] = useState(schedule?.title ?? 'Culto de Domingo');
  const [dayOfWeek, setDayOfWeek] = useState(String(schedule?.dayOfWeek ?? 0));
  const [startTime, setStartTime] = useState(schedule?.startTime ?? '09:30');
  const [openMinutesBefore, setOpenMinutesBefore] = useState(
    String(schedule?.openMinutesBefore ?? DEFAULT_KIDS_OPEN_MINUTES_BEFORE),
  );
  const [autoCloseTime, setAutoCloseTime] = useState(schedule?.autoCloseTime ?? '12:00');
  const [notes, setNotes] = useState(schedule?.notes ?? '');
  const [isActive, setIsActive] = useState(schedule?.isActive ?? true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const parsedMinutesBefore = Number(openMinutesBefore);
  const hasValidTimes =
    TIME_PATTERN.test(startTime) &&
    TIME_PATTERN.test(autoCloseTime) &&
    Number.isInteger(parsedMinutesBefore) &&
    parsedMinutesBefore >= 0 &&
    parsedMinutesBefore <= 180;
  const openCrossesMidnight =
    hasValidTimes && parseTimeToMinutes(startTime) - parsedMinutesBefore < 0;
  const previewOpenTime =
    hasValidTimes && !openCrossesMidnight
      ? subtractMinutesFromTime(startTime, parsedMinutesBefore)
      : null;
  const closeBeforeStart =
    hasValidTimes && parseTimeToMinutes(autoCloseTime) <= parseTimeToMinutes(startTime);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const payload = {
      title,
      dayOfWeek: Number(dayOfWeek),
      startTime,
      openMinutesBefore: Number(openMinutesBefore),
      autoCloseTime,
      notes,
    };

    if (!isEditing) {
      const parsed = CreateKidsServiceScheduleSchema.safeParse(payload);
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do horário.');
        return;
      }
      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Horário automático criado com sucesso.');
      } catch (error) {
        setErrorMessage(getKidsErrorMessage(error, 'Não foi possível criar o horário.'));
      }
      return;
    }

    const parsed = UpdateKidsServiceScheduleSchema.safeParse({ ...payload, isActive });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do horário.');
      return;
    }
    try {
      await updateMutation.mutateAsync({ id: schedule.id, input: parsed.data });
      onSaved('Horário automático atualizado com sucesso.');
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível atualizar o horário.'));
    }
  }

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="kids-schedule-name" className="text-sm font-medium text-ink">
          Nome do culto
        </label>
        <Input
          id="kids-schedule-name"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Culto Domingo Manhã"
          required
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="kids-schedule-day" className="text-sm font-medium text-ink">
          Dia da semana
        </label>
        <select
          id="kids-schedule-day"
          value={dayOfWeek}
          onChange={(e) => setDayOfWeek(e.target.value)}
          className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
        >
          {Object.entries(KIDS_WEEKDAY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="kids-schedule-start" className="text-sm font-medium text-ink">
            Horário do culto
          </label>
          <Input
            id="kids-schedule-start"
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="kids-schedule-before" className="text-sm font-medium text-ink">
            Abrir antes (min)
          </label>
          <Input
            id="kids-schedule-before"
            type="number"
            min={0}
            max={180}
            value={openMinutesBefore}
            onChange={(e) => setOpenMinutesBefore(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="kids-schedule-close" className="text-sm font-medium text-ink">
            Encerramento previsto
          </label>
          <Input
            id="kids-schedule-close"
            type="time"
            value={autoCloseTime}
            onChange={(e) => setAutoCloseTime(e.target.value)}
            required
          />
        </div>
      </div>

      {previewOpenTime && !closeBeforeStart ? (
        <div className="rounded-md border border-border bg-surface-muted px-3 py-2 text-xs text-ink">
          Prévia: <strong>Abre às {previewOpenTime}</strong> · Culto às {startTime} ·{' '}
          <strong>Encerra às {autoCloseTime}</strong>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="kids-schedule-notes" className="text-sm font-medium text-ink">
          Observações (opcional)
        </label>
        <Input
          id="kids-schedule-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: Recepção principal"
        />
      </div>

      {isEditing ? (
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          <span>Horário ativo</span>
        </label>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isEditing ? 'Salvar horário' : 'Criar horário'}
        </Button>
      </div>
    </form>
  );
}

export function KidsScheduleSheet({ isOpen, schedule, onClose, onSaved }: KidsScheduleSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kids-schedule-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="kids-schedule-title" className="text-base font-semibold text-ink">
            {schedule ? 'Editar horário automático' : 'Novo horário automático'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar horário automático"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <InnerScheduleForm
            key={schedule ? schedule.id : 'new-schedule'}
            schedule={schedule}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
