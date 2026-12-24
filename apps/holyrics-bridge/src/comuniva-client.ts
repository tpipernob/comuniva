import {
  BridgeAckResponseDtoSchema,
  BridgePollResponseDtoSchema,
  type BridgeAckResponseDto,
  type BridgePollInput,
  type BridgePollResponseDto,
  type HolyricsBridgeAlertKind,
} from '@comuniva/shared';

export interface ComunivaClientOptions {
  apiUrl: string;
  bridgeToken: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class ComunivaClient {
  private readonly apiUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: ComunivaClientOptions) {
    this.apiUrl = options.apiUrl.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async poll(input: BridgePollInput): Promise<BridgePollResponseDto> {
    const response = await this.fetchFn(`${this.apiUrl}/api/v1/holyrics-bridge/agent/poll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Token': this.options.bridgeToken,
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Comuniva poll falhou com HTTP ${response.status}`);
    }

    const body: unknown = await response.json();
    return BridgePollResponseDtoSchema.parse(body);
  }

  async ackAlert(alertId: string, kind: HolyricsBridgeAlertKind): Promise<BridgeAckResponseDto> {
    const response = await this.fetchFn(
      `${this.apiUrl}/api/v1/holyrics-bridge/agent/alerts/${encodeURIComponent(alertId)}/ack`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Token': this.options.bridgeToken,
        },
        body: JSON.stringify({ kind }),
        signal: AbortSignal.timeout(this.timeoutMs),
      },
    );

    if (!response.ok) {
      throw new Error(`Comuniva ack falhou com HTTP ${response.status}`);
    }

    const body: unknown = await response.json();
    return BridgeAckResponseDtoSchema.parse(body);
  }
}
