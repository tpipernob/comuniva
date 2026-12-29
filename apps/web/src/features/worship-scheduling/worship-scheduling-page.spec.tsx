import {
  ChurchRole,
  PersonGender,
  SolverOptionKey,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipPairMode,
  WorshipScheduleStatus,
  WorshipSkillPriority,
  WorshipSlotGender,
  WorshipTeamRole,
  type MyWorshipTeamResponseDto,
  type WorshipConstraintDto,
  type WorshipFunctionDto,
  type WorshipScheduleDetailDto,
  type WorshipScheduleSummaryDto,
  type WorshipSolverOptionDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';
import { screen, waitFor, within } from '@testing-library/react';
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
const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440100';
const SERVICE_ID = '550e8400-e29b-41d4-a716-446655440200';
const FN_MINISTER_ID = '550e8400-e29b-41d4-a716-446655440301';
const FN_GUITAR_ID = '550e8400-e29b-41d4-a716-446655440302';
const MEMBER_LEADER_ID = '550e8400-e29b-41d4-a716-446655440401';
const MEMBER_GUITAR_ID = '550e8400-e29b-41d4-a716-446655440402';

const FUNCTIONS: WorshipFunctionDto[] = [
  {
    id: FN_MINISTER_ID,
    churchId: CHURCH_ID,
    name: 'Ministro de Louvor',
    slug: 'ministro-de-louvor',
    category: WorshipFunctionCategory.MINISTER,
    displayOrder: 10,
    isActive: true,
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
  },
  {
    id: FN_GUITAR_ID,
    churchId: CHURCH_ID,
    name: 'Violão',
    slug: 'violao',
    category: WorshipFunctionCategory.INSTRUMENT,
    displayOrder: 30,
    isActive: true,
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
  },
];

const MEMBERS: WorshipTeamMemberPublicDto[] = [
  {
    id: MEMBER_LEADER_ID,
    churchId: CHURCH_ID,
    personId: '550e8400-e29b-41d4-a716-446655440501',
    person: {
      id: '550e8400-e29b-41d4-a716-446655440501',
      fullName: 'Carlos Líder',
      displayName: 'Carlão',
      gender: PersonGender.MALE,
      isActive: true,
      hasLinkedUser: true,
    },
    role: WorshipTeamRole.LEADER,
    isActive: true,
    skills: [
      {
        id: '550e8400-e29b-41d4-a716-446655440601',
        functionId: FN_MINISTER_ID,
        functionName: 'Ministro de Louvor',
        functionSlug: 'ministro-de-louvor',
        functionCategory: WorshipFunctionCategory.MINISTER,
        priority: WorshipSkillPriority.PRIMARY,
      },
    ],
    allowedCombinations: [],
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
  },
  {
    id: MEMBER_GUITAR_ID,
    churchId: CHURCH_ID,
    personId: '550e8400-e29b-41d4-a716-446655440502',
    person: {
      id: '550e8400-e29b-41d4-a716-446655440502',
      fullName: 'Lucas Membro',
      displayName: 'Lucas',
      gender: PersonGender.MALE,
      isActive: true,
      hasLinkedUser: true,
    },
    role: WorshipTeamRole.MEMBER,
    isActive: true,
    skills: [
      {
        id: '550e8400-e29b-41d4-a716-446655440602',
        functionId: FN_GUITAR_ID,
        functionName: 'Violão',
        functionSlug: 'violao',
        functionCategory: WorshipFunctionCategory.INSTRUMENT,
        priority: WorshipSkillPriority.PRIMARY,
      },
    ],
    allowedCombinations: [],
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
  },
];

function makeScheduleSummary(
  status: WorshipScheduleStatus = WorshipScheduleStatus.COLLECTING,
): WorshipScheduleSummaryDto {
  return {
    id: SCHEDULE_ID,
    churchId: CHURCH_ID,
    year: 2026,
    month: 5,
    status,
    constraintDeadlineAt: '2026-04-25T23:59:00.000Z',
    notes: 'Chegar 30 min antes',
    publishedAt: status === WorshipScheduleStatus.PUBLISHED ? '2026-04-26T12:00:00.000Z' : null,
    serviceCount: 1,
    constraintCount: 0,
    requiredSlotCount: 2,
    assignedCount: status === WorshipScheduleStatus.PUBLISHED ? 2 : 0,
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
  };
}

function makeDetail(
  status: WorshipScheduleStatus,
  assignmentsCount: number,
  constraints: WorshipConstraintDto[] = [],
  hardViolationMessage?: string,
): WorshipScheduleDetailDto {
  const assignments =
    assignmentsCount > 0
      ? [
          {
            id: '550e8400-e29b-41d4-a716-446655440701',
            serviceId: SERVICE_ID,
            functionId: FN_MINISTER_ID,
            functionName: 'Ministro de Louvor',
            functionCategory: WorshipFunctionCategory.MINISTER,
            functionDisplayOrder: 10,
            teamMemberId: MEMBER_LEADER_ID,
            personId: MEMBERS[0]!.personId,
            memberName: 'Carlão',
            memberGender: PersonGender.MALE,
          },
          ...(assignmentsCount > 1
            ? [
                {
                  id: '550e8400-e29b-41d4-a716-446655440702',
                  serviceId: SERVICE_ID,
                  functionId: FN_GUITAR_ID,
                  functionName: 'Violão',
                  functionCategory: WorshipFunctionCategory.INSTRUMENT,
                  functionDisplayOrder: 30,
                  teamMemberId: MEMBER_GUITAR_ID,
                  personId: MEMBERS[1]!.personId,
                  memberName: 'Lucas',
                  memberGender: PersonGender.MALE,
                },
              ]
            : []),
        ]
      : [];

  return {
    schedule: {
      ...makeScheduleSummary(status),
      constraintCount: constraints.length,
      assignedCount: assignments.length,
    },
    services: [
      {
        id: SERVICE_ID,
        scheduleId: SCHEDULE_ID,
        title: 'Culto Domingo Noite',
        serviceDate: '2026-05-03',
        startTime: '19:00',
        notes: 'Santa Ceia',
        slots: [
          {
            id: '550e8400-e29b-41d4-a716-446655440801',
            functionId: FN_MINISTER_ID,
            functionName: 'Ministro de Louvor',
            functionCategory: WorshipFunctionCategory.MINISTER,
            functionDisplayOrder: 10,
            vocalGender: WorshipSlotGender.ANY,
            requiredCount: 1,
          },
        ],
        assignments,
      },
    ],
    constraints,
    diagnostics:
      status === WorshipScheduleStatus.PUBLISHED || assignments.length > 0 || hardViolationMessage
        ? {
            unfilledSlots: [],
            hardViolations: hardViolationMessage
              ? [
                  {
                    code: 'UNAVAILABLE_HARD',
                    message: hardViolationMessage,
                    serviceId: SERVICE_ID,
                    teamMemberId: MEMBER_GUITAR_ID,
                  },
                ]
              : [],
            softViolations: [],
            warnings: [],
            suggestions: [],
            memberWorkloads: [],
          }
        : null,
  };
}

describe('WorshipSchedulingPage (/worship/schedules)', () => {
  it('shows friendly message for non-members without firing scheduling API calls', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('fora@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myRes: MyWorshipTeamResponseDto = { membership: null, canManage: false };

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/worship-team/me') return myRes as never;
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
      throw new Error(`Unexpected GET ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/worship/schedules'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByText(
        'Sua conta ainda não está vinculada como membro ativo da equipe de louvor.',
      ),
    ).toBeInTheDocument();
    const paths = getMock.mock.calls.map(([path]) => path);
    expect(paths.some((p) => p.startsWith('/worship-scheduling'))).toBe(false);
  });

  it('lets active member view visual deadline, add PAIR_WITH_MEMBER constraint, hide draft in COLLECTING, and copy PUBLISHED schedule to WhatsApp', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myRes: MyWorshipTeamResponseDto = { membership: MEMBERS[1]!, canManage: false };

    let currentStatus: WorshipScheduleStatus = WorshipScheduleStatus.COLLECTING;
    const myConstraints: WorshipConstraintDto[] = [];

    const writeTextMock = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const postMock = vi.fn(async (path: string) => {
      if (path.endsWith('/constraints')) {
        const created: WorshipConstraintDto = {
          id: '550e8400-e29b-41d4-a716-446655440901',
          scheduleId: SCHEDULE_ID,
          teamMemberId: MEMBER_GUITAR_ID,
          memberName: 'Lucas',
          type: WorshipConstraintType.PAIR_WITH_MEMBER,
          severity: WorshipConstraintSeverity.SOFT,
          serviceId: null,
          serviceTitle: null,
          serviceDate: null,
          startTime: null,
          maxServices: null,
          targetTeamMemberId: MEMBER_LEADER_ID,
          targetMemberName: 'Carlão',
          pairMode: WorshipPairMode.DEPENDENCY,
          reason: 'Carona',
          createdAt: '2026-04-02T12:00:00.000Z',
          updatedAt: '2026-04-02T12:00:00.000Z',
        };
        myConstraints.push(created);
        return created as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/worship-team/me') return myRes as never;
        if (path === '/worship-team/members?isActive=true') return { data: MEMBERS } as never;
        if (
          path === '/worship-scheduling/schedules' ||
          path === '/worship-scheduling/schedules?includeLatestDetail=true'
        ) {
          return { data: [makeScheduleSummary(currentStatus)] } as never;
        }
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}`) {
          return makeDetail(
            currentStatus,
            currentStatus === WorshipScheduleStatus.PUBLISHED ? 2 : 0,
            myConstraints,
          ) as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    const { rerender } = renderAuthApp({
      initialEntries: ['/worship/schedules'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText(/Prazo visual para restrições:/i)).toBeInTheDocument();
    expect(await screen.findByText('Escala em montagem pela liderança')).toBeInTheDocument();

    // Add PAIR_WITH_MEMBER (SOFT / DEPENDENCY)
    await user.click(screen.getByRole('button', { name: 'Nova restrição' }));
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      within(dialog).getByLabelText('Tipo *'),
      WorshipConstraintType.PAIR_WITH_MEMBER,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Preferência' }));
    await user.selectOptions(within(dialog).getByLabelText('Colega vinculado *'), MEMBER_LEADER_ID);
    await user.selectOptions(
      within(dialog).getByLabelText('Modo do vínculo *'),
      WorshipPairMode.DEPENDENCY,
    );
    await user.type(within(dialog).getByLabelText('Motivo / observação (opcional)'), 'Carona');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar restrição' }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Só vou se X for: Carlão')).toBeInTheDocument();

    // Simulate schedule becoming PUBLISHED and reloading page
    currentStatus = WorshipScheduleStatus.PUBLISHED;
    rerender(<div />);
    renderAuthApp({
      initialEntries: ['/worship/schedules'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByRole('button', { name: 'Copiar mês p/ WhatsApp' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copiar mês p/ WhatsApp' }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('*Escala de Louvor — Maio/2026*'),
      );
      expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('_Obs.: Santa Ceia_'));
    });
  });

  it('lets WorshipTeamRole.LEADER manage month, generate solver A/B/C, apply option, edit manually with non-blocking alert, and publish', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myRes: MyWorshipTeamResponseDto = { membership: MEMBERS[0]!, canManage: true };

    let currentDetail = makeDetail(WorshipScheduleStatus.COLLECTING, 0);

    const solverOptionA: WorshipSolverOptionDto = {
      optionKey: SolverOptionKey.A,
      label: 'Opção A — Equilibrada (Recomendada)',
      description: 'Equilibra a carga mensal sem penalizar cultos seguidos.',
      assignments: [
        { serviceId: SERVICE_ID, functionId: FN_MINISTER_ID, teamMemberId: MEMBER_LEADER_ID },
      ],
      diagnostics: {
        unfilledSlots: [],
        hardViolations: [],
        softViolations: [],
        warnings: [],
        suggestions: [],
        memberWorkloads: [],
      },
      scoreBreakdown: {
        unfilledCount: 0,
        hardViolationCount: 0,
        softViolationCount: 0,
        secondaryCount: 0,
        doubleDutyCount: 0,
        maxWorkloadSpread: 0,
      },
    };

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/worship-team/me') return myRes as never;
        if (path === '/worship-team/functions?isActive=true') return { data: FUNCTIONS } as never;
        if (path === '/worship-team/members?isActive=true') return { data: MEMBERS } as never;
        if (path === '/worship-scheduling/default-slots') return { data: [] } as never;
        if (
          path === '/worship-scheduling/schedules' ||
          path === '/worship-scheduling/schedules?includeLatestDetail=true'
        ) {
          return { data: [currentDetail.schedule] } as never;
        }
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}`) {
          return currentDetail as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(async (path: string) => {
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}/generate`) {
          return { options: [solverOptionA] } as never;
        }
        if (
          path === `/worship-scheduling/schedules/${SCHEDULE_ID}/services/${SERVICE_ID}/assignments`
        ) {
          currentDetail = makeDetail(
            WorshipScheduleStatus.COLLECTING,
            2,
            [],
            'Lucas foi escalado(a) em Culto Domingo Noite apesar da indisponibilidade obrigatória.',
          );
          return {
            service: currentDetail.services[0]!,
            diagnostics: currentDetail.diagnostics!,
          } as never;
        }
        throw new Error(`Unexpected POST ${path}`);
      }) as ApiClient['post'],
      put: vi.fn(async (path: string) => {
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}/assignments`) {
          currentDetail = makeDetail(WorshipScheduleStatus.COLLECTING, 1);
          return currentDetail as never;
        }
        throw new Error(`Unexpected PUT ${path}`);
      }) as ApiClient['put'],
      patch: vi.fn(async (path: string) => {
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}`) {
          currentDetail = {
            ...currentDetail,
            schedule: {
              ...currentDetail.schedule,
              status: WorshipScheduleStatus.PUBLISHED,
            },
          };
          return currentDetail as never;
        }
        if (
          path.startsWith(
            `/worship-scheduling/schedules/${SCHEDULE_ID}/services/${SERVICE_ID}/assignments/`,
          )
        ) {
          return {
            service: currentDetail.services[0]!,
            diagnostics: currentDetail.diagnostics ?? {
              unfilledSlots: [],
              hardViolations: [],
              softViolations: [],
              warnings: [],
              suggestions: [],
              memberWorkloads: [],
            },
          } as never;
        }
        throw new Error(`Unexpected PATCH ${path}`);
      }) as ApiClient['patch'],
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/worship/schedules'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    await user.click(await screen.findByRole('tab', { name: 'Montar Escala' }));
    await user.click(screen.getByRole('button', { name: 'Gerar opções (A / B / C)' }));

    expect(await screen.findByText('Opção A — Equilibrada (Recomendada)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Usar Opção A' }));
    expect(await screen.findByText(/Opção A aplicada à escala/i)).toBeInTheDocument();

    // Manual conflicting assignment shows non-blocking alert
    await user.selectOptions(
      screen.getByLabelText('Função para adicionar em Culto Domingo Noite'),
      FN_GUITAR_ID,
    );
    await user.click(screen.getByRole('button', { name: 'Membro para adicionar em Culto Domingo Noite' }));
    await user.click(await screen.findByRole('option', { name: /Lucas/i }));
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));

    expect(
      await screen.findByText(
        'Lucas foi escalado(a) em Culto Domingo Noite apesar da indisponibilidade obrigatória.',
      ),
    ).toBeInTheDocument();

    // Inline "Trocar" calls PATCH on the assignment endpoint
    await user.click(screen.getByRole('button', { name: 'Trocar Carlão em Ministro de Louvor' }));
    await user.click(screen.getByRole('button', { name: /Mostrar outras pessoas \(exceção\)/i }));
    await user.click(screen.getByRole('option', { name: /Lucas/i }));
    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith(
        `/worship-scheduling/schedules/${SCHEDULE_ID}/services/${SERVICE_ID}/assignments/550e8400-e29b-41d4-a716-446655440701`,
        { teamMemberId: MEMBER_GUITAR_ID },
        expect.anything(),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Publicar escala' }));
    expect(await screen.findByText('Publicada')).toBeInTheDocument();
  });

  it('supports multi-select unavailable services with invert/select-all/clear, disabled already-registered items, owner switch reset, and individual edit', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myRes: MyWorshipTeamResponseDto = { membership: MEMBERS[0]!, canManage: true };

    const SVC_1 = '550e8400-e29b-41d4-a716-446655440211';
    const SVC_2 = '550e8400-e29b-41d4-a716-446655440212';
    const SVC_3 = '550e8400-e29b-41d4-a716-446655440213';
    const EXISTING_CONSTRAINT_ID = '550e8400-e29b-41d4-a716-446655440910';

    const multiServices = [
      {
        id: SVC_1,
        scheduleId: SCHEDULE_ID,
        title: 'Culto Domingo 03',
        serviceDate: '2026-05-03',
        startTime: '19:00',
        notes: null,
        slots: [],
        assignments: [],
      },
      {
        id: SVC_2,
        scheduleId: SCHEDULE_ID,
        title: 'Culto Domingo 10',
        serviceDate: '2026-05-10',
        startTime: '19:00',
        notes: null,
        slots: [],
        assignments: [],
      },
      {
        id: SVC_3,
        scheduleId: SCHEDULE_ID,
        title: 'Culto Domingo 17',
        serviceDate: '2026-05-17',
        startTime: '19:00',
        notes: null,
        slots: [],
        assignments: [],
      },
    ];

    const constraints: WorshipConstraintDto[] = [
      {
        id: EXISTING_CONSTRAINT_ID,
        scheduleId: SCHEDULE_ID,
        teamMemberId: MEMBER_LEADER_ID,
        memberName: 'Carlão',
        type: WorshipConstraintType.UNAVAILABLE_SERVICE,
        severity: WorshipConstraintSeverity.HARD,
        serviceId: SVC_1,
        serviceTitle: 'Culto Domingo 03',
        serviceDate: '2026-05-03',
        startTime: '19:00',
        maxServices: null,
        targetTeamMemberId: null,
        targetMemberName: null,
        pairMode: null,
        reason: 'Já marcado',
        createdAt: '2026-04-02T12:00:00.000Z',
        updatedAt: '2026-04-02T12:00:00.000Z',
      },
    ];

    const postMock = vi.fn(async (path: string, body: unknown) => {
      if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}/constraints/batch`) {
        const payload = body as {
          teamMemberId?: string;
          severity: WorshipConstraintSeverity;
          serviceIds: string[];
          reason?: string | null;
        };
        const created = payload.serviceIds.map((svcId, idx) => ({
          id: `550e8400-e29b-41d4-a716-44665544092${idx}`,
          scheduleId: SCHEDULE_ID,
          teamMemberId: payload.teamMemberId ?? MEMBER_LEADER_ID,
          memberName: payload.teamMemberId === MEMBER_GUITAR_ID ? 'Lucas' : 'Carlão',
          type: WorshipConstraintType.UNAVAILABLE_SERVICE,
          severity: payload.severity,
          serviceId: svcId,
          serviceTitle: multiServices.find((s) => s.id === svcId)?.title ?? '',
          serviceDate: multiServices.find((s) => s.id === svcId)?.serviceDate ?? null,
          startTime: '19:00',
          maxServices: null,
          targetTeamMemberId: null,
          targetMemberName: null,
          pairMode: null,
          reason: payload.reason ?? null,
          createdAt: '2026-04-03T12:00:00.000Z',
          updatedAt: '2026-04-03T12:00:00.000Z',
        }));
        constraints.push(...created);
        return { data: created } as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string) => {
      if (
        path ===
        `/worship-scheduling/schedules/${SCHEDULE_ID}/constraints/${EXISTING_CONSTRAINT_ID}`
      ) {
        return constraints[0] as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/worship-team/me') return myRes as never;
        if (path === '/worship-team/functions?isActive=true') return { data: FUNCTIONS } as never;
        if (path === '/worship-team/members?isActive=true') return { data: MEMBERS } as never;
        if (path === '/worship-scheduling/default-slots') return { data: [] } as never;
        if (
          path === '/worship-scheduling/schedules' ||
          path === '/worship-scheduling/schedules?includeLatestDetail=true'
        ) {
          return { data: [makeScheduleSummary(WorshipScheduleStatus.COLLECTING)] } as never;
        }
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}`) {
          return {
            schedule: {
              ...makeScheduleSummary(WorshipScheduleStatus.COLLECTING),
              serviceCount: multiServices.length,
              constraintCount: constraints.length,
            },
            services: multiServices,
            constraints: [...constraints],
            diagnostics: null,
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: vi.fn(),
      patch: patchMock as ApiClient['patch'],
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/worship/schedules'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    await user.click(await screen.findByRole('tab', { name: /Restrições da Equipe/i }));
    await user.click(screen.getByRole('button', { name: 'Adicionar para membro' }));

    const dialog = await screen.findByRole('dialog');
    const cb1 = within(dialog).getByRole('checkbox', { name: /Culto Domingo 03/i });
    const cb2 = within(dialog).getByRole('checkbox', { name: /Culto Domingo 10/i });
    const cb3 = within(dialog).getByRole('checkbox', { name: /Culto Domingo 17/i });

    // Already registered service for leader is disabled with badge
    expect(cb1).toBeDisabled();
    expect(within(dialog).getByText('Já cadastrado')).toBeInTheDocument();

    // "Selecionar todos" selects only eligible services (ignores already registered)
    await user.click(within(dialog).getByRole('button', { name: 'Selecionar todos' }));
    expect(cb1).not.toBeChecked();
    expect(cb2).toBeChecked();
    expect(cb3).toBeChecked();

    // "Limpar" clears selection
    await user.click(within(dialog).getByRole('button', { name: 'Limpar' }));
    expect(cb2).not.toBeChecked();
    expect(cb3).not.toBeChecked();

    // Switch owner -> clears selection and enables SVC_1 for Lucas
    await user.click(cb2);
    await user.selectOptions(within(dialog).getByLabelText('Membro da equipe *'), MEMBER_GUITAR_ID);
    expect(within(dialog).getByRole('checkbox', { name: /Culto Domingo 03/i })).toBeEnabled();
    expect(within(dialog).getByRole('checkbox', { name: /Culto Domingo 10/i })).not.toBeChecked();

    // BL-004 flow: mark the only available service (SVC_1) and click "Inverter seleção"
    await user.click(within(dialog).getByRole('checkbox', { name: /Culto Domingo 03/i }));
    await user.click(within(dialog).getByRole('button', { name: 'Inverter seleção' }));
    expect(within(dialog).getByRole('checkbox', { name: /Culto Domingo 03/i })).not.toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Culto Domingo 10/i })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Culto Domingo 17/i })).toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Salvar 2 restrições' }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        `/worship-scheduling/schedules/${SCHEDULE_ID}/constraints/batch`,
        expect.objectContaining({
          teamMemberId: MEMBER_GUITAR_ID,
          severity: WorshipConstraintSeverity.HARD,
          serviceIds: [SVC_2, SVC_3],
        }),
        expect.anything(),
      ),
    );
    expect(
      await screen.findByText('2 restrições/preferências salvas com sucesso.'),
    ).toBeInTheDocument();

    // Individual edit still uses single select and PATCH
    const editButtons = screen.getAllByRole('button', { name: 'Editar' });
    await user.click(editButtons[0]!);
    const editDialog = await screen.findByRole('dialog');
    expect(within(editDialog).getByLabelText('Culto *')).toBeInTheDocument();
    await user.click(within(editDialog).getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(1));
  });

  it('uses simplified BL-005 labels and supports stepper formation with selective apply to month, unified add services, and simplified schedule creation', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myRes: MyWorshipTeamResponseDto = { membership: MEMBERS[0]!, canManage: true };

    const SVC_1 = '550e8400-e29b-41d4-a716-446655440221';
    const SVC_2 = '550e8400-e29b-41d4-a716-446655440222';
    const FN_VOCAL_ID = '550e8400-e29b-41d4-a716-446655440303';

    const allFunctions: WorshipFunctionDto[] = [
      ...FUNCTIONS,
      {
        id: FN_VOCAL_ID,
        churchId: CHURCH_ID,
        name: 'Backing Vocal',
        slug: 'backing-vocal',
        category: WorshipFunctionCategory.VOCAL,
        displayOrder: 20,
        isActive: true,
        createdAt: '2026-04-01T12:00:00.000Z',
        updatedAt: '2026-04-01T12:00:00.000Z',
      },
    ];

    const defaultSlotsData = [
      {
        id: '550e8400-e29b-41d4-a716-446655440811',
        churchId: CHURCH_ID,
        functionId: FN_MINISTER_ID,
        functionName: 'Ministro de Louvor',
        functionCategory: WorshipFunctionCategory.MINISTER,
        functionDisplayOrder: 10,
        vocalGender: WorshipSlotGender.ANY,
        requiredCount: 1,
        createdAt: '2026-04-01T12:00:00.000Z',
        updatedAt: '2026-04-01T12:00:00.000Z',
      },
    ];

    const detailData: WorshipScheduleDetailDto = {
      schedule: {
        ...makeScheduleSummary(WorshipScheduleStatus.COLLECTING),
        serviceCount: 2,
        requiredSlotCount: 2,
      },
      services: [
        {
          id: SVC_1,
          scheduleId: SCHEDULE_ID,
          title: 'Culto Domingo 03',
          serviceDate: '2026-05-03',
          startTime: '19:00',
          notes: null,
          slots: [
            {
              id: '550e8400-e29b-41d4-a716-446655440821',
              functionId: FN_GUITAR_ID,
              functionName: 'Violão',
              functionCategory: WorshipFunctionCategory.INSTRUMENT,
              functionDisplayOrder: 30,
              vocalGender: WorshipSlotGender.ANY,
              requiredCount: 2,
            },
          ],
          assignments: [],
        },
        {
          id: SVC_2,
          scheduleId: SCHEDULE_ID,
          title: 'Culto Domingo 10',
          serviceDate: '2026-05-10',
          startTime: '19:00',
          notes: null,
          slots: [],
          assignments: [],
        },
      ],
      constraints: [],
      diagnostics: null,
    };

    const putMock = vi.fn(async (path: string) => {
      if (path === '/worship-scheduling/default-slots') {
        return { data: defaultSlotsData } as never;
      }
      throw new Error(`Unexpected PUT ${path}`);
    });

    const postMock = vi.fn(async (path: string) => {
      if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}/apply-default-slots`) {
        return detailData as never;
      }
      if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}/services/batch`) {
        return detailData as never;
      }
      if (path === '/worship-scheduling/schedules') {
        return detailData as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string) => {
      if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}/services/${SVC_1}`) {
        return {
          service: detailData.services[0]!,
          diagnostics: {
            unfilledSlots: [],
            hardViolations: [],
            softViolations: [],
            warnings: [],
            suggestions: [],
            memberWorkloads: [],
          },
        } as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/worship-team/me') return myRes as never;
        if (path === '/worship-team/functions?isActive=true')
          return { data: allFunctions } as never;
        if (path === '/worship-team/members?isActive=true') return { data: MEMBERS } as never;
        if (path === '/worship-scheduling/default-slots')
          return { data: defaultSlotsData } as never;
        if (
          path === '/worship-scheduling/schedules' ||
          path === '/worship-scheduling/schedules?includeLatestDetail=true'
        ) {
          return { data: [detailData.schedule] } as never;
        }
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}`) {
          return detailData as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: postMock as ApiClient['post'],
      put: putMock as ApiClient['put'],
      patch: patchMock as ApiClient['patch'],
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/worship/schedules'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    // 1. Labels and layout on manager view
    expect(await screen.findByRole('button', { name: 'Formação padrão' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova escala' })).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Editar detalhes do mês' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Adicionar cultos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gerar em lote' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aplicar vagas padrão' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Copiar mês p/ WhatsApp' }),
    ).not.toBeInTheDocument();

    // 2. Formação padrão: steppers + selective apply to current month
    await user.click(screen.getByRole('button', { name: 'Formação padrão' }));
    const defaultDialog = await screen.findByRole('dialog');
    expect(
      within(defaultDialog).getByRole('heading', { name: 'Formação padrão dos cultos' }),
    ).toBeInTheDocument();

    // Increment Backing Vocal (Feminino) -> 1 (Minister 1 + Vocal 1 => still 1 person due to deduction)
    await user.click(
      within(defaultDialog).getByRole('button', { name: 'Aumentar Backing Vocal (Feminino)' }),
    );
    expect(within(defaultDialog).getByText('1 vaga na formação')).toBeInTheDocument();
    expect(
      within(defaultDialog).getByText('Ministro já contado na cota de Vocal.'),
    ).toBeInTheDocument();

    // Apply checkbox starts unchecked
    const applyCheckbox = within(defaultDialog).getByRole('checkbox', {
      name: /Atualizar também os cultos de Maio\/2026/i,
    });
    expect(applyCheckbox).not.toBeChecked();

    await user.click(applyCheckbox);
    // Uncheck SVC_2 so only SVC_1 is updated
    await user.click(within(defaultDialog).getByRole('checkbox', { name: /Culto Domingo 10/i }));
    await user.click(
      within(defaultDialog).getByRole('button', { name: 'Salvar e atualizar 1 culto' }),
    );

    await waitFor(() =>
      expect(putMock).toHaveBeenCalledWith(
        '/worship-scheduling/default-slots',
        expect.objectContaining({
          slots: expect.arrayContaining([
            { functionId: FN_MINISTER_ID, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 },
            { functionId: FN_VOCAL_ID, vocalGender: WorshipSlotGender.FEMALE, requiredCount: 1 },
          ]),
        }),
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        `/worship-scheduling/schedules/${SCHEDULE_ID}/apply-default-slots`,
        { serviceIds: [SVC_1] },
        expect.anything(),
      ),
    );
    expect(
      await screen.findByText('Formação padrão atualizada e aplicada a 1 culto de Maio/2026.'),
    ).toBeInTheDocument();

    // 3. Unified "Adicionar cultos" -> "Cultos semanais" with live date preview
    await user.click(screen.getByRole('button', { name: 'Adicionar cultos' }));
    const addDialog = await screen.findByRole('dialog');
    await user.click(within(addDialog).getByRole('tab', { name: 'Cultos semanais' }));
    expect(
      within(addDialog).getByText(/5 datas em Maio\/2026: 03\/05, 10\/05, 17\/05, 24\/05, 31\/05/),
    ).toBeInTheDocument();
    await user.click(within(addDialog).getByRole('button', { name: 'Adicionar dia semanal' }));
    await user.click(within(addDialog).getByRole('button', { name: 'Criar cultos semanais' }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        `/worship-scheduling/schedules/${SCHEDULE_ID}/services/batch`,
        expect.objectContaining({
          recurrences: expect.arrayContaining([
            expect.objectContaining({ weekday: 0, startTime: '19:00' }),
            expect.objectContaining({ weekday: 3, startTime: '20:00' }),
          ]),
        }),
        expect.anything(),
      ),
    );

    // 4. Editing a service offers "Restaurar formação padrão"
    const editButtons = screen.getAllByRole('button', { name: 'Editar' });
    await user.click(editButtons[0]!);
    const editServiceDialog = await screen.findByRole('dialog');
    await user.click(
      within(editServiceDialog).getByRole('button', { name: 'Restaurar formação padrão' }),
    );
    await user.click(within(editServiceDialog).getByRole('button', { name: 'Salvar culto' }));
    await waitFor(() =>
      expect(patchMock).toHaveBeenCalledWith(
        `/worship-scheduling/schedules/${SCHEDULE_ID}/services/${SVC_1}`,
        expect.objectContaining({
          slots: [
            { functionId: FN_MINISTER_ID, vocalGender: WorshipSlotGender.ANY, requiredCount: 1 },
          ],
        }),
        expect.anything(),
      ),
    );

    // 5. "Nova escala" hides slotSource select and submits DEFAULT
    await user.click(screen.getByRole('button', { name: 'Nova escala' }));
    const createDialog = await screen.findByRole('dialog');
    expect(
      within(createDialog).queryByLabelText('Vagas iniciais dos cultos'),
    ).not.toBeInTheDocument();
    expect(within(createDialog).getByText('Cultos semanais')).toBeInTheDocument();
    await user.click(within(createDialog).getByRole('button', { name: 'Criar escala mensal' }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        '/worship-scheduling/schedules',
        expect.objectContaining({
          slotSource: 'DEFAULT',
          previousScheduleId: null,
        }),
        expect.anything(),
      ),
    );

    // 6. "Copiar mês p/ WhatsApp" lives inside "Montar Escala" tab for managers
    await user.click(screen.getByRole('tab', { name: 'Montar Escala' }));
    expect(
      await screen.findByRole('button', { name: 'Copiar mês p/ WhatsApp' }),
    ).toBeInTheDocument();
  });

  it('opens the schedule image modal for month and single service and toggles layout, theme, and open slots', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myRes: MyWorshipTeamResponseDto = { membership: MEMBERS[0]!, canManage: true };

    const fakeCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      save: () => undefined,
      restore: () => undefined,
      translate: () => undefined,
      scale: () => undefined,
      beginPath: () => undefined,
      closePath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      quadraticCurveTo: () => undefined,
      arc: () => undefined,
      fill: () => undefined,
      stroke: () => undefined,
      fillRect: () => undefined,
      fillText: () => undefined,
      measureText: (text: string) => ({ width: text.length * 7 }) as TextMetrics,
    } as unknown as CanvasRenderingContext2D;

    const getCtxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx);
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,iVBORw0KGgo=');
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb) => cb(new Blob(['png'], { type: 'image/png' })));

    const detailWithOpen = makeDetail(WorshipScheduleStatus.COLLECTING, 1);
    detailWithOpen.diagnostics = {
      unfilledSlots: [
        {
          serviceId: SERVICE_ID,
          serviceTitle: 'Culto Domingo Noite',
          serviceDate: '2026-05-03',
          startTime: '19:00',
          functionId: FN_GUITAR_ID,
          functionName: 'Violão',
          vocalGender: WorshipSlotGender.ANY,
          requiredCount: 1,
          effectiveRequiredCount: 1,
          assignedCount: 0,
          missingCount: 1,
          reasons: ['Sem violonista'],
        },
      ],
      hardViolations: [],
      softViolations: [],
      warnings: [],
      suggestions: [],
      memberWorkloads: [],
    };

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/worship-team/me') return myRes as never;
        if (path === '/worship-team/functions?isActive=true') return { data: FUNCTIONS } as never;
        if (path === '/worship-team/members?isActive=true') return { data: MEMBERS } as never;
        if (path === '/worship-scheduling/default-slots') return { data: [] } as never;
        if (
          path === '/worship-scheduling/schedules' ||
          path === '/worship-scheduling/schedules?includeLatestDetail=true'
        ) {
          return { data: [detailWithOpen.schedule] } as never;
        }
        if (path === `/worship-scheduling/schedules/${SCHEDULE_ID}`) {
          return detailWithOpen as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }) as ApiClient['get'],
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    try {
      renderAuthApp({
        initialEntries: ['/worship/schedules'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      await user.click(await screen.findByRole('tab', { name: 'Montar Escala' }));
      await user.click(await screen.findByRole('button', { name: 'Gerar imagem' }));

      const monthDialog = await screen.findByRole('dialog');
      expect(
        await within(monthDialog).findByRole('heading', { name: 'Imagem da escala — Maio/2026' }),
      ).toBeInTheDocument();
      expect(
        await within(monthDialog).findByAltText('Prévia de Imagem da escala — Maio/2026'),
      ).toBeInTheDocument();

      // Toggle Layout, Theme, and Open slots
      await user.click(within(monthDialog).getByRole('button', { name: 'Tabela' }));
      expect(within(monthDialog).getByRole('button', { name: 'Tabela' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await user.click(within(monthDialog).getByRole('button', { name: 'Escuro' }));
      expect(within(monthDialog).getByRole('button', { name: 'Escuro' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      const openSlotsCheckbox = within(monthDialog).getByRole('checkbox', {
        name: 'Mostrar vagas em aberto',
      });
      expect(openSlotsCheckbox).toBeChecked();
      await user.click(openSlotsCheckbox);
      expect(openSlotsCheckbox).not.toBeChecked();

      expect(within(monthDialog).getByRole('button', { name: 'Baixar PNG' })).toBeEnabled();
      await user.click(within(monthDialog).getByRole('button', { name: 'Fechar' }));

      // Open single service image modal
      await user.click(screen.getByRole('button', { name: 'Gerar imagem de Culto Domingo Noite' }));
      const svcDialog = await screen.findByRole('dialog');
      expect(
        await within(svcDialog).findByRole('heading', {
          name: 'Imagem da escala — Culto Domingo Noite',
        }),
      ).toBeInTheDocument();
      // Layout toggle is hidden for single service
      expect(within(svcDialog).queryByRole('button', { name: 'Tabela' })).not.toBeInTheDocument();
    } finally {
      getCtxSpy.mockRestore();
      toDataUrlSpy.mockRestore();
      toBlobSpy.mockRestore();
    }
  });
});
