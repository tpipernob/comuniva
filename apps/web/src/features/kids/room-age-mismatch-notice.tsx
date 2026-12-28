import type { KidsRoomDto } from '@comuniva/shared';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface RoomAgeMismatchNoticeProps {
  childName?: string;
  ageYears: number;
  selectedRoom: Pick<KidsRoomDto, 'id' | 'name' | 'minAgeYears' | 'maxAgeYears'>;
  suggestedRoom: Pick<KidsRoomDto, 'id' | 'name' | 'minAgeYears' | 'maxAgeYears'> | null;
  confirmLabel: string;
  cancelLabel?: string;
  isPending?: boolean;
  onUseSuggestedRoom?: () => void;
  onConfirmOverride: () => void;
  onCancel: () => void;
}

function formatAgeYears(ageYears: number): string {
  return ageYears === 1 ? '1 ano' : `${ageYears} anos`;
}

export function RoomAgeMismatchNotice({
  childName,
  ageYears,
  selectedRoom,
  suggestedRoom,
  confirmLabel,
  cancelLabel = 'Cancelar',
  isPending = false,
  onUseSuggestedRoom,
  onConfirmOverride,
  onCancel,
}: RoomAgeMismatchNoticeProps) {
  const subject = childName?.trim() ? `${childName.trim()} tem` : 'A criança tem';
  const ageLabel = formatAgeYears(ageYears);
  const selectedRange = `${selectedRoom.minAgeYears}–${selectedRoom.maxAgeYears} anos`;

  return (
    <div
      role="alert"
      className="flex flex-col gap-2.5 rounded-md border border-warning-border bg-warning-bg p-3 text-xs text-warning"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">
          {suggestedRoom
            ? `${subject} ${ageLabel}, mas ${selectedRoom.name} é para ${selectedRange}. A sala sugerida pela idade é ${suggestedRoom.name} (${suggestedRoom.minAgeYears}–${suggestedRoom.maxAgeYears} anos).`
            : `${subject} ${ageLabel} e nenhuma sala ativa cobre essa idade (${selectedRoom.name} é para ${selectedRange}). Deseja confirmar em ${selectedRoom.name} mesmo assim?`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {suggestedRoom && onUseSuggestedRoom ? (
          <Button type="button" size="sm" onClick={onUseSuggestedRoom} disabled={isPending}>
            Usar {suggestedRoom.name}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onConfirmOverride}
          disabled={isPending}
        >
          {confirmLabel}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={isPending}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}
