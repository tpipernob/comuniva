import {
  PersonGender,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipFunctionCategory,
  WorshipSkillPriority,
  WorshipSlotGender,
  WorshipTeamRole,
  type WorshipConstraintDto,
  type WorshipFunctionDto,
  type WorshipScheduleServiceDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ScheduleMemberPicker } from './schedule-member-picker';

const CHURCH_ID = '550e8400-e29b-41d4-a716-446655440000';
const SCHEDULE_ID = '550e8400-e29b-41d4-a716-446655440100';
const SVC_1 = '550e8400-e29b-41d4-a716-446655440201';
const SVC_2 = '550e8400-e29b-41d4-a716-446655440202';

const FN_VOCAL: WorshipFunctionDto = {
  id: '550e8400-e29b-41d4-a716-446655440301',
  churchId: CHURCH_ID,
  name: 'Vocal',
  slug: 'vocal',
  category: WorshipFunctionCategory.VOCAL,
  displayOrder: 20,
  isActive: true,
  createdAt: '2026-04-01T12:00:00.000Z',
  updatedAt: '2026-04-01T12:00:00.000Z',
};

const FN_GUITAR: WorshipFunctionDto = {
  id: '550e8400-e29b-41d4-a716-446655440302',
  churchId: CHURCH_ID,
  name: 'Violão',
  slug: 'violao',
  category: WorshipFunctionCategory.INSTRUMENT,
  displayOrder: 30,
  isActive: true,
  createdAt: '2026-04-01T12:00:00.000Z',
  updatedAt: '2026-04-01T12:00:00.000Z',
};

function makeMember(params: {
  id: string;
  fullName: string;
  displayName?: string | null;
  gender?: PersonGender | null;
  skills: Array<{ fn: WorshipFunctionDto; priority: WorshipSkillPriority }>;
  allowedCombinations?: WorshipTeamMemberPublicDto['allowedCombinations'];
}): WorshipTeamMemberPublicDto {
  return {
    id: params.id,
    churchId: CHURCH_ID,
    personId: params.id,
    person: {
      id: params.id,
      fullName: params.fullName,
      displayName: params.displayName ?? null,
      gender: params.gender ?? null,
      isActive: true,
      hasLinkedUser: true,
    },
    role: WorshipTeamRole.MEMBER,
    isActive: true,
    skills: params.skills.map((s, idx) => ({
      id: `${params.id.slice(0, -1)}${idx}`,
      functionId: s.fn.id,
      functionName: s.fn.name,
      functionSlug: s.fn.slug,
      functionCategory: s.fn.category,
      priority: s.priority,
    })),
    allowedCombinations: params.allowedCombinations ?? [],
    createdAt: '2026-04-01T12:00:00.000Z',
    updatedAt: '2026-04-01T12:00:00.000Z',
  };
}

// Intentionally ordered by fullName (NOT displayName) to prove sorting fixes the random-looking order
const MEMBERS: WorshipTeamMemberPublicDto[] = [
  makeMember({
    id: '550e8400-e29b-41d4-a716-446655440401',
    fullName: 'André Souza',
    displayName: 'Zé',
    gender: PersonGender.MALE,
    skills: [{ fn: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY }],
  }),
  makeMember({
    id: '550e8400-e29b-41d4-a716-446655440402',
    fullName: 'Zélia Oliveira',
    displayName: 'Ágata',
    gender: PersonGender.FEMALE,
    skills: [{ fn: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY }],
  }),
  makeMember({
    id: '550e8400-e29b-41d4-a716-446655440403',
    fullName: 'Beatriz Lima',
    displayName: 'Bia',
    gender: PersonGender.FEMALE,
    skills: [{ fn: FN_VOCAL, priority: WorshipSkillPriority.SECONDARY }],
  }),
  makeMember({
    id: '550e8400-e29b-41d4-a716-446655440404',
    fullName: 'Carlos Drum',
    displayName: 'Carlão',
    gender: PersonGender.MALE,
    skills: [{ fn: FN_GUITAR, priority: WorshipSkillPriority.PRIMARY }],
  }),
  makeMember({
    id: '550e8400-e29b-41d4-a716-446655440405',
    fullName: 'Helena Silva',
    displayName: 'Lena',
    gender: null,
    skills: [{ fn: FN_VOCAL, priority: WorshipSkillPriority.PRIMARY }],
  }),
];

function makeService(
  id: string,
  assignments: WorshipScheduleServiceDto['assignments'] = [],
): WorshipScheduleServiceDto {
  return {
    id,
    scheduleId: SCHEDULE_ID,
    title: id === SVC_1 ? 'Culto Domingo' : 'Culto Quarta',
    serviceDate: id === SVC_1 ? '2026-05-03' : '2026-05-06',
    startTime: '19:00',
    notes: null,
    slots: [],
    assignments,
  };
}

describe('ScheduleMemberPicker', () => {
  it('groups qualified members into Titulares and Reservas sorted A-Z by displayName and hides unqualified members by default', async () => {
    const user = userEvent.setup();
    const svc1 = makeService(SVC_1);

    render(
      <ScheduleMemberPicker
        mode="select"
        ariaLabel="Selecionar vocal"
        teamMembers={MEMBERS}
        allServices={[svc1]}
        service={svc1}
        constraints={[]}
        targetFunction={FN_VOCAL}
        vocalGender={WorshipSlotGender.ANY}
        onSelect={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Selecionar vocal' }));

    const listbox = await screen.findByRole('listbox', { name: 'Selecionar vocal' });
    expect(within(listbox).getByText('Titulares (3)')).toBeInTheDocument();
    expect(within(listbox).getByText('Reservas (1)')).toBeInTheDocument();
    expect(within(listbox).queryByText('Carlão')).not.toBeInTheDocument();

    const options = within(listbox).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      expect.stringContaining('Ágata'),
      expect.stringContaining('Lena'),
      expect.stringContaining('Zé'),
      expect.stringContaining('Bia'),
    ]);
  });

  it('keeps the exception toggle visible even when search finds no qualified member, preserving the typed query', async () => {
    const user = userEvent.setup();
    const svc1 = makeService(SVC_1);
    const onSelect = vi.fn();

    render(
      <ScheduleMemberPicker
        mode="select"
        ariaLabel="Selecionar vocal"
        teamMembers={MEMBERS}
        allServices={[svc1]}
        service={svc1}
        constraints={[]}
        targetFunction={FN_VOCAL}
        vocalGender={WorshipSlotGender.ANY}
        onSelect={onSelect}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Selecionar vocal' }));
    await user.type(screen.getByRole('textbox', { name: 'Buscar pessoa' }), 'carlao');

    expect(
      screen.getByText('Nenhuma pessoa habilitada encontrada para esta busca.'),
    ).toBeInTheDocument();

    const toggle = screen.getByRole('button', {
      name: /Mostrar outras pessoas \(exceção\) \(1\)/i,
    });
    await user.click(toggle);

    expect(screen.getByText('Outras pessoas (exceção) (1)')).toBeInTheDocument();
    expect(screen.getByText('Sem habilidade')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Carlão/i }));
    expect(onSelect).toHaveBeenCalledWith(MEMBERS[3]!.id);
  });

  it('filters vocalists by gender when active and lifts the filter on "Ver todos os gêneros"', async () => {
    const user = userEvent.setup();
    const svc1 = makeService(SVC_1);

    render(
      <ScheduleMemberPicker
        mode="select"
        ariaLabel="Selecionar vocal feminino"
        teamMembers={MEMBERS}
        allServices={[svc1]}
        service={svc1}
        constraints={[]}
        targetFunction={FN_VOCAL}
        vocalGender={WorshipSlotGender.FEMALE}
        onSelect={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Selecionar vocal feminino' }));

    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByText('Titulares (1)')).toBeInTheDocument();
    expect(within(listbox).getByText('Reservas (1)')).toBeInTheDocument();
    expect(within(listbox).queryByText(/Zé/)).not.toBeInTheDocument();
    expect(within(listbox).queryByText(/Lena/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mostrar outras pessoas \(exceção\)/i }));
    expect(within(listbox).getByText('Outro gênero')).toBeInTheDocument();
    expect(within(listbox).getByText('Sem gênero')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver todos os gêneros' }));
    expect(within(listbox).getByText('Titulares (3)')).toBeInTheDocument();
  });

  it('renders workload, same-service function, unavailability/limit badges, and disables duplicates', async () => {
    const user = userEvent.setup();

    const svc1 = makeService(SVC_1, [
      {
        id: 'assign-1',
        serviceId: SVC_1,
        functionId: FN_GUITAR.id,
        functionName: 'Violão',
        functionCategory: WorshipFunctionCategory.INSTRUMENT,
        functionDisplayOrder: 30,
        teamMemberId: MEMBERS[0]!.id, // Zé already playing guitar in SVC_1
        personId: MEMBERS[0]!.personId,
        memberName: 'Zé',
        memberGender: PersonGender.MALE,
      },
      {
        id: 'assign-2',
        serviceId: SVC_1,
        functionId: FN_VOCAL.id,
        functionName: 'Vocal',
        functionCategory: WorshipFunctionCategory.VOCAL,
        functionDisplayOrder: 20,
        teamMemberId: MEMBERS[1]!.id, // Ágata already in Vocal in SVC_1
        personId: MEMBERS[1]!.personId,
        memberName: 'Ágata',
        memberGender: PersonGender.FEMALE,
      },
    ]);

    const svc2 = makeService(SVC_2, [
      {
        id: 'assign-3',
        serviceId: SVC_2,
        functionId: FN_VOCAL.id,
        functionName: 'Vocal',
        functionCategory: WorshipFunctionCategory.VOCAL,
        functionDisplayOrder: 20,
        teamMemberId: MEMBERS[2]!.id, // Bia in SVC_2 (1 culto)
        personId: MEMBERS[2]!.personId,
        memberName: 'Bia',
        memberGender: PersonGender.FEMALE,
      },
    ]);

    const constraints: WorshipConstraintDto[] = [
      {
        id: 'c-1',
        scheduleId: SCHEDULE_ID,
        teamMemberId: MEMBERS[0]!.id,
        memberName: 'Zé',
        type: WorshipConstraintType.UNAVAILABLE_SERVICE,
        severity: WorshipConstraintSeverity.HARD,
        serviceId: SVC_1,
        serviceTitle: 'Culto Domingo',
        serviceDate: '2026-05-03',
        startTime: '19:00',
        maxServices: null,
        targetTeamMemberId: null,
        targetMemberName: null,
        pairMode: null,
        reason: 'Viagem',
        createdAt: '2026-04-01T12:00:00.000Z',
        updatedAt: '2026-04-01T12:00:00.000Z',
      },
      {
        id: 'c-2',
        scheduleId: SCHEDULE_ID,
        teamMemberId: MEMBERS[2]!.id,
        memberName: 'Bia',
        type: WorshipConstraintType.MAX_SERVICES_PER_MONTH,
        severity: WorshipConstraintSeverity.SOFT,
        serviceId: null,
        serviceTitle: null,
        serviceDate: null,
        startTime: null,
        maxServices: 1,
        targetTeamMemberId: null,
        targetMemberName: null,
        pairMode: null,
        reason: null,
        createdAt: '2026-04-01T12:00:00.000Z',
        updatedAt: '2026-04-01T12:00:00.000Z',
      },
    ];

    render(
      <ScheduleMemberPicker
        mode="select"
        ariaLabel="Selecionar vocal"
        teamMembers={MEMBERS}
        allServices={[svc1, svc2]}
        service={svc1}
        constraints={constraints}
        targetFunction={FN_VOCAL}
        vocalGender={WorshipSlotGender.ANY}
        onSelect={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Selecionar vocal' }));

    const agataOption = screen.getByRole('option', { name: /Ágata/i });
    expect(agataOption).toBeDisabled();
    expect(within(agataOption).getByText('Já nesta função')).toBeInTheDocument();
    expect(within(agataOption).getByText('1 culto')).toBeInTheDocument();

    const zeOption = screen.getByRole('option', { name: /Zé/i });
    expect(zeOption).not.toBeDisabled();
    expect(within(zeOption).getByText('No culto: Violão')).toBeInTheDocument();
    expect(within(zeOption).getByText('Indisponível')).toBeInTheDocument();

    const biaOption = screen.getByRole('option', { name: /Bia/i });
    expect(within(biaOption).getByText('Pref. máx. (1/1)')).toBeInTheDocument();
  });

  it('supports swap mode disabling the current assignee and calling onSelect on replacement', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const svc1 = makeService(SVC_1, [
      {
        id: 'assign-current',
        serviceId: SVC_1,
        functionId: FN_VOCAL.id,
        functionName: 'Vocal',
        functionCategory: WorshipFunctionCategory.VOCAL,
        functionDisplayOrder: 20,
        teamMemberId: MEMBERS[1]!.id,
        personId: MEMBERS[1]!.personId,
        memberName: 'Ágata',
        memberGender: PersonGender.FEMALE,
      },
    ]);

    render(
      <ScheduleMemberPicker
        mode="swap"
        ariaLabel="Trocar Ágata em Vocal"
        teamMembers={MEMBERS}
        allServices={[svc1]}
        service={svc1}
        constraints={[]}
        targetFunction={FN_VOCAL}
        vocalGender={WorshipSlotGender.ANY}
        currentAssignmentId="assign-current"
        currentAssigneeMemberId={MEMBERS[1]!.id}
        onSelect={onSelect}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Trocar Ágata em Vocal' }));

    const currentOption = screen.getByRole('option', { name: /Ágata/i });
    expect(currentOption).toBeDisabled();
    expect(within(currentOption).getByText('Atual')).toBeInTheDocument();

    await user.click(screen.getByRole('option', { name: /Bia/i }));
    expect(onSelect).toHaveBeenCalledWith(MEMBERS[2]!.id);
  });

  it('renders a mobile bottom-sheet dialog inside viewport on narrow screens and closes cleanly', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const originalInnerWidth = window.innerWidth;
    const originalInnerHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 667 });

    try {
      const svc1 = makeService(SVC_1, [
        {
          id: 'assign-current',
          serviceId: SVC_1,
          functionId: FN_VOCAL.id,
          functionName: 'Vocal',
          functionCategory: WorshipFunctionCategory.VOCAL,
          functionDisplayOrder: 20,
          teamMemberId: MEMBERS[1]!.id,
          personId: MEMBERS[1]!.personId,
          memberName: 'Ágata',
          memberGender: PersonGender.FEMALE,
        },
      ]);

      render(
        <ScheduleMemberPicker
          mode="swap"
          ariaLabel="Trocar Ágata em Vocal"
          teamMembers={MEMBERS}
          allServices={[svc1]}
          service={svc1}
          constraints={[]}
          targetFunction={FN_VOCAL}
          vocalGender={WorshipSlotGender.ANY}
          currentAssignmentId="assign-current"
          currentAssigneeMemberId={MEMBERS[1]!.id}
          onSelect={onSelect}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Trocar Ágata em Vocal' }));

      const dialog = screen.getByRole('dialog', { name: 'Trocar Ágata em Vocal' });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog.className).toContain('max-h-[85dvh]');
      expect(
        within(dialog).getByRole('listbox', { name: 'Trocar Ágata em Vocal' }),
      ).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Fechar seleção de pessoa' }));
      expect(
        screen.queryByRole('dialog', { name: 'Trocar Ágata em Vocal' }),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Trocar Ágata em Vocal' }));
      await user.click(screen.getByRole('option', { name: /Bia/i }));
      expect(onSelect).toHaveBeenCalledWith(MEMBERS[2]!.id);
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: originalInnerHeight,
      });
    }
  });

  it('clamps desktop popover within horizontal bounds and flips upward near the bottom edge', async () => {
    const user = userEvent.setup();
    const originalInnerWidth = window.innerWidth;
    const originalInnerHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 768 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 });

    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 40,
      y: 620,
      top: 620,
      left: 40,
      right: 120,
      bottom: 652,
      width: 80,
      height: 32,
      toJSON: () => ({}),
    } as DOMRect);

    try {
      const svc1 = makeService(SVC_1);

      render(
        <ScheduleMemberPicker
          mode="swap"
          ariaLabel="Trocar pessoa"
          teamMembers={MEMBERS}
          allServices={[svc1]}
          service={svc1}
          constraints={[]}
          targetFunction={FN_VOCAL}
          vocalGender={WorshipSlotGender.ANY}
          onSelect={vi.fn()}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Trocar pessoa' }));

      const listbox = screen.getByRole('listbox', { name: 'Trocar pessoa' });
      const popover = listbox.parentElement as HTMLElement;
      expect(Number.parseFloat(popover.style.left)).toBeGreaterThanOrEqual(12);
      expect(popover.style.bottom).not.toBe('');
      expect(popover.style.top).toBe('');
    } finally {
      rectSpy.mockRestore();
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: originalInnerHeight,
      });
    }
  });
});
