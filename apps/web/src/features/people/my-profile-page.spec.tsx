import { ChurchRole, ErrorCode, PersonGender, type MyPersonProfileDto } from '@comuniva/shared';
import { screen, waitFor } from '@testing-library/react';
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
    email: 'membro@igreja.com',
    phone: '(11) 98888-7777',
    isActive: true,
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
        {
          fullName: 'Maria Silva Oliveira',
          displayName: 'Mari',
          phone: '(11) 99999-1111',
          gender: PersonGender.FEMALE,
        },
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
        {
          fullName: 'Maria Silva',
          displayName: 'Mariana',
          phone: '(11) 97777-0000',
          gender: PersonGender.FEMALE,
        },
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
});
