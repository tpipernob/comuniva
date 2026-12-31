import {
  KidsRotationOccurrenceStatus,
  type KidsRotationTeamDto,
  type KidsScheduleOccurrenceDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  formatKidsScheduleFullDate,
  getKidsSchedulingErrorMessage,
} from './kids-scheduling-helpers';
import {
  useCreateKidsOccurrenceMutation,
  useDeleteKidsOccurrenceMutation,
  useUpdateKidsOccurrenceMutation,
} from './kids-scheduling-hooks';

export interface KidsOccurrenceEditorSheetProps {
  isOpen: boolean;
  yearId: string;
  year: number;
  occurrence: KidsScheduleOccurrenceDto | null;
  teams: KidsRotationTeamDto[];
  onClose: () => void;
}

export function KidsOccurrenceEditorSheet({
  isOpen,
  yearId,
  year,
  occurrence,
  teams,
  onClose,
}: KidsOccurrenceEditorSheetProps) {
  const [serviceDate, setServiceDate] = useState(occurrence?.serviceDate ?? `${year}-01-01`);
  const [startTime, setStartTime] = useState(occurrence?.startTime ?? '');
  const [title, setTitle] = useState(occurrence?.title ?? 'Culto Especial');
  const [status, setStatus] = useState<KidsRotationOccurrenceStatus>(
    occurrence?.status ?? KidsRotationOccurrenceStatus.SCHEDULED,
  );
  const [teamId, setTeamId] = useState(occurrence?.teamId ?? teams[0]?.id ?? '');
  const [shiftSubsequentTeams, setShiftSubsequentTeams] = useState(false);
  const [notes, setNotes] = useState(occurrence?.notes ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createMutation = useCreateKidsOccurrenceMutation(yearId);
  const updateMutation = useUpdateKidsOccurrenceMutation(yearId);
  const deleteMutation = useDeleteKidsOccurrenceMutation(yearId);

  if (!isOpen) return null;

  const isBusy = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    try {
      if (occurrence) {
        await updateMutation.mutateAsync({
          occurrenceId: occurrence.id,
          input: {
            title: title.trim(),
            startTime: startTime.trim() || null,
            status,
            teamId: status === KidsRotationOccurrenceStatus.NO_KIDS ? null : teamId,
            notes: notes.trim() || null,
            shiftSubsequentTeams:
              status === KidsRotationOccurrenceStatus.NO_KIDS ? shiftSubsequentTeams : false,
          },
        });
      } else {
        await createMutation.mutateAsync({
          serviceDate,
          startTime: startTime.trim() || null,
          title: title.trim(),
          status,
          teamId: status === KidsRotationOccurrenceStatus.NO_KIDS ? null : teamId,
          isExtraService: true,
          notes: notes.trim() || null,
        });
      }
      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível salvar a data.'));
    }
  }

  async function handleDelete() {
    if (!occurrence) return;
    setErrorMessage(null);
    try {
      await deleteMutation.mutateAsync(occurrence.id);
      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível remover a data.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={occurrence ? 'Editar data da escala' : 'Adicionar data extra'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">
            {occurrence ? formatKidsScheduleFullDate(occurrence.serviceDate) : 'Data extra'}
          </h2>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        {!occurrence ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="occ-date" className="text-xs font-semibold text-muted">
              Data
            </label>
            <Input
              id="occ-date"
              type="date"
              value={serviceDate}
              onChange={(e) => setServiceDate(e.target.value)}
              required
            />
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="occ-title" className="text-xs font-semibold text-muted">
              Título
            </label>
            <Input
              id="occ-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="occ-time" className="text-xs font-semibold text-muted">
              Horário
            </label>
            <Input
              id="occ-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="occ-status" className="text-xs font-semibold text-muted">
            Situação
          </label>
          <select
            id="occ-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as KidsRotationOccurrenceStatus)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value={KidsRotationOccurrenceStatus.SCHEDULED}>Com Ministério Infantil</option>
            <option value={KidsRotationOccurrenceStatus.NO_KIDS}>Sem infantil nesta data</option>
          </select>
        </div>

        {status === KidsRotationOccurrenceStatus.SCHEDULED ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="occ-team" className="text-xs font-semibold text-muted">
              Equipe escalada
            </label>
            <select
              id="occ-team"
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
              required
            >
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
        ) : occurrence?.status === KidsRotationOccurrenceStatus.SCHEDULED ? (
          <label className="flex items-start gap-2 rounded-lg border border-border bg-bg p-3 text-xs text-ink">
            <input
              type="checkbox"
              checked={shiftSubsequentTeams}
              onChange={(e) => setShiftSubsequentTeams(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border"
            />
            <span>
              <strong>Deslocar a fila dali em diante</strong> (se desmarcado, apenas pula a vez
              desta equipe).
            </span>
          </label>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="occ-notes" className="text-xs font-semibold text-muted">
            Observações (opcional)
          </label>
          <Input
            id="occ-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Ex.: Culto da família"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          {occurrence ? (
            <Button
              type="button"
              variant="dangerSoft"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleDelete()}
            >
              Remover data
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={isBusy}>
              {isBusy ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
