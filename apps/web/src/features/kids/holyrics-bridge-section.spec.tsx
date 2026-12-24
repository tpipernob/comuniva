import {
  ChurchRole,
  HolyricsBridgeConnectionState,
  HolyricsTargetStatus,
  HolyricsTestAlertStatus,
  KidsAlertDisplayMode,
  type HolyricsBridgeDto,
} from '@comuniva/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const BRIDGE_ID = '550e8400-e29b-41d4-a716-446655440070';

function makeBridge(overrides: Partial<HolyricsBridgeDto> = {}): HolyricsBridgeDto {
  return {
    id: BRIDGE_ID,
    churchId: CHURCH_ID,
    name: 'PC Projeção — Auditório',
    tokenPrefix: 'cmv_brg_abc123',
    isActive: true,
    connectionState: HolyricsBridgeConnectionState.ONLINE,
    lastSeenAt: '2026-12-20T12:40:00.000Z',
    lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
    lastErrorMessage: null,
    agentVersion: '0.1.0',
    createdAt: '2026-12-20T11:00:00.000Z',
    updatedAt: '2026-12-20T12:40:00.000Z',
    ...overrides,
  };
}

describe('HolyricsBridgeSection', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('creates a bridge with one-time token modal, sends test alert, rotates token, and toggles active status', async () => {
    vi.stubEnv(
      'VITE_API_URL',
      'https://comuniva-api-857334194532.southamerica-east1.run.app/api/v1',
    );
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    let bridges: HolyricsBridgeDto[] = [];

    const postMock = vi.fn(async (path: string) => {
      if (path === '/holyrics-bridge') {
        const created = makeBridge({
          connectionState: HolyricsBridgeConnectionState.CONNECTING,
          lastSeenAt: null,
          lastHolyricsStatus: HolyricsTargetStatus.UNKNOWN,
        });
        bridges = [created];
        return { bridge: created, plainToken: 'cmv_brg_one_time_secret_token_1' } as never;
      }
      if (path === `/holyrics-bridge/${BRIDGE_ID}/test-alert`) {
        return {
          id: '550e8400-e29b-41d4-a716-446655440080',
          churchId: CHURCH_ID,
          bridgeId: BRIDGE_ID,
          displayMessage: 'Ministério Infantil — Teste de projeção',
          durationSeconds: 15,
          status: HolyricsTestAlertStatus.PENDING,
          displayedAt: null,
          expiresAt: '2026-12-20T12:42:00.000Z',
          createdAt: '2026-12-20T12:40:00.000Z',
        } as never;
      }
      if (path === `/holyrics-bridge/${BRIDGE_ID}/rotate-token`) {
        const rotated = makeBridge({ tokenPrefix: 'cmv_brg_new999' });
        bridges = [rotated];
        return { bridge: rotated, plainToken: 'cmv_brg_rotated_secret_token_2' } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string, body: unknown) => {
      if (path === `/holyrics-bridge/${BRIDGE_ID}`) {
        const nextActive = (body as { isActive: boolean }).isActive;
        const updated = makeBridge({
          isActive: nextActive,
          connectionState: nextActive
            ? HolyricsBridgeConnectionState.ONLINE
            : HolyricsBridgeConnectionState.REVOKED,
        });
        bridges = [updated];
        return updated as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: true,
            canOperateKids: true,
            canViewAlerts: true,
            canEditAlertSettings: true,
            role: null,
          } as never;
        }
        if (path === '/kids/sessions' || path === '/kids/sessions?includeActiveDetail=true')
          return { data: [] } as never;
        if (path === '/kids/rooms') return { data: [] } as never;
        if (path === '/kids/team') return { members: [], eligiblePeople: [] } as never;
        if (path === '/kids/settings') {
          return {
            churchId: CHURCH_ID,
            alertDisplayMode: KidsAlertDisplayMode.CODE_ONLY,
            alertPrefix: 'Ministério Infantil',
            alertDefaultDurationSeconds: 20,
            updatedAt: null,
          } as never;
        }
        if (path === '/holyrics-bridge') return { data: bridges } as never;
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/kids'], authClient: fakeAuth.authClient, apiClient });

    await user.click(await screen.findByRole('button', { name: 'Configuração' }));
    expect(await screen.findByText('Integração Holyrics (ADMIN)')).toBeInTheDocument();

    // Create bridge → one-time token modal + .env snippet
    await user.type(screen.getByLabelText('Nome da ponte Holyrics'), 'PC Projeção — Auditório');
    await user.click(screen.getByRole('button', { name: 'Nova ponte' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('cmv_brg_one_time_secret_token_1')).toBeInTheDocument();
    expect(within(dialog).getByText(/uma única vez/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /COMUNIVA_API_URL=https:\/\/comuniva-api-857334194532\.southamerica-east1\.run\.app/,
      ),
    ).toBeInTheDocument();
    expect(dialog.textContent).not.toContain('onrender.com');
    expect(
      within(dialog).getByText(/COMUNIVA_BRIDGE_TOKEN=cmv_brg_one_time_secret_token_1/),
    ).toBeInTheDocument();

    // Close clears plainToken from view
    await user.click(within(dialog).getByRole('button', { name: 'Entendi, já copiei' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('cmv_brg_one_time_secret_token_1')).not.toBeInTheDocument();

    // Send test alert
    await user.click(await screen.findByRole('button', { name: 'Enviar aviso de teste' }));
    expect(await screen.findByText(/Aviso de teste enviado/)).toBeInTheDocument();

    // Rotate token
    await user.click(screen.getByRole('button', { name: 'Rotacionar token' }));
    const rotateDialog = await screen.findByRole('dialog');
    expect(within(rotateDialog).getByText('cmv_brg_rotated_secret_token_2')).toBeInTheDocument();
    await user.click(within(rotateDialog).getByRole('button', { name: 'Entendi, já copiei' }));

    // Deactivate
    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/holyrics-bridge/${BRIDGE_ID}`,
        { isActive: false },
        expect.anything(),
      );
    });
    expect(await screen.findByText('Revogada')).toBeInTheDocument();

    // Reactivate
    await user.click(screen.getByRole('button', { name: 'Reativar' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/holyrics-bridge/${BRIDGE_ID}`,
        { isActive: true },
        expect.anything(),
      );
    });
  });
});
