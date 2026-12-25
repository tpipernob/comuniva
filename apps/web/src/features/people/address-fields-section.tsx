import { BRAZILIAN_STATES, type BrazilianState } from '@comuniva/shared';
import { Loader2, MapPin, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { extractZipCodeDigits, lookupBrazilianZipCode } from './viacep';

export interface AddressFormValue {
  addressZipCode: string;
  addressStreet: string;
  addressNumber: string;
  addressComplement: string;
  addressNeighborhood: string;
  addressCity: string;
  addressState: '' | BrazilianState;
}

export interface AddressFieldsSectionProps {
  idPrefix: string;
  value: AddressFormValue;
  disabled?: boolean;
  onChange: (next: AddressFormValue) => void;
}

export function AddressFieldsSection({
  idPrefix,
  value,
  disabled = false,
  onChange,
}: AddressFieldsSectionProps) {
  const [isSearching, setIsSearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'muted' | 'warning';
    text: string;
  } | null>(null);
  const lastLookedUpRef = useRef<string>('');

  async function runZipLookup(rawZip: string) {
    const digits = extractZipCodeDigits(rawZip);
    if (digits.length !== 8 || disabled) {
      return;
    }

    lastLookedUpRef.current = digits;
    setIsSearching(true);
    setStatusMessage(null);

    const result = await lookupBrazilianZipCode(digits);
    setIsSearching(false);

    if (result.status === 'found') {
      onChange({
        ...value,
        addressZipCode: result.address.addressZipCode,
        addressStreet: result.address.addressStreet ?? value.addressStreet,
        addressNeighborhood: result.address.addressNeighborhood ?? value.addressNeighborhood,
        addressCity: result.address.addressCity ?? value.addressCity,
        addressState: result.address.addressState ?? value.addressState,
      });
      setStatusMessage({
        tone: 'muted',
        text: 'Endereço preenchido via ViaCEP. Confira e informe o número/complemento.',
      });
      return;
    }

    if (result.status === 'not_found') {
      setStatusMessage({
        tone: 'warning',
        text: 'CEP não encontrado. Você pode preencher o endereço manualmente.',
      });
      return;
    }

    setStatusMessage({
      tone: 'warning',
      text: 'Não foi possível consultar o ViaCEP agora. Preencha o endereço manualmente.',
    });
  }

  function handleZipChange(raw: string) {
    const digits = extractZipCodeDigits(raw);
    const formatted = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
    onChange({ ...value, addressZipCode: formatted });
    setStatusMessage(null);

    if (digits.length === 8 && digits !== lastLookedUpRef.current) {
      void runZipLookup(digits);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3.5">
      <div className="flex items-center gap-2 text-sm font-medium text-ink">
        <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
        <span>Endereço</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-addressZipCode`} className="text-sm font-medium text-ink">
            CEP
          </label>
          <Input
            id={`${idPrefix}-addressZipCode`}
            inputMode="numeric"
            placeholder="00000-000"
            value={value.addressZipCode}
            onChange={(event) => handleZipChange(event.target.value)}
            disabled={disabled}
            maxLength={12}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={
            disabled || isSearching || extractZipCodeDigits(value.addressZipCode).length !== 8
          }
          onClick={() => void runZipLookup(value.addressZipCode)}
          className="w-full sm:w-auto"
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isSearching ? 'Buscando...' : 'Buscar CEP'}</span>
        </Button>
      </div>

      {statusMessage ? (
        <p
          role="status"
          className={
            statusMessage.tone === 'warning' ? 'text-xs text-amber-700' : 'text-xs text-muted'
          }
        >
          {statusMessage.text}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor={`${idPrefix}-addressStreet`} className="text-sm font-medium text-ink">
            Logradouro
          </label>
          <Input
            id={`${idPrefix}-addressStreet`}
            placeholder="Rua, Avenida..."
            value={value.addressStreet}
            onChange={(event) => onChange({ ...value, addressStreet: event.target.value })}
            disabled={disabled}
            maxLength={150}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-addressNumber`} className="text-sm font-medium text-ink">
            Número
          </label>
          <Input
            id={`${idPrefix}-addressNumber`}
            placeholder="Ex.: 123"
            value={value.addressNumber}
            onChange={(event) => onChange({ ...value, addressNumber: event.target.value })}
            disabled={disabled}
            maxLength={20}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-addressComplement`} className="text-sm font-medium text-ink">
            Complemento
          </label>
          <Input
            id={`${idPrefix}-addressComplement`}
            placeholder="Apto, bloco..."
            value={value.addressComplement}
            onChange={(event) => onChange({ ...value, addressComplement: event.target.value })}
            disabled={disabled}
            maxLength={80}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-addressNeighborhood`}
            className="text-sm font-medium text-ink"
          >
            Bairro
          </label>
          <Input
            id={`${idPrefix}-addressNeighborhood`}
            placeholder="Ex.: Centro"
            value={value.addressNeighborhood}
            onChange={(event) => onChange({ ...value, addressNeighborhood: event.target.value })}
            disabled={disabled}
            maxLength={80}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-addressCity`} className="text-sm font-medium text-ink">
            Cidade
          </label>
          <Input
            id={`${idPrefix}-addressCity`}
            placeholder="Ex.: São Paulo"
            value={value.addressCity}
            onChange={(event) => onChange({ ...value, addressCity: event.target.value })}
            disabled={disabled}
            maxLength={80}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-addressState`} className="text-sm font-medium text-ink">
            UF
          </label>
          <select
            id={`${idPrefix}-addressState`}
            value={value.addressState}
            onChange={(event) =>
              onChange({ ...value, addressState: event.target.value as '' | BrazilianState })
            }
            disabled={disabled}
            className="flex h-11 w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
          >
            <option value="">--</option>
            {BRAZILIAN_STATES.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
