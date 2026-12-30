import { KidsAlertReason, type KidsCheckinDto } from '@comuniva/shared';
import { Monitor, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KIDS_ALERT_REASON_LABELS, getKidsErrorMessage } from './kids-helpers';
import { useTriggerKidsAlertMutation } from './kids-hooks';

export interface TriggerAlertSheetProps {
  isOpen: boolean;
  checkin: KidsCheckinDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerTriggerAlert({
  checkin,
  onClose,
  onSaved,
}: {
  checkin: KidsCheckinDto;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const mutation = useTriggerKidsAlertMutation();
  const [reason, setReason] = useState<KidsAlertReason>(KidsAlertReason.CRYING);
  const [internalNote, setInternalNote] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      const alert = await mutation.mutateAsync({
        checkinId: checkin.id,
        input: {
          reason,
          internalNote: internalNote.trim() || null,
        },
      });
      onSaved(`Aviso enviado para o telão: "${alert.displayMessage}"`);
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível enviar o aviso.'));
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

      <div className="rounded-md border border-border bg-surface-muted/40 p-3">
        <p className="text-sm font-semibold text-ink">
          {checkin.pickupCode
            ? `#${checkin.pickupCode} · ${checkin.childFullName}`
            : checkin.childFullName}
        </p>
        <p className="text-xs text-muted">Sala: {checkin.roomName}</p>
      </div>

      <Alert variant="neutral">
        Envia um aviso de chamada para o telão da igreja e a Central de Avisos. Por privacidade, o
        motivo interno e o sobrenome da criança nunca aparecem no telão.
      </Alert>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="alert-reason" className="text-sm font-medium text-ink">
          Motivo interno (apenas equipe)
        </label>
        <select
          id="alert-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value as KidsAlertReason)}
          className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {Object.entries(KIDS_ALERT_REASON_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="alert-note" className="text-sm font-medium text-ink">
          Observação interna (opcional)
        </label>
        <Input
          id="alert-note"
          value={internalNote}
          onChange={(e) => setInternalNote(e.target.value)}
          placeholder="Ex.: Chorando bastante há 5 minutos"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Enviando...' : 'Chamar pais no telão'}
        </Button>
      </div>
    </form>
  );
}

export function TriggerAlertSheet({ isOpen, checkin, onClose, onSaved }: TriggerAlertSheetProps) {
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
        aria-labelledby="trigger-alert-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="trigger-alert-title" className="text-base font-semibold text-ink">
              Chamar pais no telão da igreja
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar aviso"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <InnerTriggerAlert
            key={checkin.id}
            checkin={checkin}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
