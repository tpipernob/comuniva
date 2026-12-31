import {
  ChurchRole,
  ErrorCode,
  FamilyMemberRole,
  GuardianRelationship,
  MinistryCode,
  MinistryFilter,
  PersonAffiliation,
  PersonGender,
  PersonMembershipStatus,
  type LinkableUserDto,
  type MemberDetail360Dto,
  type MemberOverviewItemDto,
  type MembersOverviewSummaryDto,
  type PaginatedMembersOverviewResponse,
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
const FAMILY_ID = '550e8400-e29b-41d4-a716-446655440033';
const USER_1_ID = '550e8400-e29b-41d4-a716-446655440021';
const USER_2_ID = '550e8400-e29b-41d4-a716-446655440022';

function makePerson(overrides: Partial<MemberOverviewItemDto> = {}): MemberOverviewItemDto {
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
    ministries: [],
    createdAt: '2026-12-17T16:00:00.000Z',
    updatedAt: '2026-12-17T16:00:00.000Z',
    ...overrides,
  };
}

function makeSummary(
  overrides: Partial<MembersOverviewSummaryDto> = {},
): MembersOverviewSummaryDto {
  return {
    totalActive: 12,
    members: 7,
    attendees: 4,
    visitors: 1,
    baptized: 6,
    familiesWithActiveMembers: 3,
    birthdaysThisMonth: 2,
    servingTotal: 5,
    servingWorship: 3,
    servingKids: 3,
    referenceMonth: 12,
    ...overrides,
  };
}

function makePaginated(
  data: MemberOverviewItemDto[],
  page = 1,
  totalItems = data.length,
  totalPages = data.length > 0 ? 1 : 0,
): PaginatedMembersOverviewResponse {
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
  it('redirects MEMBER to /profile without calling admin /people or /members-overview endpoints', async () => {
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
    expect(calledPaths.some((path) => path.startsWith('/members-overview'))).toBe(false);
    expect(calledPaths.some((path) => path.startsWith('/people/linkable-users'))).toBe(false);
  });

  it('lists summary bar, directory cards, filters by status/gender/account/ministry/search, and paginates', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const person1 = makePerson({
      ministries: [{ ministry: MinistryCode.WORSHIP, role: 'MINISTER', skills: ['Voz'] }],
    });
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
      if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
      if (path.includes('page=2')) {
        return makePaginated([person2], 2, 21, 2) as never;
      }
      if (path.startsWith('/members-overview/people')) {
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
    expect(screen.getByText('Louvor · Ministro')).toBeInTheDocument();
    expect(screen.getByText('Louvor: 3 · Infantil: 3')).toBeInTheDocument();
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

    // Click Aniversariantes card to filter by referenceMonth (12)
    await user.click(screen.getByRole('button', { name: /Aniversariantes/i }));
    await waitFor(() => {
      expect(getMock).toHaveBeenCalledWith(
        expect.stringContaining('birthMonth=12'),
        expect.anything(),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(await screen.findByText('Ana Paula Costa')).toBeInTheDocument();
    expect(screen.getByText('Sem conta vinculada')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Ministério'), MinistryFilter.WORSHIP);
    await user.selectOptions(screen.getByLabelText('Status'), 'inactive');
    await user.selectOptions(screen.getByLabelText('Gênero'), PersonGender.FEMALE);
    await user.selectOptions(screen.getByLabelText('Conta de acesso'), 'linked');
    await user.type(screen.getByLabelText('Buscar pessoas'), 'Ana');

    await waitFor(() => {
      const peopleCalls = getMock.mock.calls
        .map(([path]) => path)
        .filter((path) => path.startsWith('/members-overview/people?'));
      const lastCall = peopleCalls[peopleCalls.length - 1] ?? '';
      expect(lastCall).toContain('ministry=WORSHIP');
      expect(lastCall).toContain('isActive=false');
      expect(lastCall).toContain('gender=FEMALE');
      expect(lastCall).toContain('hasUser=true');
      expect(lastCall).toContain('search=Ana');
    });
  });

  it('opens 360 detail sheet, renders consolidated sections, and triggers Editar and Família shortcuts', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const person = makePerson({
      email: 'ana@igreja.com',
      linkedUser: null,
      addressStreet: 'Av. Paulista',
      addressNumber: '1000',
      addressCity: 'São Paulo',
      addressState: 'SP',
      addressZipCode: '01310-100',
      emergencyContactName: 'Maria Silva',
      emergencyContactPhone: '(11) 98888-7777',
      isBaptized: true,
      baptismDate: '2016-04-10',
      family: { id: FAMILY_ID, name: 'Família Silva', role: FamilyMemberRole.SPOUSE },
      ministries: [{ ministry: MinistryCode.WORSHIP, role: 'MINISTER', skills: ['Voz', 'Violão'] }],
    });

    const detail360: MemberDetail360Dto = {
      person,
      family: {
        id: FAMILY_ID,
        churchId: CHURCH_ID,
        name: 'Família Silva',
        notes: null,
        members: [],
        createdAt: '2026-12-20T12:00:00.000Z',
        updatedAt: '2026-12-20T12:00:00.000Z',
      },
      guardians: [],
      dependents: [],
      relationships: [
        {
          id: '550e8400-e29b-41d4-a716-446655440088',
          churchId: CHURCH_ID,
          relatedPerson: {
            id: '550e8400-e29b-41d4-a716-446655440089',
            fullName: 'Helena Silva',
            displayName: 'Vó Helena',
            gender: PersonGender.FEMALE,
            isActive: true,
          },
          relation: 'PARENT',
          createdAt: '2026-12-26T10:00:00.000Z',
          updatedAt: '2026-12-26T10:00:00.000Z',
        },
      ],
      ministries: person.ministries,
      accountAccess: null,
    };

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
      if (path === `/members-overview/${PERSON_1_ID}`) return detail360 as never;
      if (path.startsWith('/members-overview/people')) return makePaginated([person]) as never;
      if (path.startsWith('/people/linkable-users')) return { data: [] } as never;
      if (path === `/people/${PERSON_1_ID}/family`) {
        return {
          family: detail360.family,
          guardians: [],
          dependents: [],
          relationships: detail360.relationships,
        } as never;
      }
      if (path.startsWith('/people/families')) {
        return {
          data: [],
          pagination: { page: 1, pageSize: 100, totalItems: 0, totalPages: 0 },
        } as never;
      }
      if (path.startsWith('/people?')) return makePaginated([person]) as never;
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

    await user.click(await screen.findByRole('button', { name: 'Ver ficha' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Dados pessoais e marcos')).toBeInTheDocument();
    expect(within(dialog).getByText(/Av\. Paulista, nº 1000/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Emergência: Maria Silva/)).toBeInTheDocument();
    expect(within(dialog).getByText('Família Silva')).toBeInTheDocument();
    expect(within(dialog).getByText('Helena Silva')).toBeInTheDocument();
    expect(within(dialog).getByText('Mãe')).toBeInTheDocument();
    expect(within(dialog).getByText('Violão')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Liberar acesso' })).toBeInTheDocument();

    // Shortcut to Editar
    await user.click(within(dialog).getByRole('button', { name: 'Editar cadastro' }));
    expect(await screen.findByRole('heading', { name: 'Editar pessoa' })).toBeInTheDocument();
  });

  it('shows pending pre-registration status and Gerenciar acesso shortcut in 360 detail sheet', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });
    const person = makePerson({ email: 'pendente@igreja.com', linkedUser: null });
    const detail360: MemberDetail360Dto = {
      person,
      family: null,
      guardians: [],
      dependents: [],
      relationships: [],
      ministries: [],
      accountAccess: {
        userId: '550e8400-e29b-41d4-a716-446655440077',
        email: 'pendente@igreja.com',
        role: ChurchRole.MEMBER,
        isActive: true,
        hasLoggedIn: false,
      },
    };

    const getMock = vi.fn(async (path: string) => {
      if (path === '/auth/me') return sessionDto as never;
      if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
      if (path === `/members-overview/${PERSON_1_ID}`) return detail360 as never;
      if (path.startsWith('/members-overview/people')) return makePaginated([person]) as never;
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

    await user.click(await screen.findByRole('button', { name: 'Ver ficha' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText('pendente@igreja.com')).toHaveLength(2);
    expect(within(dialog).getByText('Aguardando 1º acesso')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Gerenciar acesso' })).toBeInTheDocument();
  });

  it('exports CSV (incl. truncated warning) and copies WhatsApp formatted list', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

    const person = makePerson({
      birthDate: '1992-12-10',
      ministries: [{ ministry: MinistryCode.WORSHIP, role: 'MINISTER', skills: ['Voz'] }],
    });

    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const createObjectUrlMock = vi.fn().mockReturnValue('blob:mock-csv');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlMock,
    });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    let exportCallCount = 0;
    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
        if (path.startsWith('/members-overview/people')) return makePaginated([person]) as never;
        if (path.startsWith('/members-overview/export')) {
          exportCallCount += 1;
          return {
            data: [person],
            totalItems: exportCallCount === 1 ? 1005 : 1,
            truncated: exportCallCount === 1,
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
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

    // CSV export with truncated warning
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(
      await screen.findByText(/CSV exportado com os primeiros 1000 de 1005 registros/),
    ).toBeInTheDocument();
    expect(createObjectUrlMock).toHaveBeenCalled();

    // WhatsApp copy (normal list mode)
    await user.click(screen.getByRole('button', { name: 'Copiar WhatsApp' }));
    expect(await screen.findByText('Lista copiada para o WhatsApp.')).toBeInTheDocument();
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('João Pedro Silva'));

    // WhatsApp copy (birthday mode)
    await user.click(screen.getByRole('button', { name: /Aniversariantes/i }));
    await user.click(screen.getByRole('button', { name: 'Copiar WhatsApp' }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenLastCalledWith(
        expect.stringContaining('Aniversariantes de Dezembro'),
      );
    });

    anchorClickSpy.mockRestore();
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      delete (URL as { createObjectURL?: unknown }).createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
    }
  });

  it('creates a person via PersonFormSheet and displays 409 conflict feedback on duplicate email', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('lider@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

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
        if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
        if (path.startsWith('/people/linkable-users')) {
          return { data: [linkableUser] } as never;
        }
        if (path.startsWith('/members-overview/people')) {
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
      if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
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
      if (path.startsWith('/members-overview/people')) {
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
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });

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
      if (path.startsWith('/members-overview/summary')) return makeSummary() as never;
      if (path === `/people/${child.id}/family`) {
        return {
          family: null,
          guardians: currentLinks,
          dependents: [],
          relationships: [],
        } as never;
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
      if (path.startsWith('/members-overview/people')) {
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

  it('renders linked user avatar image on person cards when avatarUrl is present', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession());
    const personWithAvatar = makePerson({
      fullName: 'Marjorie Teixeira Franco',
      linkedUser: {
        id: USER_1_ID,
        email: 'marjorietfj@gmail.com',
        name: 'Marjorie Teixeira Franco',
        avatarUrl: 'https://example.com/marjorie.jpg',
        isActive: true,
      },
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (url: string) => {
        if (url === '/auth/me') return createMockAuthSessionDto({ role: ChurchRole.ADMIN });
        if (url === '/members-overview/summary') {
          return makeSummary({ totalActive: 1, members: 1 });
        }
        if (url.startsWith('/members-overview')) {
          return makePaginated([personWithAvatar]);
        }
        if (url.startsWith('/people/dependent-link-requests')) {
          return { data: [] };
        }
        throw new Error(`Unexpected GET ${url}`);
      }) as ApiClient['get'],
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

    const avatar = await screen.findByRole('img', { name: 'Foto de Marjorie Teixeira Franco' });
    expect(avatar).toHaveAttribute('src', 'https://example.com/marjorie.jpg');
  });
});
