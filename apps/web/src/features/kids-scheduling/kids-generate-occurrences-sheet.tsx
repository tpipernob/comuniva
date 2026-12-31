import { KidsGenerateOccurrencesMode, type KidsRotationTeamDto } from '@comuniva/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KIDS_WEEKDAY_NAMES_PT_BR, getKidsSchedulingErrorMessage } from './kids-scheduling-helpers';
import { useGenerateKidsOccurrencesMutation } from './kids-scheduling-hooks';

export interface KidsGenerateOccurrencesSheetProps {
  isOpen: boolean;
  yearId: string;
  year: number;
  teams: KidsRotationTeamDto[];
  onClose: () => void;
}

export function KidsGenerateOccurrencesSheet({
  isOpen,
  yearId,
  year,
  teams,
  onClose,
}: KidsGenerateOccurrencesSheetProps) {
  const activeTeams = teams.filter((t) => t.isActive);
  const [startDate, setStartDate] = useState(`${year}-01-01`);
  const [endDate, setEndDate] = useState(`${year}-12-31`);
  const [dayOfWeek, setDayOfWeek] = useState('0');
  const [title, setTitle] = useState('Culto Domingo');
  const [startTime, setStartTime] = useState('');
  const [startingTeamId, setStartingTeamId] = useState(activeTeams[0]?.id ?? '');
  const [mode, setMode] = useState<KidsGenerateOccurrencesMode>(
    KidsGenerateOccurrencesMode.FILL_MISSING,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const generateMutation = useGenerateKidsOccurrencesMutation(yearId);

  if (!isOpen) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    if (!startingTeamId) {
      setErrorMessage('Selecione a equipe inicial.');
      return;
    }

    try {
      await generateMutation.mutateAsync({
        startDate,
        endDate,
        slots: [
          {
            dayOfWeek: Number(dayOfWeek),
            title: title.trim() || 'Culto',
            startTime: startTime.trim() || null,
          },
        ],
        startingTeamId,
        mode,
      });
      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível gerar o rodízio.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Gerar rodízio anual"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">Gerar rodízio</h2>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gen-start" className="text-xs font-semibold text-muted">
              Data inicial
            </label>
            <Input
              id="gen-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gen-end" className="text-xs font-semibold text-muted">
              Data final
            </label>
            <Input
              id="gen-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gen-day" className="text-xs font-semibold text-muted">
              Dia da semana
            </label>
            <select
              id="gen-day"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value)}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
            >
              {KIDS_WEEKDAY_NAMES_PT_BR.map((label, idx) => (
                <option key={label} value={idx}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="gen-time" className="text-xs font-semibold text-muted">
              Horário (opcional)
            </label>
            <Input
              id="gen-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="gen-title" className="text-xs font-semibold text-muted">
            Nome do culto
          </label>
          <Input id="gen-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="gen-team" className="text-xs font-semibold text-muted">
            Equipe inicial
          </label>
          <select
            id="gen-team"
            value={startingTeamId}
            onChange={(e) => setStartingTeamId(e.target.value)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
            required
          >
            {activeTeams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="gen-mode" className="text-xs font-semibold text-muted">
            Modo de geração
          </label>
          <select
            id="gen-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as KidsGenerateOccurrencesMode)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value={KidsGenerateOccurrencesMode.FILL_MISSING}>
              Preencher apenas datas faltantes
            </option>
            <option value={KidsGenerateOccurrencesMode.REPLACE_RANGE}>
              Substituir intervalo (preserva lições)
            </option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" disabled={generateMutation.isPending}>
            {generateMutation.isPending ? 'Gerando...' : 'Gerar datas'}
          </Button>
        </div>
      </form>
    </div>
  );
}
