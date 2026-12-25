import {
  ChurchRole,
  ErrorCode,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  PersonMembershipStatus,
  type LinkableUserDto,
  type PaginatedPeopleResponse,
  type PersonDto,
  type PersonGuardianDto,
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
import { ApiClientError, type ApiClient } from '@/lib/api-client';
import { PeoplePage } from './people-page';

void PeoplePage;

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_1_ID = '550e8400-e29b-41d4-a716-446655440011';
const PERSON_2_ID = '550e8400-e29b-41d4-a716-446655440012';
const USER_1_ID = '550e8400-e29b-41d4-a716-446655440021';
const USER_2_ID = '550e8400-e29b-41d4-a716-446655440022';

function makePerson(overrides: Partial<PersonDto> = {}): PersonDto {
  return {
    id: PERSON_1_ID,
    churchId: CHURCH_ID,
    userId: USER_1_ID,
    fullName: 'João Pedro Silva',
    displayName: 'JP',
    gender: PersonGender.MALE,
    birthDate: null,
    affiliation: PersonAffiliation.CHURCH,
    membershipStatus: PersonMembershipStatus.ATTENDEE,
    maritalStatus: null,
    isBaptized: null,
    baptismDate: null,
    joinedChurchAt: null,
    addressZipCode: null,
    addressStreet: null,
    addressNumber: null,
    addressComplement: null,
    addressNeighborhood: null,
    addressCity: null,
    addressState: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    email: 'jp@igreja.com',
    phone: '(11) 99999-0000',
    notes: 'Toca guitarra e violão',
    isActive: true,
    linkedUser: {
      id: USER_1_ID,
      email: 'jp@igreja.com',
      name: 'João Pedro',
      avatarUrl: null,
      isActive: true,
    },
    family: null,
    createdAt: '2026-12-17T16:00:00.000Z',
    updatedAt: '2026-12-17T16:00:00.000Z',
    ...overrides,
  };
}

function makePaginated(
  data: PersonDto[],
  page = 1,
  totalItems = data.length,
  totalPages = data.length > 0 ? 1 : 0,
): PaginatedPeopleResponse {
  return {
    data,
    pagination: {
      page,
      pageSize: 20,
      totalItems,
      totalPages,
    },
  };
}

describe('PeoplePage (/people)', () => {
  it('redirects MEMBER to /profile without calling admin /people endpoints', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === '/people/me') return { person: null } as never;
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
      initialEntries: ['/people'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByRole('heading', { name: 'Completar meu cadastro' }),
    ).toBeInTheDocument();

    const calledPaths = getMock.mock.calls.map(([path]) => path);
    expect(calledPaths.some((path) => path === '/people' || path.startsWith('/people?'))).toBe(
      false,
    );
    expect(calledPaths.some((path) => path.startsWith('/people/linkable-users'))).toBe(false);
  });

  it('lists directory cards, filters by status/gender/account/search, and paginates', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.LEADER });

    const person1 = makePerson();
    const person2 = makePerson({
      id: PERSON_2_ID,
      userId: null,
      linkedUser: null,
      fullName: 'Ana Paula Costa',
      displayName: null,
      gender: PersonGender.FEMALE,
      email: 'ana@igreja.com',
      notes: null,
    });

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.includes('page=2')) {
        return makePaginated([person2], 2, 21, 2) as never;
      }
      if (path.startsWith('/people')) {
        return makePaginated([person1], 1, 21, 2) as never;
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
      initialEntries: ['/people'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('João Pedro Silva')).toBeInTheDocument();
    expect(screen.getByText('Toca guitarra e violão')).toBeInTheDocument();
    expect(screen.getByText('Conta: jp@igreja.com')).toBeInTheDocument();
    expect(screen.getByText('21 pessoas encontradas')).toBeInTheDocument();

    expect(getMock).toHaveBeenCalledWith(
      expect.stringContaining('affiliation=CHURCH'),
      expect.anything(),
    );
    expect(getMock).toHaveBeenCalledWith(
      expect.stringContaining('isActive=true'),
      expect.anything(),
    );

    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(await screen.findByText('Ana Paula Costa')).toBeInTheDocument();
    expect(screen.getByText('Sem conta vinculada')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Status'), 'inactive');
    await user.selectOptions(screen.getByLabelText('Gênero'), PersonGender.FEMALE);
    await user.selectOptions(screen.getByLabelText('Conta de acesso'), 'linked');
    await user.type(screen.getByLabelText('Buscar pessoas'), 'Ana');

    await waitFor(() => {
      const peopleCalls = getMock.mock.calls
        .map(([path]) => path)
        .filter((path) => path.startsWith('/people?'));
      const lastCall = peopleCalls[peopleCalls.length - 1] ?? '';
      expect(lastCall).toContain('isActive=false');
      expect(lastCall).toContain('gender=FEMALE');
      expect(lastCall).toContain('hasUser=true');
      expect(lastCall).toContain('search=Ana');
    });
  });

  it('creates a person via PersonFormSheet and displays 409 conflict feedback on duplicate email', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.LEADER });

    const linkableUser: LinkableUserDto = {
      id: USER_2_ID,
      email: 'novo@igreja.com',
      name: 'Lucas Novo',
      avatarUrl: null,
      role: ChurchRole.MEMBER,
    };

    const postMock = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiClientError(
          409,
          ErrorCode.CONFLICT,
          'Já existe uma pessoa cadastrada com este e-mail nesta igreja.',
        ),
      )
      .mockResolvedValueOnce(
        makePerson({
          id: PERSON_2_ID,
          fullName: 'Lucas Novo',
          email: 'novo@igreja.com',
          userId: null,
          linkedUser: null,
        }),
      );

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/people/linkable-users')) {
          return { data: [linkableUser] } as never;
        }
        if (path.startsWith('/people')) {
          return makePaginated([]) as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock as ApiClient['post'],
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/people'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    await user.click(await screen.findByRole('button', { name: 'Nova pessoa' }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText('Nome completo'), 'Lucas Novo');
    await user.type(within(dialog).getByLabelText('E-mail'), 'novo@igreja.com');
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar pessoa' }));

    expect(
      await within(dialog).findByText(
        'Já existe uma pessoa cadastrada com este e-mail nesta igreja.',
      ),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar pessoa' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Pessoa cadastrada com sucesso.')).toBeInTheDocument();
  });

  it('edits person (including unlinking userId: null) and toggles soft deactivation', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });
    const person = makePerson();

    const patchMock = vi.fn(async (_path: string, body: unknown) => {
      const payload = body as Record<string, unknown>;
      return {
        ...person,
        ...(payload.userId === null ? { userId: null, linkedUser: null } : {}),
        ...(typeof payload.isActive === 'boolean' ? { isActive: payload.isActive } : {}),
      };
    });

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/people/linkable-users')) {
        return {
          data: [
            {
              id: USER_1_ID,
              email: 'jp@igreja.com',
              name: 'João Pedro',
              avatarUrl: null,
              role: ChurchRole.MEMBER,
            },
          ],
        } as never;
      }
      if (path.startsWith('/people')) {
        return makePaginated([person]) as never;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: vi.fn(),
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/people'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('João Pedro Silva')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar' }));
    const dialog = await screen.findByRole('dialog');

    expect(getMock).toHaveBeenCalledWith(
      `/people/linkable-users?includeUserId=${USER_1_ID}`,
      expect.anything(),
    );

    await user.selectOptions(within(dialog).getByLabelText('Conta vinculada'), '');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/people/${PERSON_1_ID}`,
        expect.objectContaining({
          userId: null,
        }),
        expect.anything(),
      );
    });

    expect(await screen.findByText('Cadastro atualizado com sucesso.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/people/${PERSON_1_ID}`,
        { isActive: false },
        expect.anything(),
      );
    });
    expect(await screen.findByText('João Pedro Silva foi desativada.')).toBeInTheDocument();
  });

  it('filters by affiliation (CHURCH default → VISITOR → all), displays Visitante badge/age, and manages guardians sheet', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.LEADER });

    const LINK_ID = '550e8400-e29b-41d4-a716-446655440070';
    const child = makePerson({
      id: PERSON_2_ID,
      fullName: 'Pedro Visitante',
      displayName: null,
      birthDate: '2020-05-10',
      affiliation: PersonAffiliation.VISITOR,
      membershipStatus: PersonMembershipStatus.VISITOR,
      userId: null,
      linkedUser: null,
      email: null,
      notes: null,
    });
    const guardian = makePerson({ id: PERSON_1_ID, fullName: 'Carlos Silva' });

    const guardianLink: PersonGuardianDto = {
      id: LINK_ID,
      churchId: CHURCH_ID,
      dependentPersonId: child.id,
      guardianPersonId: guardian.id,
      relationship: GuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
      notes: 'Pai',
      dependent: {
        id: child.id,
        fullName: child.fullName,
        displayName: child.displayName,
        gender: child.gender,
        birthDate: child.birthDate,
        phone: child.phone,
        affiliation: child.affiliation,
        isActive: true,
      },
      guardian: {
        id: guardian.id,
        fullName: guardian.fullName,
        displayName: guardian.displayName,
        gender: guardian.gender,
        birthDate: guardian.birthDate,
        phone: guardian.phone,
        affiliation: guardian.affiliation,
        isActive: true,
      },
      createdAt: '2026-12-19T12:00:00.000Z',
      updatedAt: '2026-12-19T12:00:00.000Z',
    };

    let currentLinks: PersonGuardianDto[] = [];

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path === `/people/${child.id}/family`) {
        return { family: null, guardians: currentLinks, dependents: [] } as never;
      }
      if (path.startsWith('/people/families')) {
        return {
          data: [],
          pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 },
        } as never;
      }
      if (path.includes('pageSize=100')) {
        return makePaginated([child, guardian]) as never;
      }
      if (path.includes('membershipStatus=VISITOR') || path.includes('affiliation=VISITOR')) {
        return makePaginated([child]) as never;
      }
      if (path.startsWith('/people')) {
        return makePaginated([guardian]) as never;
      }
      throw new Error(`Unexpected GET ${path}`);
    });

    const postMock = vi.fn(async (path: string) => {
      if (path === `/people/${child.id}/guardians`) {
        currentLinks = [guardianLink];
        return guardianLink as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const deleteMock = vi.fn(async (path: string) => {
      if (path === `/people/${child.id}/guardians/${LINK_ID}`) {
        currentLinks = [];
        return undefined as never;
      }
      throw new Error(`Unexpected DELETE ${path}`);
    });

    const apiClient: ApiClient = {
      get: getMock as ApiClient['get'],
      post: postMock as ApiClient['post'],
      patch: vi.fn(),
      put: vi.fn(),
      delete: deleteMock as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/people'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Carlos Silva')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Situação'), PersonMembershipStatus.VISITOR);
    expect(await screen.findByText('Pedro Visitante')).toBeInTheDocument();
    expect(screen.getAllByText('Visitante').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('10/05/2020')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Família' }));
    const dialog = await screen.findByRole('dialog');

    await user.selectOptions(within(dialog).getByLabelText('Selecionar responsável'), guardian.id);
    await user.click(within(dialog).getByRole('button', { name: 'Vincular responsável' }));

    expect(
      await within(dialog).findByText('Responsável vinculado com sucesso.'),
    ).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledWith(
      `/people/${child.id}/guardians`,
      expect.objectContaining({
        guardianPersonId: guardian.id,
        relationship: GuardianRelationship.PARENT,
        isPrimary: false,
        canPickup: true,
      }),
      expect.anything(),
    );

    await user.click(
      within(dialog).getByRole('button', { name: `Desvincular responsável ${guardian.fullName}` }),
    );
    expect(await within(dialog).findByText('Vínculo de responsável removido.')).toBeInTheDocument();
    expect(deleteMock).toHaveBeenCalledWith(`/people/${child.id}/guardians/${LINK_ID}`);
  });
});
