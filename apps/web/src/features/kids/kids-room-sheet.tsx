import {
  CreateKidsRoomSchema,
  KidsRoomCheckinMode,
  UpdateKidsRoomSchema,
  type KidsRoomDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getKidsErrorMessage } from './kids-helpers';
import { useCreateKidsRoomMutation, useUpdateKidsRoomMutation } from './kids-hooks';

export interface KidsRoomSheetProps {
  isOpen: boolean;
  room: KidsRoomDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerRoomForm({ room, onClose, onSaved }: Omit<KidsRoomSheetProps, 'isOpen'>) {
  const isEditing = room !== null;
  const createMutation = useCreateKidsRoomMutation();
  const updateMutation = useUpdateKidsRoomMutation();

  const [name, setName] = useState(room?.name ?? '');
  const [minAgeYears, setMinAgeYears] = useState(String(room?.minAgeYears ?? 0));
  const [maxAgeYears, setMaxAgeYears] = useState(String(room?.maxAgeYears ?? 2));
  const [displayOrder, setDisplayOrder] = useState(String(room?.displayOrder ?? 10));
  const [capacity, setCapacity] = useState(room?.capacity ? String(room.capacity) : '');
  const [notes, setNotes] = useState(room?.notes ?? '');
  const [checkinMode, setCheckinMode] = useState<KidsRoomCheckinMode>(
    room?.checkinMode ?? KidsRoomCheckinMode.PICKUP_CODE,
  );
  const [isActive, setIsActive] = useState(room?.isActive ?? true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const payload = {
      name,
      minAgeYears: Number(minAgeYears),
      maxAgeYears: Number(maxAgeYears),
      displayOrder: Number(displayOrder),
      capacity: capacity.trim() ? Number(capacity) : null,
      notes,
      checkinMode,
    };

    if (!isEditing) {
      const parsed = CreateKidsRoomSchema.safeParse(payload);
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados da sala.');
        return;
      }
      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Sala criada com sucesso.');
      } catch (error) {
        setErrorMessage(getKidsErrorMessage(error, 'Não foi possível criar a sala.'));
      }
      return;
    }

    const parsed = UpdateKidsRoomSchema.safeParse({ ...payload, isActive });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados da sala.');
      return;
    }
    try {
      await updateMutation.mutateAsync({ id: room.id, input: parsed.data });
      onSaved('Sala atualizada com sucesso.');
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível atualizar a sala.'));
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

      <div className="flex flex-col gap-1.5">
        <label htmlFor="room-name" className="text-sm font-medium text-ink">
          Nome da sala
        </label>
        <Input
          id="room-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Berçário, Jardim"
          disabled={isSubmitting}
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-min-age" className="text-sm font-medium text-ink">
            Idade mínima (anos)
          </label>
          <Input
            id="room-min-age"
            type="number"
            min={0}
            max={18}
            value={minAgeYears}
            onChange={(e) => setMinAgeYears(e.target.value)}
            disabled={isSubmitting}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-max-age" className="text-sm font-medium text-ink">
            Idade máxima (anos)
          </label>
          <Input
            id="room-max-age"
            type="number"
            min={0}
            max={18}
            value={maxAgeYears}
            onChange={(e) => setMaxAgeYears(e.target.value)}
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-order" className="text-sm font-medium text-ink">
            Ordem de exibição
          </label>
          <Input
            id="room-order"
            type="number"
            min={0}
            max={999}
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            disabled={isSubmitting}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-capacity" className="text-sm font-medium text-ink">
            Capacidade (opcional)
          </label>
          <Input
            id="room-capacity"
            type="number"
            min={1}
            max={500}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="Ex.: 15"
            disabled={isSubmitting}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="room-notes" className="text-sm font-medium text-ink">
          Observações (opcional)
        </label>
        <Input
          id="room-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: Corredor esquerdo, sala 2"
          disabled={isSubmitting}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-ink">Modo de check-in</legend>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border p-3 text-sm text-ink">
          <input
            type="radio"
            name="room-checkin-mode"
            value={KidsRoomCheckinMode.PICKUP_CODE}
            checked={checkinMode === KidsRoomCheckinMode.PICKUP_CODE}
            onChange={() => setCheckinMode(KidsRoomCheckinMode.PICKUP_CODE)}
            disabled={isSubmitting}
            className="mt-0.5 h-4 w-4 accent-primary"
          />
          <span className="flex flex-col">
            <strong className="font-medium">Com código de retirada</strong>
            <span className="text-xs text-muted">
              Entrega pelos pais, código #XX e retirada obrigatória (ideal para menores).
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border p-3 text-sm text-ink">
          <input
            type="radio"
            name="room-checkin-mode"
            value={KidsRoomCheckinMode.ATTENDANCE}
            checked={checkinMode === KidsRoomCheckinMode.ATTENDANCE}
            onChange={() => setCheckinMode(KidsRoomCheckinMode.ATTENDANCE)}
            disabled={isSubmitting}
            className="mt-0.5 h-4 w-4 accent-primary"
          />
          <span className="flex flex-col">
            <strong className="font-medium">Chamada (em lote)</strong>
            <span className="text-xs text-muted">
              Entrada em grupo sem código e sem retirada obrigatória (ideal para maiores).
            </span>
          </span>
        </label>
      </fieldset>

      {isEditing ? (
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            disabled={isSubmitting}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          <span>Sala ativa</span>
        </label>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar sala' : 'Criar sala'}
        </Button>
      </div>
    </form>
  );
}

export function KidsRoomSheet({ isOpen, room, onClose, onSaved }: KidsRoomSheetProps) {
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
        aria-labelledby="kids-room-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="kids-room-title" className="text-base font-semibold text-ink">
            {room ? 'Editar sala' : 'Nova sala'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar sala"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <InnerRoomForm
            key={room ? room.id : 'new-room'}
            room={room}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
