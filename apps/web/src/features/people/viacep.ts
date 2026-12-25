import {
  BrazilianStateSchema,
  formatBrazilianZipCode,
  type BrazilianState,
} from '@comuniva/shared';
import { z } from 'zod';

const VIACEP_TIMEOUT_MS = 4000;

const ViaCepPayloadSchema = z.object({
  cep: z.string().optional(),
  logradouro: z.string().optional(),
  bairro: z.string().optional(),
  localidade: z.string().optional(),
  uf: z.string().optional(),
  erro: z.union([z.boolean(), z.string()]).optional(),
});

export interface ViaCepAddress {
  addressZipCode: string;
  addressStreet: string | null;
  addressNeighborhood: string | null;
  addressCity: string | null;
  addressState: BrazilianState | null;
}

export type ViaCepLookupResult =
  { status: 'found'; address: ViaCepAddress } | { status: 'not_found' } | { status: 'error' };

export function extractZipCodeDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 8);
}

export async function lookupBrazilianZipCode(
  rawZipCode: string,
  options?: { fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<ViaCepLookupResult> {
  const digits = extractZipCodeDigits(rawZipCode);
  if (digits.length !== 8) {
    return { status: 'not_found' };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? VIACEP_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      return { status: 'error' };
    }

    const json: unknown = await response.json();
    const parsed = ViaCepPayloadSchema.safeParse(json);
    if (!parsed.success) {
      return { status: 'error' };
    }

    if (parsed.data.erro === true || parsed.data.erro === 'true') {
      return { status: 'not_found' };
    }

    const parsedState = parsed.data.uf ? BrazilianStateSchema.safeParse(parsed.data.uf) : null;

    const toNullable = (value?: string): string | null => {
      if (!value) {
        return null;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    return {
      status: 'found',
      address: {
        addressZipCode: formatBrazilianZipCode(parsed.data.cep ?? digits),
        addressStreet: toNullable(parsed.data.logradouro),
        addressNeighborhood: toNullable(parsed.data.bairro),
        addressCity: toNullable(parsed.data.localidade),
        addressState: parsedState?.success ? parsedState.data : null,
      },
    };
  } catch {
    return { status: 'error' };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
