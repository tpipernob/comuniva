import {
  ChurchRole,
  PersonGender,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipTeamRole,
  type EligibleWorshipPersonDto,
  type MyWorshipTeamResponseDto,
  type WorshipFunctionDto,
  type WorshipTeamMemberDto,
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
import { WorshipTeamPage } from './worship-team-page';

void WorshipTeamPage;

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const FUNC_MINISTER_ID = '550e8400-e29b-41d4-a716-446655440101';
const FUNC_VIOLAO_ID = '550e8400-e29b-41d4-a716-446655440102';
const FUNC_CAJON_ID = '550e8400-e29b-41d4-a716-446655440103';
const PERSON_1_ID = '550e8400-e29b-41d4-a716-446655440201';
const PERSON_2_ID = '550e8400-e29b-41d4-a716-446655440202';
const MEMBER_1_ID = '550e8400-e29b-41d4-a716-446655440301';
const MEMBER_2_ID = '550e8400-e29b-41d4-a716-446655440302';

function makeFunction(overrides: Partial<WorshipFunctionDto> = {}): WorshipFunctionDto {
  return {
    id: FUNC_MINISTER_ID,
    churchId: CHURCH_ID,
    name: 'Ministro de Louvor',
    slug: 'ministro-de-louvor',
    category: WorshipFunctionCategory.MINISTER,
    displayOrder: 10,
    isActive: true,
    createdAt: '2026-12-17T17:00:00.000Z',
    updatedAt: '2026-12-17T17:00:00.000Z',
    ...overrides,
  };
}

function makePublicMember(
  overrides: Partial<WorshipTeamMemberPublicDto> = {},
): WorshipTeamMemberPublicDto {
  return {
    id: MEMBER_1_ID,
    churchId: CHURCH_ID,
    personId: PERSON_1_ID,
    person: {
      id: PERSON_1_ID,
      fullName: 'João Pedro Silva',
      displayName: 'JP',
      gender: PersonGender.MALE,
      isActive: true,
      hasLinkedUser: true,
    },
    role: WorshipTeamRole.MINISTER,
    isActive: true,
    skills: [
      {
        id: '550e8400-e29b-41d4-a716-446655440401',
        functionId: FUNC_MINISTER_ID,
        functionName: 'Ministro de Louvor',
        functionSlug: 'ministro-de-louvor',
        functionCategory: WorshipFunctionCategory.MINISTER,
        priority: WorshipSkillPriority.PRIMARY,
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440402',
        functionId: FUNC_VIOLAO_ID,
        functionName: 'Violão',
        functionSlug: 'violao',
        functionCategory: WorshipFunctionCategory.INSTRUMENT,
        priority: WorshipSkillPriority.SECONDARY,
      },
    ],
    allowedCombinations: [
      {
        id: '550e8400-e29b-41d4-a716-446655440501',
        functionAId: FUNC_MINISTER_ID,
        functionAName: 'Ministro de Louvor',
        functionBId: FUNC_VIOLAO_ID,
        functionBName: 'Violão',
      },
    ],
    createdAt: '2026-12-17T17:00:00.000Z',
    updatedAt: '2026-12-17T17:00:00.000Z',
    ...overrides,
  };
}

function makeManagerMember(overrides: Partial<WorshipTeamMemberDto> = {}): WorshipTeamMemberDto {
  return {
    ...makePublicMember(),
    notes: 'Disponível aos domingos à noite',
    ...overrides,
  };
}

describe('WorshipTeamPage (/worship/team)', () => {
  it('shows informative non-member card with /profile shortcut and avoids admin requests', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('fora@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const myResponse: MyWorshipTeamResponseDto = {
      membership: null,
      canManage: false,
    };

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/worship-team/me') return myResponse as never;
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
      initialEntries: ['/worship/team'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByText(
        'Sua conta ainda não foi adicionada à equipe de louvor desta igreja.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acessar Meu Perfil' })).toHaveAttribute(
      'href',
      '/profile',
    );

    const paths = getMock.mock.calls.map(([path]) => path);
    expect(paths.some((p) => p.startsWith('/worship-team/functions'))).toBe(false);
    expect(paths.some((p) => p.startsWith('/worship-team/members'))).toBe(false);
    expect(paths.some((p) => p.startsWith('/worship-team/eligible-people'))).toBe(false);
  });

  it('shows active member view with own skills and read-only colleagues without notes or edit controls', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });

    let myMembership = makePublicMember();
    const colleague = makePublicMember({
      id: MEMBER_2_ID,
      personId: PERSON_2_ID,
      person: {
        id: PERSON_2_ID,
        fullName: 'Ana Paula Vocal',
        displayName: 'Aninha',
        gender: PersonGender.FEMALE,
        isActive: true,
        hasLinkedUser: true,
      },
      role: WorshipTeamRole.MEMBER,
      allowedCombinations: [],
    });

    const fnMinister = makeFunction();
    const fnViolao = makeFunction({
      id: FUNC_VIOLAO_ID,
      name: 'Violão',
      slug: 'violao',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 30,
    });

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/worship-team/me') {
        return {
          membership: myMembership,
          canManage: false,
        } satisfies MyWorshipTeamResponseDto as never;
      }
      if (path.startsWith('/worship-team/functions')) {
        return { data: [fnMinister, fnViolao] } as never;
      }
      if (path.startsWith('/worship-team/members')) {
        return { data: [myMembership, colleague] } as never;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const patchMock = vi.fn(async (path: string, body: unknown) => {
      if (path === '/worship-team/me') {
        const payload = body as {
          skills?: Array<{ functionId: string; priority: WorshipSkillPriority }>;
        };
        if (payload.skills) {
          myMembership = makePublicMember({
            updatedAt: '2026-12-17T18:00:00.000Z',
            skills: payload.skills.map((s, idx) => ({
              id: `550e8400-e29b-41d4-a716-44665544090${idx}`,
              functionId: s.functionId,
              functionName: s.functionId === FUNC_MINISTER_ID ? 'Ministro de Louvor' : 'Violão',
              functionSlug: s.functionId === FUNC_MINISTER_ID ? 'ministro-de-louvor' : 'violao',
              functionCategory:
                s.functionId === FUNC_MINISTER_ID
                  ? WorshipFunctionCategory.MINISTER
                  : WorshipFunctionCategory.INSTRUMENT,
              priority: s.priority,
            })),
            allowedCombinations: [],
          });
        }
        return myMembership as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    const user = userEvent.setup();
    renderAuthApp({
      initialEntries: ['/worship/team'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByRole('heading', { name: 'Minhas funções no louvor' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Ana Paula Vocal')).toBeInTheDocument();
    expect(screen.getAllByText('Ministro de Louvor + Violão').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: 'Adicionar membro' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Funções e Instrumentos' })).not.toBeInTheDocument();

    // Active member can self-edit skills & combinations without role/notes/active fields
    await user.click(screen.getByRole('button', { name: 'Editar minhas funções' }));
    const selfDialog = screen.getByRole('dialog');
    expect(within(selfDialog).queryByLabelText('Papel no ministério')).not.toBeInTheDocument();
    expect(
      within(selfDialog).queryByLabelText('Observações internas (liderança do louvor)'),
    ).not.toBeInTheDocument();
    expect(
      within(selfDialog).queryByLabelText('Ativo na equipe de louvor'),
    ).not.toBeInTheDocument();

    const violaoGroup = within(selfDialog).getByRole('group', { name: 'Prioridade em Violão' });
    await user.click(within(violaoGroup).getByRole('button', { name: 'Principal' }));
    await user.click(within(selfDialog).getByRole('button', { name: 'Salvar minhas funções' }));

    expect(
      await screen.findByText('Suas habilidades e combinações foram atualizadas.'),
    ).toBeInTheDocument();
    expect(patchMock).toHaveBeenCalledWith(
      '/worship-team/me',
      expect.objectContaining({
        skills: expect.arrayContaining([
          { functionId: FUNC_VIOLAO_ID, priority: WorshipSkillPriority.PRIMARY },
        ]),
      }),
      expect.anything(),
    );
  });

  it('supports manager workflow: seed defaults, create function, add member with suggested combo, filter, and deactivate', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const fnMinister = makeFunction();
    const fnViolao = makeFunction({
      id: FUNC_VIOLAO_ID,
      name: 'Violão',
      slug: 'violao',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 30,
    });
    const fnCajon = makeFunction({
      id: FUNC_CAJON_ID,
      name: 'Cajón',
      slug: 'cajon',
      category: WorshipFunctionCategory.INSTRUMENT,
      displayOrder: 90,
    });

    const eligiblePerson: EligibleWorshipPersonDto = {
      id: PERSON_2_ID,
      fullName: 'Beatriz Tecladista',
      displayName: 'Bia',
      gender: PersonGender.FEMALE,
    };

    let currentFunctions: WorshipFunctionDto[] = [];
    let currentMembers: WorshipTeamMemberDto[] = [makeManagerMember()];

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/worship-team/me') {
        return { membership: null, canManage: true } satisfies MyWorshipTeamResponseDto as never;
      }
      if (path.startsWith('/worship-team/functions')) {
        return { data: currentFunctions } as never;
      }
      if (path.startsWith('/worship-team/eligible-people')) {
        return { data: [eligiblePerson] } as never;
      }
      if (path.startsWith('/worship-team/members')) {
        return { data: currentMembers } as never;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const postMock = vi.fn(async (path: string, body: unknown) => {
      if (path === '/worship-team/functions/seed-defaults') {
        currentFunctions = [fnMinister, fnViolao];
        return { createdCount: 2, data: currentFunctions } as never;
      }
      if (path === '/worship-team/functions') {
        currentFunctions = [...currentFunctions, fnCajon];
        return fnCajon as never;
      }
      if (path === '/worship-team/members') {
        const payload = body as {
          personId: string;
          role: WorshipTeamRole;
          notes?: string | null;
        };
        const created = makeManagerMember({
          id: MEMBER_2_ID,
          personId: payload.personId,
          role: payload.role,
          notes: payload.notes ?? null,
          person: {
            id: PERSON_2_ID,
            fullName: 'Beatriz Tecladista',
            displayName: 'Bia',
            gender: PersonGender.FEMALE,
            isActive: true,
            hasLinkedUser: false,
          },
        });
        currentMembers = [...currentMembers, created];
        return created as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const patchMock = vi.fn(async (path: string, body: unknown) => {
      if (path.startsWith('/worship-team/functions/')) {
        const fnId = path.replace('/worship-team/functions/', '');
        const payload = body as {
          name?: string;
          category?: WorshipFunctionCategory;
          displayOrder?: number;
          isActive?: boolean;
        };
        let updatedFn: WorshipFunctionDto | undefined;
        currentFunctions = currentFunctions
          .map((fn) => {
            if (fn.id !== fnId) return fn;
            updatedFn = { ...fn, ...payload };
            return updatedFn;
          })
          .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
        if (!updatedFn) {
          throw new Error(`Function not found: ${fnId}`);
        }
        return updatedFn as never;
      }
      if (path === `/worship-team/members/${MEMBER_1_ID}`) {
        const payload = body as { isActive?: boolean };
        const updated = makeManagerMember({ isActive: payload.isActive ?? false });
        currentMembers = currentMembers.map((m) => (m.id === MEMBER_1_ID ? updated : m));
        return updated as never;
      }
      throw new Error(`Unexpected PATCH ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: postMock as ApiClient['post'],
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/worship/team'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('João Pedro Silva')).toBeInTheDocument();
    expect(screen.getByText('Disponível aos domingos à noite')).toBeInTheDocument();

    // Switch to Functions tab and seed default functions
    await user.click(screen.getByRole('tab', { name: 'Funções e Instrumentos' }));
    await user.click(screen.getByRole('button', { name: 'Carregar funções padrão' }));

    expect(await screen.findByText('2 funções padrão carregadas com sucesso.')).toBeInTheDocument();
    expect(screen.getByText('Ministro de Louvor')).toBeInTheDocument();
    expect(screen.getByText('Violão')).toBeInTheDocument();
    expect(screen.queryByText('Ordem 10')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Mover Ministro de Louvor para cima' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mover Violão para baixo' })).toBeDisabled();

    // Move Violão up above Ministro de Louvor
    await user.click(screen.getByRole('button', { name: 'Mover Violão para cima' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/worship-team/functions/${FUNC_VIOLAO_ID}`,
        { displayOrder: 10 },
        expect.anything(),
      );
      expect(patchMock).toHaveBeenCalledWith(
        `/worship-team/functions/${FUNC_MINISTER_ID}`,
        { displayOrder: 30 },
        expect.anything(),
      );
    });

    // Create custom function (no manual numeric displayOrder input)
    await user.click(screen.getByRole('button', { name: 'Nova função' }));
    const fnDialog = screen.getByRole('dialog');
    expect(within(fnDialog).queryByLabelText('Ordem de exibição')).not.toBeInTheDocument();
    await user.type(within(fnDialog).getByLabelText('Nome da função ou instrumento *'), 'Cajón');
    await user.click(within(fnDialog).getByRole('button', { name: 'Criar função' }));

    expect(await screen.findByText('Função criada com sucesso.')).toBeInTheDocument();
    expect(screen.getByText('Cajón')).toBeInTheDocument();

    // Switch back to Team tab and add eligible member with skills + suggested simultaneous combination
    await user.click(screen.getByRole('tab', { name: 'Equipe' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar membro' }));

    const memberDialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(memberDialog).getByLabelText('Pessoa *')).toBeEnabled();
    });
    await user.selectOptions(within(memberDialog).getByLabelText('Pessoa *'), PERSON_2_ID);
    await user.selectOptions(
      within(memberDialog).getByLabelText('Papel no ministério'),
      WorshipTeamRole.MINISTER,
    );

    await user.click(within(memberDialog).getByLabelText(/Ministro de Louvor/));
    await user.click(within(memberDialog).getByLabelText(/Violão/));

    const violaoGroup = within(memberDialog).getByRole('group', {
      name: 'Prioridade em Violão',
    });
    await user.click(within(violaoGroup).getByRole('button', { name: 'Reserva' }));

    expect(within(memberDialog).getByText('Sugerida')).toBeInTheDocument();
    await user.click(within(memberDialog).getByLabelText(/Ministro de Louvor \+ Violão/));

    await user.click(within(memberDialog).getByRole('button', { name: 'Adicionar à equipe' }));

    expect(await screen.findByText('Membro adicionado à equipe de louvor.')).toBeInTheDocument();
    expect(screen.getByText('Beatriz Tecladista')).toBeInTheDocument();

    // Filter members by role, function, and status
    await user.selectOptions(screen.getByLabelText('Papel'), WorshipTeamRole.MINISTER);
    await user.selectOptions(screen.getByLabelText('Função'), FUNC_VIOLAO_ID);
    await user.selectOptions(screen.getByLabelText('Status'), 'all');

    await waitFor(() => {
      const memberCalls = getMock.mock.calls
        .map(([path]) => path)
        .filter((path) => path.startsWith('/worship-team/members'));
      const lastCall = memberCalls[memberCalls.length - 1] ?? '';
      expect(lastCall).toContain(`role=${WorshipTeamRole.MINISTER}`);
      expect(lastCall).toContain(`functionId=${FUNC_VIOLAO_ID}`);
      expect(lastCall).not.toContain('isActive=');
    });

    // Deactivate first member
    const deactivateButtons = screen.getAllByRole('button', { name: 'Desativar' });
    await user.click(deactivateButtons[0]!);

    expect(
      await screen.findByText('João Pedro Silva foi desativado da equipe de louvor.'),
    ).toBeInTheDocument();
  });
});
