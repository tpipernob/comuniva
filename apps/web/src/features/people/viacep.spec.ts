import { describe, expect, it, vi } from 'vitest';
import { extractZipCodeDigits, lookupBrazilianZipCode } from './viacep';

describe('viacep helper', () => {
  it('extracts up to 8 numeric digits from raw CEP input', () => {
    expect(extractZipCodeDigits('01001-000')).toBe('01001000');
    expect(extractZipCodeDigits('01.001-000 extra')).toBe('01001000');
    expect(extractZipCodeDigits('1234')).toBe('1234');
  });

  it('returns found with normalized CEP and uppercase UF', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        cep: '01001000',
        logradouro: ' Praça da Sé ',
        bairro: 'Sé',
        localidade: 'São Paulo',
        uf: 'sp',
      }),
    });

    const result = await lookupBrazilianZipCode('01001-000', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://viacep.com.br/ws/01001000/json/',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    );
    expect(result).toEqual({
      status: 'found',
      address: {
        addressZipCode: '01001-000',
        addressStreet: 'Praça da Sé',
        addressNeighborhood: 'Sé',
        addressCity: 'São Paulo',
        addressState: 'SP',
      },
    });
  });

  it('returns not_found when ViaCEP responds with erro: true or invalid digit count', async () => {
    expect(await lookupBrazilianZipCode('123')).toEqual({ status: 'not_found' });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ erro: true }),
    });
    expect(
      await lookupBrazilianZipCode('99999-999', {
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).toEqual({ status: 'not_found' });
  });

  it('returns error on network failure, non-ok HTTP status, or malformed payload', async () => {
    const failingFetch = vi.fn().mockRejectedValue(new Error('Network down'));
    expect(
      await lookupBrazilianZipCode('01001-000', {
        fetchImpl: failingFetch as unknown as typeof fetch,
      }),
    ).toEqual({ status: 'error' });

    const badStatusFetch = vi.fn().mockResolvedValue({ ok: false });
    expect(
      await lookupBrazilianZipCode('01001-000', {
        fetchImpl: badStatusFetch as unknown as typeof fetch,
      }),
    ).toEqual({ status: 'error' });

    const malformedFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logradouro: 123 }),
    });
    expect(
      await lookupBrazilianZipCode('01001-000', {
        fetchImpl: malformedFetch as unknown as typeof fetch,
      }),
    ).toEqual({ status: 'error' });
  });
});
