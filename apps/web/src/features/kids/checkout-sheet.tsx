import type { KidsCheckinDto } from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getKidsErrorMessage } from './kids-helpers';
import { useCheckoutKidsCheckinMutation } from './kids-hooks';

export interface CheckoutSheetProps {
  isOpen: boolean;
  checkin: KidsCheckinDto | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerCheckout({
  checkin,
  onClose,
  onSaved,
}: {
  checkin: KidsCheckinDto;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const checkoutMutation = useCheckoutKidsCheckinMutation();
  const authorized = checkin.guardians.filter((g) => g.canPickup);
  const [selectedPersonId, setSelectedPersonId] = useState(
    authorized[0]?.guardianPersonId ?? 'other',
  );
  const [customName, setCustomName] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const isOther = selectedPersonId === 'other';
    if (isOther && customName.trim().length < 2) {
      setErrorMessage('Informe o nome de quem retirou a criança.');
      return;
    }

    try {
      await checkoutMutation.mutateAsync({
        checkinId: checkin.id,
        input: isOther
          ? { checkedOutByName: customName.trim() }
          : {
              checkedOutByPersonId: selectedPersonId,
              checkedOutByName: authorized.find((g) => g.guardianPersonId === selectedPersonId)
                ?.fullName,
            },
      });
      onSaved(
        checkin.pickupCode
          ? `Retirada registrada para ${checkin.childFullName} (#${checkin.pickupCode}).`
          : `Retirada registrada para ${checkin.childFullName}.`,
      );
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível registrar a retirada.'));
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

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-ink">Quem está retirando a criança?</p>
        {authorized.map((guardian) => (
          <label
            key={guardian.linkId}
            className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border p-3 text-sm text-ink"
          >
            <input
              type="radio"
              name="pickup-person"
              checked={selectedPersonId === guardian.guardianPersonId}
              onChange={() => setSelectedPersonId(guardian.guardianPersonId)}
              className="h-4 w-4 accent-primary"
            />
            <span className="flex-1">
              <strong>{guardian.fullName}</strong>
              {guardian.phone ? (
                <span className="ml-1 text-xs text-muted">({guardian.phone})</span>
              ) : null}
            </span>
          </label>
        ))}

        <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border p-3 text-sm text-ink">
          <input
            type="radio"
            name="pickup-person"
            checked={selectedPersonId === 'other'}
            onChange={() => setSelectedPersonId('other')}
            className="h-4 w-4 accent-primary"
          />
          <span>Outra pessoa (informar nome)</span>
        </label>

        {selectedPersonId === 'other' ? (
          <Input
            aria-label="Nome de quem retirou"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Nome completo de quem retirou"
          />
        ) : null}
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={checkoutMutation.isPending}>
          {checkoutMutation.isPending ? 'Registrando...' : 'Confirmar retirada'}
        </Button>
      </div>
    </form>
  );
}

export function CheckoutSheet({ isOpen, checkin, onClose, onSaved }: CheckoutSheetProps) {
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
        aria-labelledby="checkout-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="checkout-title" className="text-base font-semibold text-ink">
            Registrar retirada
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar retirada"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <InnerCheckout key={checkin.id} checkin={checkin} onClose={onClose} onSaved={onSaved} />
        </div>
      </div>
    </div>
  );
}
