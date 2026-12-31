import { KidsAnnualScheduleTeamSetup, type KidsAnnualScheduleSummaryDto } from '@comuniva/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getKidsSchedulingErrorMessage } from './kids-scheduling-helpers';
import { useCreateKidsAnnualScheduleMutation } from './kids-scheduling-hooks';

export interface KidsYearCreateSheetProps {
  isOpen: boolean;
  existingYears: KidsAnnualScheduleSummaryDto[];
  onClose: () => void;
  onCreated: (yearId: string) => void;
}

export function KidsYearCreateSheet({
  isOpen,
  existingYears,
  onClose,
  onCreated,
}: KidsYearCreateSheetProps) {
  const suggestedYear =
    existingYears.length > 0
      ? Math.max(...existingYears.map((y) => y.year)) + 1
      : new Date().getFullYear();

  const [year, setYear] = useState(String(suggestedYear));
  const [title, setTitle] = useState(`Escala Infantil ${suggestedYear}`);
  const [teamSetup, setTeamSetup] = useState<KidsAnnualScheduleTeamSetup>(
    existingYears.length > 0
      ? KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS
      : KidsAnnualScheduleTeamSetup.PRESET_DEFAULT,
  );
  const [cloneFromYearId, setCloneFromYearId] = useState(existingYears[0]?.id ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createMutation = useCreateKidsAnnualScheduleMutation();

  const effectiveTeamSetup: KidsAnnualScheduleTeamSetup =
    existingYears.length === 0 && teamSetup === KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS
      ? KidsAnnualScheduleTeamSetup.PRESET_DEFAULT
      : teamSetup;
  const effectiveCloneFromYearId = existingYears.some((y) => y.id === cloneFromYearId)
    ? cloneFromYearId
    : (existingYears[0]?.id ?? '');

  if (!isOpen) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear) || parsedYear < 2020 || parsedYear > 2100) {
      setErrorMessage('Informe um ano entre 2020 e 2100.');
      return;
    }

    try {
      const created = await createMutation.mutateAsync({
        year: parsedYear,
        title: title.trim() || `Escala Infantil ${parsedYear}`,
        teamSetup: effectiveTeamSetup,
        cloneFromYearId:
          effectiveTeamSetup === KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS
            ? effectiveCloneFromYearId
            : null,
      });
      onCreated(created.id);
      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível criar o ano.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Novo ano de escala"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">Novo ciclo anual</h2>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="kids-year-number" className="text-xs font-semibold text-muted">
            Ano
          </label>
          <Input
            id="kids-year-number"
            type="number"
            min={2020}
            max={2100}
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setTitle(`Escala Infantil ${e.target.value}`);
            }}
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="kids-year-title" className="text-xs font-semibold text-muted">
            Título
          </label>
          <Input
            id="kids-year-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="kids-year-setup" className="text-xs font-semibold text-muted">
            Equipes iniciais
          </label>
          <select
            id="kids-year-setup"
            value={effectiveTeamSetup}
            onChange={(e) => setTeamSetup(e.target.value as KidsAnnualScheduleTeamSetup)}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
          >
            <option value={KidsAnnualScheduleTeamSetup.PRESET_DEFAULT}>
              Preset padrão (Azul, Vermelha e Amarela)
            </option>
            {existingYears.length > 0 ? (
              <option value={KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS}>
                Clonar equipes e voluntários de outro ano
              </option>
            ) : null}
            <option value={KidsAnnualScheduleTeamSetup.EMPTY}>Começar sem equipes</option>
          </select>
        </div>

        {effectiveTeamSetup === KidsAnnualScheduleTeamSetup.CLONE_PREVIOUS &&
        existingYears.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="kids-year-clone" className="text-xs font-semibold text-muted">
              Clonar de
            </label>
            <select
              id="kids-year-clone"
              value={effectiveCloneFromYearId}
              onChange={(e) => setCloneFromYearId(e.target.value)}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
              required
            >
              {existingYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.year} — {y.title} ({y.teamsCount} equipes)
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Criando...' : 'Criar rascunho'}
          </Button>
        </div>
      </form>
    </div>
  );
}
