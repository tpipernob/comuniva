import {
  ChurchRole,
  HolyricsBridgeConnectionState,
  HolyricsTargetStatus,
  KidsAlertDisplayMode,
  KidsAlertStatus,
  KidsTeamRole,
  type KidsAlertDto,
} from '@comuniva/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const ALERT_ID = '550e8400-e29b-41d4-a716-446655440060';

const MEDIA_ALERT: KidsAlertDto = {
  id: ALERT_ID,
  churchId: CHURCH_ID,
  sessionId: '550e8400-e29b-41d4-a716-446655440040',
  checkinId: '550e8400-e29b-41d4-a716-446655440050',
  roomId: '550e8400-e29b-41d4-a716-446655440030',
  roomName: 'Jardim',
  pickupCode: '04',
  reason: null,
  internalNote: null,
  displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
  displayModeSnapshot: KidsAlertDisplayMode.CODE_ONLY,
  durationSeconds: 20,
  status: KidsAlertStatus.PENDING,
  triggeredAt: '2026-12-20T12:40:00.000Z',
  displayedAt: null,
  displayedBySource: null,
  resolvedAt: null,
};

describe('KidsAlertsPage (/kids/alerts)', () => {
  it('renders pending alerts without internal notes for MEDIA and marks alert as displayed and resolved', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('media@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });

    const patchMock = vi.fn(async (path: string) => {
      if (path === `/kids/alerts/${ALERT_ID}/display`) {
        return { ...MEDIA_ALERT, status: KidsAlertStatus.DISPLAYED } as never;
      }
      if (path === `/kids/alerts/${ALERT_ID}/resolve`) {
        return { ...MEDIA_ALERT, status: KidsAlertStatus.RESOLVED } as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/kids/me/access') {
          return {
            canManageKids: false,
            canOperateKids: false,
            canViewAlerts: true,
            canEditAlertSettings: false,
            role: KidsTeamRole.MEDIA,
          } as never;
        }
        if (path.startsWith('/kids/alerts')) {
          return { data: [MEDIA_ALERT] } as never;
        }
        if (path === '/holyrics-bridge/status') {
          return {
            overallState: HolyricsBridgeConnectionState.ONLINE,
            activeCount: 1,
            onlineCount: 1,
            bridges: [
              {
                id: '550e8400-e29b-41d4-a716-446655440070',
                name: 'PC Projeção',
                connectionState: HolyricsBridgeConnectionState.ONLINE,
                lastSeenAt: '2026-12-20T12:40:00.000Z',
                lastHolyricsStatus: HolyricsTargetStatus.CONNECTED,
                lastErrorMessage: null,
                agentVersion: '0.1.0',
              },
            ],
            serverTime: '2026-12-20T12:40:05.000Z',
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/kids/alerts'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByText('Ministério Infantil (Jardim) — Código #04, favor comparecer'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Telão e Holyrics' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Ativar alerta sonoro|Som ativo/i }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText('Telão Holyrics: Conectado')).toBeInTheDocument();
    expect(screen.queryByText(/Uso interno/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Marcar exibido' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/kids/alerts/${ALERT_ID}/display`,
        undefined,
        expect.anything(),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Atendido' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/kids/alerts/${ALERT_ID}/resolve`,
        undefined,
        expect.anything(),
      );
    });
  });

  it('shows restricted access view and skips alert requests for regular members without kids access', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('member@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/kids/me/access') {
        return {
          canManageKids: false,
          canOperateKids: false,
          canViewAlerts: false,
          canEditAlertSettings: false,
          role: null,
        } as never;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/kids/alerts'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Acesso restrito')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Ativar alerta sonoro|Som ativo/i }),
    ).not.toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalledWith(
      expect.stringMatching(/^\/kids\/alerts/),
      expect.anything(),
    );
    expect(getMock).not.toHaveBeenCalledWith('/holyrics-bridge/status', expect.anything());
  });

  it('shows Telão e Holyrics tab for ADMIN and saves screen privacy settings', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const patchMock = vi.fn(async (path: string, body: unknown) => {
      if (path === '/kids/settings') {
        return {
          churchId: CHURCH_ID,
          alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
          alertPrefix: 'Ministério Infantil',
          alertDefaultDurationSeconds: 20,
          ...(body as object),
        } as never;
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
            hasKidsDependents: false,
            role: KidsTeamRole.LEADER,
          } as never;
        }
        if (path.startsWith('/kids/alerts')) return { data: [] } as never;
        if (path === '/kids/settings') {
          return {
            churchId: CHURCH_ID,
            alertDisplayMode: KidsAlertDisplayMode.CODE_ONLY,
            alertPrefix: 'Ministério Infantil',
            alertDefaultDurationSeconds: 20,
          } as never;
        }
        if (path === '/holyrics-bridge/status') {
          return {
            overallState: HolyricsBridgeConnectionState.OFFLINE,
            activeCount: 0,
            onlineCount: 0,
            bridges: [],
            serverTime: '2026-12-20T12:40:05.000Z',
          } as never;
        }
        if (path === '/holyrics-bridge/bridges') return { data: [] } as never;
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/kids/alerts'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    const settingsTab = await screen.findByRole('tab', { name: 'Telão e Holyrics' });
    await user.click(settingsTab);
    expect(await screen.findByText('Privacidade do Telão (ADMIN)')).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText('Modo de exibição'),
      KidsAlertDisplayMode.CODE_AND_FIRST_NAME,
    );
    await user.click(screen.getByRole('button', { name: 'Salvar privacidade' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        '/kids/settings',
        expect.objectContaining({ alertDisplayMode: KidsAlertDisplayMode.CODE_AND_FIRST_NAME }),
        expect.anything(),
      );
    });
  });
});
