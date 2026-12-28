import {
  ChurchRole,
  ErrorCode,
  FamilyMemberRole,
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  PersonMembershipStatus,
  type MyDependentDto,
  type MyPersonProfileDto,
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
import { MyProfilePage } from './my-profile-page';

// Reference to ensure the component module stays statically linked
void MyProfilePage;

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const PERSON_ID = '550e8400-e29b-41d4-a716-446655440010';

function makeProfile(overrides: Partial<MyPersonProfileDto> = {}): MyPersonProfileDto {
  return {
    id: PERSON_ID,
    churchId: CHURCH_ID,
    userId: USER_ID,
    fullName: 'Maria Silva',
    displayName: 'Mari',
    gender: PersonGender.FEMALE,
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
    email: 'membro@igreja.com',
    phone: '(11) 98888-7777',
    isActive: true,
    family: null,
    ...overrides,
  };
}

describe('MyProfilePage (/profile)', () => {
  it('shows self-onboarding form when person is null and submits POST /people/me', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });

    const createdProfile = makeProfile({
      fullName: 'Maria Silva Oliveira',
      displayName: 'Mari',
      phone: '(11) 99999-1111',
      gender: PersonGender.FEMALE,
    });

    const postMock = vi.fn(async () => createdProfile);
    const apiClient: ApiClient = {
      get: vi.fn(async (path) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/people/me') return { person: null } as never;
        if (path === '/people/me/dependents') return { data: [] } as never;
        if (path === '/people/me/relationships') return { data: [] } as never;
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock as ApiClient['post'],
      patch: vi.fn(async () => {
        throw new Error('Unexpected PATCH');
      }),
      put: vi.fn(async () => {
        throw new Error('Unexpected PUT');
      }),
      delete: vi.fn(async () => {
        throw new Error('Unexpected DELETE');
      }),
    };

    renderAuthApp({
      initialEntries: ['/profile'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByRole('heading', { name: 'Completar meu cadastro' }),
    ).toBeInTheDocument();

    const fullNameInput = screen.getByLabelText('Nome completo');
    expect(fullNameInput).toHaveValue('Maria Silva');
    expect(screen.getByLabelText('E-mail da conta vinculada')).toHaveValue('membro@igreja.com');

    await user.clear(fullNameInput);
    await user.type(fullNameInput, 'Maria Silva Oliveira');
    await user.type(screen.getByLabelText(/Apelido/), 'Mari');
    await user.type(screen.getByLabelText('Telefone / WhatsApp'), '(11) 99999-1111');
    await user.selectOptions(screen.getByLabelText('Gênero'), PersonGender.FEMALE);

    await user.click(screen.getByRole('button', { name: 'Salvar meu cadastro' }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        '/people/me',
        expect.objectContaining({
          fullName: 'Maria Silva Oliveira',
          displayName: 'Mari',
          phone: '(11) 99999-1111',
          gender: PersonGender.FEMALE,
          birthDate: null,
        }),
        expect.anything(),
      );
    });

    expect(await screen.findByText('Cadastro concluído com sucesso.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Meu Perfil' })).toBeInTheDocument();
  });

  it('allows linked active user to edit basic fields via PATCH /people/me without exposing notes', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const initial = makeProfile();
    const updated = makeProfile({
      displayName: 'Mariana',
      phone: '(11) 97777-0000',
    });

    const patchMock = vi.fn(async () => updated);
    const apiClient: ApiClient = {
      get: vi.fn(async (path) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/people/me') return { person: initial } as never;
        if (path === '/people/me/dependents') return { data: [] } as never;
        if (path === '/people/me/family')
          return {
            family: null,
            pendingInvitationsReceived: [],
            pendingInvitationsSent: [],
            pendingLinkRequestsReceived: [],
            pendingLinkRequestsSent: [],
          } as never;
        if (path === '/people/me/relationships') return { data: [] } as never;
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: vi.fn(async () => {
        throw new Error('Unexpected POST');
      }),
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(async () => {
        throw new Error('Unexpected PUT');
      }),
      delete: vi.fn(async () => {
        throw new Error('Unexpected DELETE');
      }),
    };

    renderAuthApp({
      initialEntries: ['/profile'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByRole('heading', { name: 'Meu Perfil' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Observações/i)).not.toBeInTheDocument();

    const displayNameInput = screen.getByLabelText(/Apelido/);
    await user.clear(displayNameInput);
    await user.type(displayNameInput, 'Mariana');

    const phoneInput = screen.getByLabelText('Telefone / WhatsApp');
    await user.clear(phoneInput);
    await user.type(phoneInput, '(11) 97777-0000');

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        '/people/me',
        expect.objectContaining({
          fullName: 'Maria Silva',
          displayName: 'Mariana',
          phone: '(11) 97777-0000',
          gender: PersonGender.FEMALE,
          birthDate: null,
        }),
        expect.anything(),
      );
    });

    expect(await screen.findByText('Perfil atualizado com sucesso.')).toBeInTheDocument();
  });

  it('shows inactive warning and disables controls when person is inactive', async () => {
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const inactive = makeProfile({ isActive: false });

    const apiClient: ApiClient = {
      get: vi.fn(async (path) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/people/me') return { person: inactive } as never;
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: vi.fn(),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/profile'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Seu cadastro está inativo')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome completo')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
  });

  it('displays pt-BR API error message when self-onboarding receives 409 CONFLICT', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });

    const apiClient: ApiClient = {
      get: vi.fn(async (path) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/people/me') return { person: null } as never;
        if (path === '/people/me/dependents') return { data: [] } as never;
        if (path === '/people/me/relationships') return { data: [] } as never;
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: vi.fn(async () => {
        throw new ApiClientError(
          409,
          ErrorCode.CONFLICT,
          'Já existe um cadastro inativo com este e-mail. Procure a liderança para reativá-lo.',
        );
      }),
      patch: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/profile'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(
      await screen.findByRole('heading', { name: 'Completar meu cadastro' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar meu cadastro' }));

    expect(
      await screen.findByText(
        'Já existe um cadastro inativo com este e-mail. Procure a liderança para reativá-lo.',
      ),
    ).toBeInTheDocument();
  });

  it('lists dependents with coGuardians, handles POSSIBLE_DUPLICATE_DEPENDENT confirmation, and edits a dependent', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const profile = makeProfile();

    const CHILD_ID = '550e8400-e29b-41d4-a716-446655440050';
    const existingChild: MyDependentDto = {
      linkId: '550e8400-e29b-41d4-a716-446655440090',
      dependentPersonId: CHILD_ID,
      fullName: 'Pedro Henrique Silva',
      displayName: 'Pedrinho',
      birthDate: '2020-05-10',
      gender: PersonGender.MALE,
      affiliation: PersonAffiliation.CHURCH,
      isActive: true,
      relationship: GuardianRelationship.PARENT,
      isPrimary: true,
      canPickup: true,
      coGuardians: [
        {
          linkId: '550e8400-e29b-41d4-a716-446655440091',
          guardianPersonId: '550e8400-e29b-41d4-a716-446655440060',
          fullName: 'Carlos Silva',
          displayName: 'Carlão',
          phone: '11999991111',
          relationship: GuardianRelationship.PARENT,
          isPrimary: true,
          canPickup: true,
        },
      ],
    };

    const postMock = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiClientError(
          409,
          ErrorCode.CONFLICT,
          'Encontramos um cadastro com a mesma data de nascimento e nome semelhante nesta igreja.',
          { reason: 'POSSIBLE_DUPLICATE_DEPENDENT' },
        ),
      )
      .mockResolvedValueOnce({
        ...existingChild,
        dependentPersonId: '550e8400-e29b-41d4-a716-446655440055',
        fullName: 'Lucas Silva',
        displayName: null,
        coGuardians: [],
      });

    const patchMock = vi.fn(async () => ({ ...existingChild, displayName: 'Pedro' }));

    const apiClient: ApiClient = {
      get: vi.fn(async (path) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/people/me') return { person: profile } as never;
        if (path === '/people/me/dependents') return { data: [existingChild] } as never;
        if (path === '/people/me/family')
          return {
            family: null,
            pendingInvitationsReceived: [],
            pendingInvitationsSent: [],
            pendingLinkRequestsReceived: [],
            pendingLinkRequestsSent: [],
          } as never;
        if (path === '/kids/me/children/care') return { data: [] } as never;
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock as ApiClient['post'],
      patch: patchMock as ApiClient['patch'],
      put: vi.fn(),
      delete: vi.fn(),
    };

    renderAuthApp({
      initialEntries: ['/profile'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Minha Família')).toBeInTheDocument();
    expect(screen.getByText('Filhos e Dependentes')).toBeInTheDocument();
    expect(await screen.findByText('Pedro Henrique Silva')).toBeInTheDocument();
    expect(screen.getByText('Também vinculado a: Carlão')).toBeInTheDocument();

    // Add child -> trigger POSSIBLE_DUPLICATE_DEPENDENT -> confirmNotDuplicate: true
    await user.click(screen.getByRole('button', { name: 'Adicionar filho(a)' }));
    await user.type(
      screen.getByLabelText('Nome completo', { selector: '#dependent-full-name' }),
      'Lucas Silva',
    );
    await user.type(
      screen.getByLabelText('Data de nascimento', { selector: '#dependent-birth-date' }),
      '2021-03-10',
    );
    await user.click(screen.getByRole('button', { name: 'Adicionar dependente' }));

    expect(await screen.findByText('Possível cadastro já existente')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'É outra criança, cadastrar mesmo assim' }),
    );
    await waitFor(() => {
      expect(postMock).toHaveBeenLastCalledWith(
        '/people/me/dependents',
        expect.objectContaining({
          fullName: 'Lucas Silva',
          birthDate: '2021-03-10',
          confirmNotDuplicate: true,
        }),
        expect.anything(),
      );
    });
    expect(await screen.findByText('Dependente cadastrado com sucesso.')).toBeInTheDocument();

    // Edit existing dependent
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    const editDialog = await screen.findByRole('dialog');
    const displayInput = within(editDialog).getByLabelText('Apelido (como gosta de ser chamado)');
    await user.clear(displayInput);
    await user.type(displayInput, 'Pedro');
    await user.click(within(editDialog).getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith(
        `/people/me/dependents/${CHILD_ID}`,
        expect.objectContaining({ displayName: 'Pedro' }),
        expect.anything(),
      );
    });
  });

  it('shows read-only membership status and family summary and autofills address via ViaCEP', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const profile = makeProfile({
      membershipStatus: PersonMembershipStatus.MEMBER,
      joinedChurchAt: '2018-04-12',
      family: {
        id: '550e8400-e29b-41d4-a716-446655440050',
        name: 'Família Silva',
        myRole: FamilyMemberRole.SPOUSE,
        members: [
          {
            personId: PERSON_ID,
            fullName: 'Maria Silva',
            displayName: 'Mari',
            role: FamilyMemberRole.SPOUSE,
          },
        ],
      },
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        cep: '01001-000',
        logradouro: 'Praça da Sé',
        bairro: 'Sé',
        localidade: 'São Paulo',
        uf: 'SP',
      }),
    }) as unknown as typeof fetch;

    try {
      const apiClient: ApiClient = {
        get: vi.fn(async (path) => {
          if (path === '/auth/me') return sessionDto as never;
          if (path === '/people/me') return { person: profile } as never;
          if (path === '/people/me/dependents') return { data: [] } as never;
          if (path === '/people/me/family')
            return {
              family: profile.family,
              pendingInvitationsReceived: [],
              pendingInvitationsSent: [],
              pendingLinkRequestsReceived: [],
              pendingLinkRequestsSent: [],
            } as never;
          if (path === '/people/me/relationships') return { data: [] } as never;
          throw new Error(`Unexpected GET ${path}`);
        }),
        post: vi.fn(),
        patch: vi.fn(async (_path, body) => ({ ...profile, ...(body as object) }) as never),
        put: vi.fn(),
        delete: vi.fn(),
      };

      renderAuthApp({
        initialEntries: ['/profile'],
        authClient: fakeAuth.authClient,
        apiClient,
      });

      expect(await screen.findByText('Situação na igreja (somente leitura)')).toBeInTheDocument();
      expect(screen.getAllByText('Membro').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Desde 12/04/2018')).toBeInTheDocument();
      expect(await screen.findByText('Família Silva')).toBeInTheDocument();

      await user.type(screen.getByLabelText('CEP'), '01001000');
      expect(await screen.findByText(/Endereço preenchido via ViaCEP/i)).toBeInTheDocument();
      expect(screen.getByLabelText('Logradouro')).toHaveValue('Praça da Sé');
      expect(screen.getByLabelText('Bairro')).toHaveValue('Sé');
      expect(screen.getByLabelText('Cidade')).toHaveValue('São Paulo');
      expect(screen.getByLabelText('UF')).toHaveValue('SP');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('allows member to search candidates (min 3 chars), add a kinship link, and remove it', async () => {
    const user = userEvent.setup();
    const fakeAuth = createFakeAuthClient(createMockSupabaseSession('membro@igreja.com'));
    const sessionDto = createMockAuthSessionDto({ role: ChurchRole.MEMBER });
    const profile = makeProfile({ id: PERSON_ID, gender: PersonGender.MALE });
    const MOM_ID = '550e8400-e29b-41d4-a716-446655440077';
    const REL_ID = '550e8400-e29b-41d4-a716-446655440078';

    let relationships: Array<Record<string, unknown>> = [];

    const postMock = vi.fn(async (path: string) => {
      if (path === '/people/me/relationships') {
        const created = {
          id: REL_ID,
          churchId: CHURCH_ID,
          relatedPerson: {
            id: MOM_ID,
            fullName: 'Helena Bonetti',
            displayName: 'Dona Helena',
            gender: PersonGender.FEMALE,
            isActive: true,
          },
          relation: 'PARENT',
          createdAt: '2026-12-26T10:00:00.000Z',
          updatedAt: '2026-12-26T10:00:00.000Z',
        };
        relationships = [created];
        return created as never;
      }
      throw new Error(`Unexpected POST ${path}`);
    });

    const deleteMock = vi.fn(async (path: string) => {
      if (path === `/people/me/relationships/${REL_ID}`) {
        relationships = [];
        return undefined as never;
      }
      throw new Error(`Unexpected DELETE ${path}`);
    });

    const apiClient: ApiClient = {
      get: vi.fn(async (path: string) => {
        if (path === '/auth/me') return sessionDto as never;
        if (path === '/people/me') return { person: profile } as never;
        if (path === '/people/me/dependents') return { data: [] } as never;
        if (path === '/people/me/relationships') return { data: relationships } as never;
        if (path.startsWith('/people/me/relationship-candidates?search=')) {
          return {
            data: [{ id: MOM_ID, fullName: 'Helena Bonetti', displayName: 'Dona Helena' }],
          } as never;
        }
        throw new Error(`Unexpected GET ${path}`);
      }),
      post: postMock as ApiClient['post'],
      patch: vi.fn(),
      put: vi.fn(),
      delete: deleteMock as ApiClient['delete'],
    };

    renderAuthApp({
      initialEntries: ['/profile'],
      authClient: fakeAuth.authClient,
      apiClient,
    });

    expect(await screen.findByText('Meus parentescos')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Buscar por nome (mín. 3 letras)'), 'Hel');
    await screen.findByRole('option', { name: /Helena Bonetti/ });
    await user.selectOptions(screen.getByLabelText('Selecionar pessoa'), MOM_ID);
    await user.click(screen.getByRole('button', { name: 'Adicionar parentesco' }));

    expect(await screen.findByText('Parentesco adicionado com sucesso.')).toBeInTheDocument();
    expect(screen.getByText('Helena Bonetti')).toBeInTheDocument();
    expect(screen.getByText('Mãe')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remover parentesco com Helena Bonetti' }));
    expect(await screen.findByText('Parentesco removido.')).toBeInTheDocument();
    expect(deleteMock).toHaveBeenCalledWith(`/people/me/relationships/${REL_ID}`);
  });
});
