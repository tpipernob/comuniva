import { describe, expect, it } from 'vitest';
import { loadBridgeConfig } from './config';

const BASE_ENV = {
  COMUNIVA_BRIDGE_TOKEN: 'cmv_brg_test_token_123456',
  HOLYRICS_API_TOKEN: 'holyrics-local-secret',
};

describe('loadBridgeConfig', () => {
  it('strips trailing slashes and /api/v1 suffix from COMUNIVA_API_URL', () => {
    const withSlash = loadBridgeConfig({
      ...BASE_ENV,
      COMUNIVA_API_URL: 'https://comuniva-api-857334194532.southamerica-east1.run.app/',
    });
    expect(withSlash.comunivaApiUrl).toBe(
      'https://comuniva-api-857334194532.southamerica-east1.run.app',
    );

    const withApiPrefix = loadBridgeConfig({
      ...BASE_ENV,
      COMUNIVA_API_URL: 'https://comuniva-api-857334194532.southamerica-east1.run.app/api/v1/',
    });
    expect(withApiPrefix.comunivaApiUrl).toBe(
      'https://comuniva-api-857334194532.southamerica-east1.run.app',
    );
  });

  it('accepts COMUNAR_API_URL and COMUNAR_BRIDGE_TOKEN as aliases for COMUNIVA_*', () => {
    const config = loadBridgeConfig({
      COMUNAR_API_URL: 'https://comuniva-api-857334194532.southamerica-east1.run.app/api/v1/',
      COMUNAR_BRIDGE_TOKEN: 'cmv_brg_alias_token_123456',
      HOLYRICS_API_TOKEN: 'holyrics-local-secret',
    });

    expect(config.comunivaApiUrl).toBe(
      'https://comuniva-api-857334194532.southamerica-east1.run.app',
    );
    expect(config.comunivaBridgeToken).toBe('cmv_brg_alias_token_123456');
  });
});
