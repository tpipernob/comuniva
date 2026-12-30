import {
  ChurchRole,
  FamilyMemberRole,
  MergePeopleDiscardedAccountAction,
  PersonAffiliation,
  PersonGender,
  PersonMembershipStatus,
  PersonMergeConflictField,
  PersonMergeNotesChoice,
  PersonMergeSide,
  type PaginatedPeopleResponse,
  type PersonDto,
  type PersonMergePreviewResponseDto,
} from '@comuniva/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  createFakeAuthClient,
  createMockAuthSessionDto,
  createMockSupabaseSession,
} from '@/features/auth/auth-test-utils';
import { AuthProvider } from '@/features/auth/auth-context';
import type { ApiClient } from '@/lib/api-client';
import { PersonMergeSheet } from './person-merge-sheet';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const PERSON_A_ID = '550e8400-e29b-41d4-a716-446655440010';
const PERSON_B_ID = '550e8400-e29b-41d4-a716-446655440020';
const USER_B_ID = '550e8400-e29b-41d4-a716-446655440030';

function makePerson(overrides: Partial<PersonDto> = {}): PersonDto {
  return {
    id: PERSON_A_ID,
    churchId: CHURCH_ID,
    userId: null,
    fullName: 'Érica',
    displayName: null,
    gender: PersonGender.FEMALE,
    birthDate: null,
    affiliation: PersonAffiliation.CHURCH,
    membershipStatus: PersonMembershipStatus.MEMBER,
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
    email: 'junioraraujoerica+erica@gmail.com',
    phone: null,
    notes: null,
    isActive: true,
    linkedUser: null,
    family: null,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

function renderWithAuth(ui: React.ReactElement, apiClient: ApiClient) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { authClient } = createFakeAuthClient(createMockSupabaseSession('admin@igreja.com'));
  const sessionDto = createMockAuthSessionDto({ role: ChurchRole.ADMIN });
  const wrappedApiClient = {
    ...apiClient,
    get: vi.fn(async (path: string, schema: unknown) => {
      if (path === '/auth/me') {
        return sessionDto;
      }
      return (apiClient.get as (p: string, s: unknown) => Promise<unknown>)(path, schema);
    }),
  } as unknown as ApiClient;

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider authClient={authClient} apiClient={wrappedApiClient}>
        {ui}
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('PersonMergeSheet', () => {
  it('guides admin through selecting duplicate, reviewing smart defaults, and confirming merge', async () => {
    const user = userEvent.setup();
    const personA = makePerson();
    const personB = makePerson({
      id: PERSON_B_ID,
      userId: USER_B_ID,
      fullName: 'Érica Soares Araújo',
      displayName: 'Érica',
      birthDate: '1991-02-03',
      membershipStatus: PersonMembershipStatus.ATTENDEE,
      email: 'ericasoaresaraujo3@gmail.com',
      phone: '44991188413',
      linkedUser: {
        id: USER_B_ID,
        email: 'ericasoaresaraujo3@gmail.com',
        name: 'Érica Soares Araújo',
        avatarUrl: null,
        isActive: true,
      },
    });

    const previewResponse: PersonMergePreviewResponseDto = {
      target: personA,
      source: personB,
      fieldConflicts: [
        {
          field: PersonMergeConflictField.FULL_NAME,
          label: 'Nome completo',
          targetValue: 'Érica',
          sourceValue: 'Érica Soares Araújo',
          defaultChoice: PersonMergeNotesChoice.SOURCE,
          supportsCombine: false,
        },
        {
          field: PersonMergeConflictField.MEMBERSHIP_STATUS,
          label: 'Situação na igreja',
          targetValue: 'Membro',
          sourceValue: 'Congregado',
          defaultChoice: PersonMergeNotesChoice.TARGET,
          supportsCombine: false,
        },
        {
          field: PersonMergeConflictField.EMAIL,
          label: 'E-mail',
          targetValue: 'junioraraujoerica+erica@gmail.com',
          sourceValue: 'ericasoaresaraujo3@gmail.com',
          defaultChoice: PersonMergeNotesChoice.SOURCE,
          supportsCombine: false,
        },
      ],
      autoFilledFields: [
        { field: PersonMergeConflictField.BIRTH_DATE, label: 'Data de nascimento', value: '03/02/1991' },
        { field: PersonMergeConflictField.PHONE, label: 'Telefone / WhatsApp', value: '44991188413' },
      ],
      accountConflict: {
        requiresChoice: false,
        targetAccount: null,
        sourceAccount: {
          userId: USER_B_ID,
          email: 'ericasoaresaraujo3@gmail.com',
          name: 'Érica Soares Araújo',
          role: ChurchRole.MEMBER,
          isActive: true,
          hasLoggedIn: true,
          isPreRegistration: false,
          canDiscard: true,
          discardBlockedReason: null,
        },
        defaultKeep: PersonMergeSide.SOURCE,
      },
      familyConflict: {
        requiresChoice: false,
        sameFamily: false,
        targetFamily: null,
        sourceFamily: {
          id: '550e8400-e29b-41d4-a716-446655440099',
          name: 'Família Araújo',
          role: FamilyMemberRole.SPOUSE,
          members: [
            { personId: PERSON_B_ID, fullName: 'Érica Soares Araújo', role: FamilyMemberRole.SPOUSE },
          ],
        },
        defaultKeep: PersonMergeSide.SOURCE,
      },
      transferSummary: {
        resultingWorshipRole: 'MEMBER',
        worshipTransferredFromSource: false,
        worshipMergedBoth: false,
        worshipAssignmentsFromSource: 0,
        worshipSkillsFromSource: 0,
        resultingKidsRole: null,
        kidsTransferredFromSource: false,
        kidsMergedBoth: false,
        kidsRotationFromSource: 0,
        kidsCheckinsFromSource: 0,
        hasKidsChildProfileFromSource: false,
        guardianLinksFromSource: 1,
        relationshipsFromSource: 0,
      },
    };

    const postMock = vi.fn().mockResolvedValue({
      person: { ...personA, fullName: 'Érica Soares Araújo', email: 'ericasoaresaraujo3@gmail.com', userId: USER_B_ID },
      mergedSourcePersonId: PERSON_B_ID,
      mergedSourceFullName: 'Érica Soares Araújo',
      discardedAccountAction: MergePeopleDiscardedAccountAction.NONE,
      discardedAccountEmail: null,
    });

    const getMock = vi.fn(async (path: string) => {
      if (path.startsWith('/people/merge-preview')) {
        return previewResponse;
      }
      const listResponse: PaginatedPeopleResponse = {
        data: [personA, personB],
        pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
      };
      return listResponse;
    });

    const apiClient = {
      get: getMock,
      post: postMock,
    } as unknown as ApiClient;

    const onClose = vi.fn();
    const onMerged = vi.fn();

    renderWithAuth(
      <PersonMergeSheet person={personA} onClose={onClose} onMerged={onMerged} />,
      apiClient,
    );

    // Step 1 shows candidate Érica Soares Araújo (excluding personA itself)
    expect(await screen.findByText('Érica Soares Araújo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Selecionar' }));

    // Step 2 displays conflicts and auto-filled fields
    expect(await screen.findByText('Campos com valores diferentes (3)')).toBeInTheDocument();
    expect(screen.getByText(/03\/02\/1991/)).toBeInTheDocument();
    expect(screen.getByText(/1 vínculo de responsável\/dependente transferido/)).toBeInTheDocument();

    // Confirm merge
    await user.click(screen.getByRole('button', { name: 'Confirmar mesclagem' }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        '/people/merge',
        {
          targetPersonId: PERSON_A_ID,
          sourcePersonId: PERSON_B_ID,
          fieldChoices: {
            fullName: PersonMergeSide.SOURCE,
            membershipStatus: PersonMergeSide.TARGET,
            email: PersonMergeSide.SOURCE,
          },
        },
        expect.anything(),
      );
    });

    expect(onMerged).toHaveBeenCalledWith(
      'Cadastro de Érica Soares Araújo mesclado em Érica Soares Araújo.',
    );
  });

  it('requires choosing account and family when both records have accounts and different families', async () => {
    const user = userEvent.setup();
    const USER_A_ID = '550e8400-e29b-41d4-a716-446655440031';
    const FAMILY_A_ID = '550e8400-e29b-41d4-a716-446655440091';
    const FAMILY_B_ID = '550e8400-e29b-41d4-a716-446655440092';

    const personA = makePerson({
      userId: USER_A_ID,
      email: 'antigo@igreja.com',
      linkedUser: {
        id: USER_A_ID,
        email: 'antigo@igreja.com',
        name: 'Érica',
        avatarUrl: null,
        isActive: true,
      },
    });
    const personB = makePerson({
      id: PERSON_B_ID,
      userId: USER_B_ID,
      fullName: 'Érica Soares Araújo',
      email: 'ericasoaresaraujo3@gmail.com',
      linkedUser: {
        id: USER_B_ID,
        email: 'ericasoaresaraujo3@gmail.com',
        name: 'Érica Soares Araújo',
        avatarUrl: null,
        isActive: true,
      },
    });

    const previewResponse: PersonMergePreviewResponseDto = {
      target: personA,
      source: personB,
      fieldConflicts: [],
      autoFilledFields: [],
      accountConflict: {
        requiresChoice: true,
        targetAccount: {
          userId: USER_A_ID,
          email: 'antigo@igreja.com',
          name: 'Érica',
          role: ChurchRole.MEMBER,
          isActive: true,
          hasLoggedIn: false,
          isPreRegistration: true,
          canDiscard: true,
          discardBlockedReason: null,
        },
        sourceAccount: {
          userId: USER_B_ID,
          email: 'ericasoaresaraujo3@gmail.com',
          name: 'Érica Soares Araújo',
          role: ChurchRole.MEMBER,
          isActive: true,
          hasLoggedIn: true,
          isPreRegistration: false,
          canDiscard: true,
          discardBlockedReason: null,
        },
        defaultKeep: PersonMergeSide.SOURCE,
      },
      familyConflict: {
        requiresChoice: true,
        sameFamily: false,
        targetFamily: {
          id: FAMILY_A_ID,
          name: 'Família Araújo',
          role: FamilyMemberRole.SPOUSE,
          members: [
            { personId: PERSON_A_ID, fullName: 'Érica', role: FamilyMemberRole.SPOUSE },
          ],
        },
        sourceFamily: {
          id: FAMILY_B_ID,
          name: 'Família Soares',
          role: FamilyMemberRole.RESPONSIBLE,
          members: [
            { personId: PERSON_B_ID, fullName: 'Érica Soares Araújo', role: FamilyMemberRole.RESPONSIBLE },
          ],
        },
        defaultKeep: PersonMergeSide.TARGET,
      },
      transferSummary: {
        resultingWorshipRole: null,
        worshipTransferredFromSource: false,
        worshipMergedBoth: false,
        worshipAssignmentsFromSource: 0,
        worshipSkillsFromSource: 0,
        resultingKidsRole: null,
        kidsTransferredFromSource: false,
        kidsMergedBoth: false,
        kidsRotationFromSource: 0,
        kidsCheckinsFromSource: 0,
        hasKidsChildProfileFromSource: false,
        guardianLinksFromSource: 0,
        relationshipsFromSource: 0,
      },
    };

    const postMock = vi.fn().mockResolvedValue({
      person: { ...personA, userId: USER_B_ID, email: 'ericasoaresaraujo3@gmail.com' },
      mergedSourcePersonId: PERSON_B_ID,
      mergedSourceFullName: 'Érica Soares Araújo',
      discardedAccountAction: MergePeopleDiscardedAccountAction.CANCELLED_PRE_REGISTRATION,
      discardedAccountEmail: 'antigo@igreja.com',
    });

    const getMock = vi.fn(async (path: string) => {
      if (path.startsWith('/people/merge-preview')) {
        return previewResponse;
      }
      return {
        data: [personA, personB],
        pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
      } satisfies PaginatedPeopleResponse;
    });

    const apiClient = { get: getMock, post: postMock } as unknown as ApiClient;
    const onMerged = vi.fn();

    renderWithAuth(
      <PersonMergeSheet person={personA} onClose={vi.fn()} onMerged={onMerged} />,
      apiClient,
    );

    expect(await screen.findByText('Érica Soares Araújo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Selecionar' }));

    expect(
      await screen.findByText('Conta de acesso (ambos possuem conta vinculada)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Núcleo familiar (cadastros em famílias diferentes)')).toBeInTheDocument();
    expect(
      screen.getByText('O pré-cadastro (antigo@igreja.com) será cancelado.'),
    ).toBeInTheDocument();

    // Switch family to SOURCE (Família Soares)
    await user.click(screen.getByText('Família Soares'));
    await user.click(screen.getByRole('button', { name: 'Confirmar mesclagem' }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        '/people/merge',
        {
          targetPersonId: PERSON_A_ID,
          sourcePersonId: PERSON_B_ID,
          fieldChoices: {},
          accountChoice: PersonMergeSide.SOURCE,
          familyChoice: PersonMergeSide.SOURCE,
        },
        expect.anything(),
      );
    });

    expect(onMerged).toHaveBeenCalledWith(
      'Cadastro de Érica Soares Araújo mesclado em Érica. Pré-cadastro antigo@igreja.com cancelado.',
    );
  });
});
