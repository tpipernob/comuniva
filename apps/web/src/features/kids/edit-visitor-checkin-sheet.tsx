import {
  GuardianRelationship,
  UpdateVisitorCheckinSchema,
  type KidsCheckinDto,
  type KidsRoomDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GUARDIAN_RELATIONSHIP_LABELS } from '@/features/people/people-helpers';
import { getKidsErrorMessage } from './kids-helpers';
import { useUpdateVisitorCheckinMutation } from './kids-hooks';

export interface EditVisitorCheckinSheetProps {
  isOpen: boolean;
  checkin: KidsCheckinDto | null;
  rooms: KidsRoomDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50';

function InnerEditVisitorCheckin({
  checkin,
  rooms,
  onClose,
  onSaved,
}: {
  checkin: KidsCheckinDto;
  rooms: KidsRoomDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const updateMutation = useUpdateVisitorCheckinMutation();
  const activeRooms = rooms.filter((r) => r.isActive);
  const primaryGuardian =
    checkin.guardians.find((g) => g.isPrimary) ?? checkin.guardians[0] ?? null;
  const initialAge = checkin.childAgeYears !== null ? String(checkin.childAgeYears) : '';

  const [childFullName, setChildFullName] = useState(checkin.childFullName);
  const [childApproximateAgeYears, setChildApproximateAgeYears] = useState(initialAge);
  const [allergies, setAllergies] = useState(checkin.care.allergies ?? '');
  const [guardianFullName, setGuardianFullName] = useState(primaryGuardian?.fullName ?? '');
  const [guardianPhone, setGuardianPhone] = useState(primaryGuardian?.phone ?? '');
  const [guardianRelationship, setGuardianRelationship] = useState<GuardianRelationship>(
    primaryGuardian?.relationship ?? GuardianRelationship.PARENT,
  );
  const [roomId, setRoomId] = useState(checkin.roomId);
  const [checkinNotes, setCheckinNotes] = useState(checkin.checkinNotes ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const payload: Record<string, unknown> = {
      childFullName,
      allergies,
      roomId,
      checkinNotes,
    };

    if (childApproximateAgeYears !== initialAge) {
      payload.childApproximateAgeYears = childApproximateAgeYears.trim()
        ? Number(childApproximateAgeYears)
        : null;
    }

    if (guardianFullName.trim().length > 0 || primaryGuardian) {
      payload.guardianFullName = guardianFullName;
      payload.guardianPhone = guardianPhone;
      payload.guardianRelationship = guardianRelationship;
    }

    const parsed = UpdateVisitorCheckinSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ checkinId: checkin.id, input: parsed.data });
      onSaved('Dados do visitante atualizados.');
    } catch (error) {
      setErrorMessage(
        getKidsErrorMessage(error, 'Não foi possível atualizar os dados do visitante.'),
      );
    }
  }

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="flex flex-col gap-3"
      noValidate
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="rounded-md border border-border bg-surface-muted/40 p-3">
        <p className="text-sm font-semibold text-ink">#{checkin.pickupCode} · Visitante</p>
        <p className="text-xs text-muted">
          Corrija os dados cadastrados rapidamente durante o culto.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="edit-vis-child-name" className="text-sm font-medium text-ink">
            Nome da criança
          </label>
          <Input
            id="edit-vis-child-name"
            value={childFullName}
            onChange={(e) => setChildFullName(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="edit-vis-age" className="text-sm font-medium text-ink">
            Idade aprox. (anos)
          </label>
          <Input
            id="edit-vis-age"
            type="number"
            min={0}
            max={18}
            value={childApproximateAgeYears}
            onChange={(e) => setChildApproximateAgeYears(e.target.value)}
            placeholder="Ex.: 4"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="edit-vis-allergies" className="text-sm font-medium text-ink">
          Alergias / cuidados (opcional)
        </label>
        <Input
          id="edit-vis-allergies"
          value={allergies}
          onChange={(e) => setAllergies(e.target.value)}
          placeholder="Ex.: Lactose, amendoim"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="edit-vis-guardian-name" className="text-sm font-medium text-ink">
            Nome do responsável
          </label>
          <Input
            id="edit-vis-guardian-name"
            value={guardianFullName}
            onChange={(e) => setGuardianFullName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="edit-vis-guardian-phone" className="text-sm font-medium text-ink">
            WhatsApp / Telefone
          </label>
          <Input
            id="edit-vis-guardian-phone"
            type="tel"
            value={guardianPhone}
            onChange={(e) => setGuardianPhone(e.target.value)}
            placeholder="(11) 99999-0000"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="edit-vis-rel" className="text-sm font-medium text-ink">
            Parentesco
          </label>
          <select
            id="edit-vis-rel"
            value={guardianRelationship}
            onChange={(e) => setGuardianRelationship(e.target.value as GuardianRelationship)}
            className={SELECT_CLASS}
          >
            {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="edit-vis-room" className="text-sm font-medium text-ink">
            Sala
          </label>
          <select
            id="edit-vis-room"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            className={SELECT_CLASS}
          >
            {activeRooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} ({room.minAgeYears}–{room.maxAgeYears})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="edit-vis-notes" className="text-sm font-medium text-ink">
          Observação do check-in (opcional)
        </label>
        <Input
          id="edit-vis-notes"
          value={checkinNotes}
          onChange={(e) => setCheckinNotes(e.target.value)}
          placeholder="Ex.: Trouxe mamadeira na mochila"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-3">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? 'Salvando...' : 'Salvar alterações'}
        </Button>
      </div>
    </form>
  );
}

export function EditVisitorCheckinSheet({
  isOpen,
  checkin,
  rooms,
  onClose,
  onSaved,
}: EditVisitorCheckinSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !checkin) return null;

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
        aria-labelledby="edit-visitor-checkin-title"
        className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="edit-visitor-checkin-title" className="text-base font-semibold text-ink">
            Editar visitante
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar edição de visitante"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <InnerEditVisitorCheckin
            key={checkin.id}
            checkin={checkin}
            rooms={rooms}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
