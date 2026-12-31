import {
  KidsLessonMaterialStatus,
  type KidsScheduleOccurrenceDto,
  type KidsScheduleRoomLessonDto,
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
import { useUpsertKidsRoomLessonMutation } from './kids-scheduling-hooks';

export interface KidsLessonEditorSheetProps {
  isOpen: boolean;
  yearId: string;
  occurrence: KidsScheduleOccurrenceDto;
  roomId: string;
  roomName: string;
  existingLesson: KidsScheduleRoomLessonDto | null;
  onClose: () => void;
}

export function KidsLessonEditorSheet({
  isOpen,
  yearId,
  occurrence,
  roomId,
  roomName,
  existingLesson,
  onClose,
}: KidsLessonEditorSheetProps) {
  const [lessonTitle, setLessonTitle] = useState(existingLesson?.lessonTitle ?? '');
  const [materialStatus, setMaterialStatus] = useState<KidsLessonMaterialStatus>(
    existingLesson?.materialStatus ?? KidsLessonMaterialStatus.PENDING,
  );
  const [materialNotes, setMaterialNotes] = useState(existingLesson?.materialNotes ?? '');
  const [materialUrl, setMaterialUrl] = useState(existingLesson?.materialUrl ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const upsertMutation = useUpsertKidsRoomLessonMutation(yearId);

  if (!isOpen) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      await upsertMutation.mutateAsync({
        occurrenceId: occurrence.id,
        roomId,
        input: {
          lessonTitle: lessonTitle.trim() || null,
          materialStatus,
          materialNotes: materialNotes.trim() || null,
          materialUrl: materialUrl.trim() || null,
        },
      });
      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível salvar a lição.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Editar lição e material"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              {roomName} · {formatKidsScheduleFullDate(occurrence.serviceDate)}
            </h2>
            {occurrence.teamName ? (
              <p className="text-xs text-muted">Equipe: {occurrence.teamName}</p>
            ) : null}
          </div>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="lesson-title" className="text-xs font-semibold text-muted">
            Título da lição (opcional)
          </label>
          <Input
            id="lesson-title"
            value={lessonTitle}
            onChange={(e) => setLessonTitle(e.target.value)}
            maxLength={160}
            placeholder="Ex.: As muralhas caíram"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="lesson-status" className="text-xs font-semibold text-muted">
            Status do material
          </label>
          <select
            id="lesson-status"
            value={materialStatus}
            onChange={(e) => setMaterialStatus(e.target.value as KidsLessonMaterialStatus)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value={KidsLessonMaterialStatus.PENDING}>Pendente</option>
            <option value={KidsLessonMaterialStatus.DELIVERED}>Entregue</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="lesson-url" className="text-xs font-semibold text-muted">
            Link do material (opcional)
          </label>
          <Input
            id="lesson-url"
            type="url"
            value={materialUrl}
            onChange={(e) => setMaterialUrl(e.target.value)}
            maxLength={500}
            placeholder="https://..."
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="lesson-notes" className="text-xs font-semibold text-muted">
            Observações (opcional)
          </label>
          <Input
            id="lesson-notes"
            value={materialNotes}
            onChange={(e) => setMaterialNotes(e.target.value)}
            maxLength={400}
            placeholder="Ex.: Entregue na quarta-feira"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" disabled={upsertMutation.isPending}>
            {upsertMutation.isPending ? 'Salvando...' : 'Salvar lição'}
          </Button>
        </div>
      </form>
    </div>
  );
}
