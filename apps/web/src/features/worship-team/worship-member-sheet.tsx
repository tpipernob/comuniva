import {
  ChurchRole,
  CreateWorshipTeamMemberSchema,
  UpdateMyWorshipSkillsSchema,
  UpdateWorshipTeamMemberSchema,
  WorshipSkillPriority,
  WorshipTeamRole,
  canonicalizeFunctionPair,
  type EligibleWorshipPersonDto,
  type WorshipFunctionDto,
  type WorshipMemberSkillInput,
  type WorshipTeamMemberListItemDto,
} from '@comuniva/shared';
import { Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { formatGenderLabel } from '@/features/people/people-helpers';
import {
  WORSHIP_CATEGORY_LABELS,
  WORSHIP_PRIORITY_LABELS,
  WORSHIP_ROLE_LABELS,
  buildPossibleCombinationPairs,
  getWorshipTeamErrorMessage,
  pairKey,
} from './worship-team-helpers';
import {
  useCreateWorshipMemberMutation,
  useEligibleWorshipPeopleQuery,
  useUpdateMyWorshipSkillsMutation,
  useUpdateWorshipMemberMutation,
} from './worship-team-hooks';

export interface WorshipMemberSheetProps {
  isOpen: boolean;
  mode?: 'manager' | 'self';
  member: WorshipTeamMemberListItemDto | null;
  functions: WorshipFunctionDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface InnerMemberFormProps {
  mode: 'manager' | 'self';
  member: WorshipTeamMemberListItemDto | null;
  functions: WorshipFunctionDto[];
  eligiblePeople: EligibleWorshipPersonDto[];
  isLoadingEligible: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function InnerMemberForm({
  mode,
  member,
  functions,
  eligiblePeople,
  isLoadingEligible,
  onClose,
  onSaved,
}: InnerMemberFormProps) {
  const isSelfMode = mode === 'self';
  const isEditing = member !== null;
  const { role: globalRole } = useAuth();
  const isAdmin = globalRole === ChurchRole.ADMIN;
  const isLeaderLocked = !isAdmin && isEditing && member.role === WorshipTeamRole.LEADER;
  const createMutation = useCreateWorshipMemberMutation();
  const updateMutation = useUpdateWorshipMemberMutation();
  const updateMySkillsMutation = useUpdateMyWorshipSkillsMutation();

  const [personId, setPersonId] = useState(member?.personId ?? '');
  const [role, setRole] = useState<WorshipTeamRole>(member?.role ?? WorshipTeamRole.MEMBER);
  const [notes, setNotes] = useState(member?.notes ?? '');
  const [isActive, setIsActive] = useState(member?.isActive ?? true);
  const [selectedSkills, setSelectedSkills] = useState<Record<string, WorshipSkillPriority>>(() => {
    if (!member) {
      return {};
    }
    const initial: Record<string, WorshipSkillPriority> = {};
    for (const skill of member.skills) {
      initial[skill.functionId] = skill.priority;
    }
    return initial;
  });
  const [selectedComboKeys, setSelectedComboKeys] = useState<string[]>(() => {
    if (!member) {
      return [];
    }
    return member.allowedCombinations.map((combo) => pairKey(combo.functionAId, combo.functionBId));
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting =
    createMutation.isPending || updateMutation.isPending || updateMySkillsMutation.isPending;

  const functionsById = useMemo(() => {
    const map = new Map<string, WorshipFunctionDto>();
    for (const fn of functions) {
      map.set(fn.id, fn);
    }
    if (member) {
      for (const skill of member.skills) {
        if (!map.has(skill.functionId)) {
          map.set(skill.functionId, {
            id: skill.functionId,
            churchId: member.churchId,
            name: skill.functionName,
            slug: skill.functionSlug,
            category: skill.functionCategory,
            displayOrder: 999,
            isActive: false,
            createdAt: member.createdAt,
            updatedAt: member.updatedAt,
          });
        }
      }
    }
    return map;
  }, [functions, member]);

  const selectableFunctions = useMemo(() => {
    const assignedIds = new Set(member?.skills.map((s) => s.functionId) ?? []);
    return [...functionsById.values()]
      .filter((fn) => fn.isActive || assignedIds.has(fn.id))
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  }, [functionsById, member]);

  const skillList: WorshipMemberSkillInput[] = useMemo(
    () =>
      Object.entries(selectedSkills).map(([functionId, priority]) => ({
        functionId,
        priority,
      })),
    [selectedSkills],
  );

  const possiblePairs = useMemo(
    () => buildPossibleCombinationPairs(skillList, functionsById),
    [skillList, functionsById],
  );

  const validPairMap = useMemo(() => {
    const map = new Map<string, { functionAId: string; functionBId: string }>();
    for (const pair of possiblePairs) {
      map.set(pair.key, { functionAId: pair.functionAId, functionBId: pair.functionBId });
    }
    return map;
  }, [possiblePairs]);

  function toggleSkill(functionId: string) {
    setSelectedSkills((prev) => {
      if (prev[functionId]) {
        const next = { ...prev };
        delete next[functionId];
        setSelectedComboKeys((prevCombos) =>
          prevCombos.filter((key) => !key.split(':').includes(functionId)),
        );
        return next;
      }
      return {
        ...prev,
        [functionId]: WorshipSkillPriority.PRIMARY,
      };
    });
  }

  function updateSkillPriority(functionId: string, priority: WorshipSkillPriority) {
    setSelectedSkills((prev) => ({
      ...prev,
      [functionId]: priority,
    }));
  }

  function toggleCombination(key: string) {
    setSelectedComboKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const allowedCombinations = selectedComboKeys
      .map((key) => validPairMap.get(key))
      .filter((pair): pair is { functionAId: string; functionBId: string } => pair !== undefined)
      .map((pair) => canonicalizeFunctionPair(pair.functionAId, pair.functionBId));

    if (!isEditing) {
      const parsed = CreateWorshipTeamMemberSchema.safeParse({
        personId,
        role,
        notes,
        skills: skillList,
        allowedCombinations,
      });

      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
        return;
      }

      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Membro adicionado à equipe de louvor.');
      } catch (error) {
        setErrorMessage(
          getWorshipTeamErrorMessage(
            error,
            'Não foi possível adicionar o membro. Tente novamente.',
          ),
        );
      }
      return;
    }

    if (isSelfMode) {
      const parsed = UpdateMyWorshipSkillsSchema.safeParse({
        skills: skillList,
        allowedCombinations,
      });

      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
        return;
      }

      try {
        await updateMySkillsMutation.mutateAsync(parsed.data);
        onSaved('Suas habilidades e combinações foram atualizadas.');
      } catch (error) {
        setErrorMessage(
          getWorshipTeamErrorMessage(
            error,
            'Não foi possível atualizar suas habilidades. Tente novamente.',
          ),
        );
      }
      return;
    }

    const parsed = UpdateWorshipTeamMemberSchema.safeParse({
      role,
      isActive,
      notes,
      skills: skillList,
      allowedCombinations,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: member.id, input: parsed.data });
      onSaved('Membro da equipe atualizado com sucesso.');
    } catch (error) {
      setErrorMessage(
        getWorshipTeamErrorMessage(error, 'Não foi possível atualizar o membro. Tente novamente.'),
      );
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="flex flex-col gap-4"
    >
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      {isEditing ? (
        <div className="rounded-lg border border-border bg-surface-muted/40 px-3.5 py-2.5">
          <p className="text-sm font-semibold text-ink">
            {member.person.fullName}
            {member.person.displayName ? ` (${member.person.displayName})` : ''}
          </p>
          <p className="text-xs text-muted">{formatGenderLabel(member.person.gender)}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="worship-member-person" className="text-sm font-medium text-ink">
            Pessoa *
          </label>
          {!isLoadingEligible && eligiblePeople.length === 0 ? (
            <Alert variant="warning">
              Nenhuma pessoa elegível disponível. Cadastre novas pessoas em{' '}
              <Link to="/people" className="font-medium underline" onClick={onClose}>
                Pessoas
              </Link>{' '}
              ou peça para completarem o cadastro em Meu Perfil.
            </Alert>
          ) : (
            <select
              id="worship-member-person"
              value={personId}
              onChange={(event) => setPersonId(event.target.value)}
              disabled={isSubmitting || isLoadingEligible}
              required
              className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">
                {isLoadingEligible ? 'Carregando pessoas...' : 'Selecione uma pessoa'}
              </option>
              {eligiblePeople.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.fullName}
                  {person.displayName ? ` (${person.displayName})` : ''} —{' '}
                  {formatGenderLabel(person.gender)}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {!isSelfMode ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="worship-member-role" className="text-sm font-medium text-ink">
            Papel no ministério
          </label>
          <select
            id="worship-member-role"
            value={role}
            onChange={(event) => setRole(event.target.value as WorshipTeamRole)}
            disabled={isSubmitting || isLeaderLocked}
            className="flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {Object.values(WorshipTeamRole)
              .filter(
                (roleOption) =>
                  isAdmin ||
                  isLeaderLocked ||
                  roleOption !== WorshipTeamRole.LEADER,
              )
              .map((roleOption) => (
                <option key={roleOption} value={roleOption}>
                  {WORSHIP_ROLE_LABELS[roleOption]}
                </option>
              ))}
          </select>
          {!isAdmin ? (
            <p className="text-xs text-muted">
              Somente administradores podem promover, alterar ou remover líderes do ministério.
            </p>
          ) : null}
        </div>
      ) : null}

      <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-3.5">
        <legend className="px-1 text-sm font-medium text-ink">
          Funções e prioridade (Principal / Reserva)
        </legend>

        {selectableFunctions.length === 0 ? (
          <p className="text-xs text-muted">
            Nenhuma função cadastrada ainda. Cadastre as funções na aba Funções e Instrumentos.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {selectableFunctions.map((fn) => {
              const priority = selectedSkills[fn.id];
              const isChecked = priority !== undefined;

              return (
                <div
                  key={fn.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-surface-muted/20 px-3 py-2"
                >
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleSkill(fn.id)}
                      disabled={isSubmitting}
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    <span className="font-medium">{fn.name}</span>
                    <span className="text-xs text-muted">
                      ({WORSHIP_CATEGORY_LABELS[fn.category]})
                    </span>
                    {!fn.isActive ? <Badge variant="secondary">Inativa</Badge> : null}
                  </label>

                  {isChecked ? (
                    <div
                      className="flex items-center gap-1"
                      role="group"
                      aria-label={`Prioridade em ${fn.name}`}
                    >
                      {(
                        [WorshipSkillPriority.PRIMARY, WorshipSkillPriority.SECONDARY] as const
                      ).map((option) => (
                        <button
                          key={option}
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => updateSkillPriority(fn.id, option)}
                          className={
                            priority === option
                              ? 'rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-fg'
                              : 'rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-muted hover:text-ink'
                          }
                        >
                          {WORSHIP_PRIORITY_LABELS[option]}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-3.5">
        <legend className="px-1 text-sm font-medium text-ink">
          Combinações simultâneas permitidas no mesmo culto
        </legend>

        {possiblePairs.length === 0 ? (
          <p className="text-xs text-muted">
            Selecione 2 ou mais funções acima para liberar combinações simultâneas (ex.: Violão +
            Vocal).
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {possiblePairs.map((pair) => {
              const checked = selectedComboKeys.includes(pair.key);
              return (
                <label
                  key={pair.key}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2 text-sm text-ink"
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCombination(pair.key)}
                      disabled={isSubmitting}
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    <span>{pair.label}</span>
                  </span>
                  {pair.isSuggested ? (
                    <Badge variant="primary" className="gap-1">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Sugerida
                    </Badge>
                  ) : null}
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      {!isSelfMode ? (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="worship-member-notes" className="text-sm font-medium text-ink">
              Observações internas (liderança do louvor)
            </label>
            <textarea
              id="worship-member-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Observações visíveis apenas para líderes..."
              disabled={isSubmitting}
              className="flex w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          {isEditing ? (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                disabled={isSubmitting || isLeaderLocked}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Ativo na equipe de louvor</span>
            </label>
          ) : null}
        </>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={
            isSubmitting ||
            (!isSelfMode && !isEditing && !isLoadingEligible && eligiblePeople.length === 0)
          }
        >
          {isSubmitting
            ? 'Salvando...'
            : isSelfMode
              ? 'Salvar minhas funções'
              : isEditing
                ? 'Salvar alterações'
                : 'Adicionar à equipe'}
        </Button>
      </div>
    </form>
  );
}

export function WorshipMemberSheet({
  isOpen,
  mode = 'manager',
  member,
  functions,
  onClose,
  onSaved,
}: WorshipMemberSheetProps) {
  const isSelfMode = mode === 'self';
  const isEditing = member !== null;
  const eligibleQuery = useEligibleWorshipPeopleQuery({}, isOpen && !isSelfMode && !isEditing);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="worship-member-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="worship-member-title" className="text-base font-semibold text-ink">
            {isSelfMode
              ? 'Minhas funções e combinações'
              : member
                ? 'Editar membro do louvor'
                : 'Adicionar membro ao louvor'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário de membro"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerMemberForm
            key={member ? `${mode}-${member.id}-${member.updatedAt}` : 'new-member'}
            mode={mode}
            member={member}
            functions={functions}
            eligiblePeople={eligibleQuery.data?.data ?? []}
            isLoadingEligible={eligibleQuery.isPending}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
