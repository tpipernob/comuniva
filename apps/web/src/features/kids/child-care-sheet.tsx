import {
  UpsertKidsChildProfileSchema,
  UpsertMyChildCareSchema,
  type KidsRoomDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getKidsErrorMessage } from './kids-helpers';
import { useUpsertKidsChildProfileMutation, useUpsertMyChildCareMutation } from './kids-hooks';

export interface ChildCareSheetProps {
  isOpen: boolean;
  mode: 'parent' | 'team';
  childPersonId: string | null;
  childName: string;
  initialAllergies?: string | null;
  initialMedicalNotes?: string | null;
  initialSpecialNeeds?: string | null;
  initialDefaultRoomId?: string | null;
  initialInternalNotes?: string | null;
  rooms?: KidsRoomDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const TEXTAREA_CLASS =
  'flex w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function InnerChildCareForm(
  props: Omit<ChildCareSheetProps, 'isOpen' | 'childPersonId'> & { childPersonId: string },
) {
  const parentMutation = useUpsertMyChildCareMutation();
  const teamMutation = useUpsertKidsChildProfileMutation();

  const [allergies, setAllergies] = useState(props.initialAllergies ?? '');
  const [medicalNotes, setMedicalNotes] = useState(props.initialMedicalNotes ?? '');
  const [specialNeeds, setSpecialNeeds] = useState(props.initialSpecialNeeds ?? '');
  const [defaultRoomId, setDefaultRoomId] = useState(props.initialDefaultRoomId ?? '');
  const [internalNotes, setInternalNotes] = useState(props.initialInternalNotes ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = parentMutation.isPending || teamMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (props.mode === 'parent') {
      const parsed = UpsertMyChildCareSchema.safeParse({
        allergies,
        medicalNotes,
        specialNeeds,
      });
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
        return;
      }

      try {
        await parentMutation.mutateAsync({
          childPersonId: props.childPersonId,
          input: parsed.data,
        });
        props.onSaved('Alergias e cuidados atualizados com sucesso.');
      } catch (error) {
        setErrorMessage(
          getKidsErrorMessage(error, 'Não foi possível salvar os cuidados da criança.'),
        );
      }
      return;
    }

    const parsed = UpsertKidsChildProfileSchema.safeParse({
      allergies,
      medicalNotes,
      specialNeeds,
      defaultRoomId: defaultRoomId || null,
      internalNotes,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await teamMutation.mutateAsync({
        childPersonId: props.childPersonId,
        input: parsed.data,
      });
      props.onSaved('Perfil de cuidados atualizado com sucesso.');
    } catch (error) {
      setErrorMessage(
        getKidsErrorMessage(error, 'Não foi possível atualizar o perfil da criança.'),
      );
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="care-allergies" className="text-sm font-medium text-ink">
          Alergias
        </label>
        <Input
          id="care-allergies"
          value={allergies}
          onChange={(e) => setAllergies(e.target.value)}
          placeholder="Ex.: Amendoim, lactose, picada de abelha"
          disabled={isSubmitting}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="care-medical" className="text-sm font-medium text-ink">
          Cuidados médicos / medicações
        </label>
        <textarea
          id="care-medical"
          rows={2}
          value={medicalNotes}
          onChange={(e) => setMedicalNotes(e.target.value)}
          placeholder="Ex.: Asma leve, traz bombinha na mochila"
          disabled={isSubmitting}
          className={TEXTAREA_CLASS}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="care-special" className="text-sm font-medium text-ink">
          Necessidades especiais / apoio
        </label>
        <textarea
          id="care-special"
          rows={2}
          value={specialNeeds}
          onChange={(e) => setSpecialNeeds(e.target.value)}
          placeholder="Ex.: Sensibilidade a barulhos altos"
          disabled={isSubmitting}
          className={TEXTAREA_CLASS}
        />
      </div>

      {props.mode === 'team' ? (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="care-default-room" className="text-sm font-medium text-ink">
              Sala padrão (opcional)
            </label>
            <select
              id="care-default-room"
              value={defaultRoomId}
              onChange={(e) => setDefaultRoomId(e.target.value)}
              disabled={isSubmitting}
              className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
            >
              <option value="">Automática pela idade</option>
              {(props.rooms ?? [])
                .filter((r) => r.isActive)
                .map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({room.minAgeYears}–{room.maxAgeYears} anos)
                  </option>
                ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="care-internal-notes" className="text-sm font-medium text-ink">
              Observações internas da equipe
            </label>
            <textarea
              id="care-internal-notes"
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Invisível para os pais..."
              disabled={isSubmitting}
              className={TEXTAREA_CLASS}
            />
          </div>
        </>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={props.onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : 'Salvar cuidados'}
        </Button>
      </div>
    </form>
  );
}

export function ChildCareSheet(props: ChildCareSheetProps) {
  useEffect(() => {
    if (!props.isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') props.onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props]);

  if (!props.isOpen || !props.childPersonId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="child-care-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="child-care-title" className="text-base font-semibold text-ink">
              Alergias e cuidados
            </h2>
            <p className="truncate text-xs text-muted">{props.childName}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar cuidados"
            onClick={props.onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerChildCareForm
            key={`${props.childPersonId}-${props.mode}`}
            {...props}
            childPersonId={props.childPersonId}
          />
        </div>
      </div>
    </div>
  );
}
