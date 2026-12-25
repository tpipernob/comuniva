import {
  ChurchRole,
  GuardianRelationship,
  KidsAlertStatus,
  KidsCheckinStatus,
  KidsSessionStatus,
  PersonAffiliation,
} from '@comuniva/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
  renderAuthApp,
} from '@/features/auth/auth-test-utils';
import type { ApiClient } from '@/lib/api-client';

const CHILD_ID = '550e8400-e29b-41d4-a716-446655440021';
const ROOM_ID = '550e8400-e29b-41d4-a716-446655440030';
const SESSION_ID = '550e8400-e29b-41d4-a716-446655440040';
const CHECKIN_ID = '550e8400-e29b-41d4-a716-446655440050';
const ALERT_ID = '550e8400-e29b-41d4-a716-446655440060';

describe('HomePage (/)', () => {
  it('shows active kids alert banner and room/code badge for ADMIN who also has a child in a room', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin-pai@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/worship-scheduling/schedules')) {
          return { data: [], initialDetail: null } as never;
        }
        if (path === '/kids/sessions') {
          return { data: [] } as never;
        }
        if (path === '/holyrics-bridge/status') {
          return {
            overallState: 'OFFLINE',
            activeCount: 0,
            onlineCount: 0,
            bridges: [],
            serverTime: '2026-12-20T12:40:00.000Z',
          } as never;
        }
        if (path === '/people/me/dependents') {
          return {
            data: [
              {
                linkId: '550e8400-e29b-41d4-a716-446655440090',
                dependentPersonId: CHILD_ID,
                fullName: 'Pedro Henrique Silva',
                displayName: 'Pedro',
                birthDate: '2022-05-10',
                gender: null,
                phone: null,
                affiliation: PersonAffiliation.CHURCH,
                relationship: GuardianRelationship.PARENT,
                isPrimary: true,
                canPickup: true,
                isActive: true,
                coGuardians: [],
              },
            ],
          } as never;
        }
        if (path === '/kids/me/checkins') {
          return {
            activeCheckins: [
              {
                id: CHECKIN_ID,
                sessionId: SESSION_ID,
                sessionTitle: 'Culto Domingo Manhã',
                sessionDate: '2026-12-20',
                sessionStartTime: '09:30',
                sessionStatus: KidsSessionStatus.OPEN,
                childPersonId: CHILD_ID,
                childFullName: 'Pedro Henrique Silva',
                childDisplayName: 'Pedro',
                roomId: ROOM_ID,
                roomName: 'Jardim',
                pickupNumber: 4,
                pickupCode: '04',
                status: KidsCheckinStatus.CHECKED_IN,
                droppedOffByName: 'Carlos Silva',
                checkedInAt: '2026-12-20T12:30:00.000Z',
                checkedOutByName: null,
                checkedOutAt: null,
                checkinNotes: null,
                care: { allergies: 'Amendoim', medicalNotes: null, specialNeeds: null },
                activeAlert: {
                  id: ALERT_ID,
                  status: KidsAlertStatus.PENDING,
                  displayMessage: 'Ministério Infantil (Jardim) — Código #04, favor comparecer',
                  triggeredAt: '2026-12-20T12:40:00.000Z',
                  displayedAt: null,
                },
              },
            ],
            recentCheckouts: [],
            children: [],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('A equipe do Infantil está chamando você!')).toBeInTheDocument();
    expect(screen.getByText('Jardim · #04')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver no Infantil' })).toHaveAttribute(
      'href',
      '/kids?tab=my-kids',
    );
    expect(screen.getByRole('link', { name: 'Ver sala e código' })).toHaveAttribute(
      'href',
      '/kids?tab=my-kids',
    );
  });

  it('hides Kids entries and avoids kids session/check-in queries for MEMBER without kids relation', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/worship-scheduling/schedules')) {
        return { data: [], initialDetail: null } as never;
      }
      if (path === '/kids/me/access') {
        return {
          canManageKids: false,
          canOperateKids: false,
          canViewAlerts: false,
          canEditAlertSettings: false,
          hasKidsDependents: false,
          role: null,
        } as never;
      }
      if (path === '/people/me/dependents') {
        return { data: [] } as never;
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

    renderAuthApp({ initialEntries: ['/'], authClient: fakeAuth.authClient, apiClient });

    expect(await screen.findByText('Pronto para o próximo culto')).toBeInTheDocument();
    expect(screen.queryByText('Ministério Infantil')).not.toBeInTheDocument();
    expect(screen.queryByText('Check-in')).not.toBeInTheDocument();
    expect(screen.queryByText('Avisos')).not.toBeInTheDocument();

    const paths = getMock.mock.calls.map(([path]) => path);
    expect(paths).not.toContain('/kids/sessions');
    expect(paths).not.toContain('/kids/me/checkins');
  });
});
