import {
  PersonGender,
  WorshipFunctionCategory,
  WorshipSlotGender,
  type WorshipConstraintDto,
  type WorshipFunctionDto,
  type WorshipScheduleServiceDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';
import { ArrowLeftRight, Check, ChevronDown, Search, Users, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import {
  buildMemberPickerData,
  formatWorkloadLabel,
  getMemberDisplayName,
  type MemberPickerCandidate,
} from './schedule-member-picker-helpers';
import { SLOT_GENDER_LABELS } from './worship-scheduling-helpers';

export interface ScheduleMemberPickerProps {
  mode: 'select' | 'swap';
  ariaLabel: string;
  teamMembers: WorshipTeamMemberPublicDto[];
  allServices: WorshipScheduleServiceDto[];
  service: WorshipScheduleServiceDto;
  constraints: WorshipConstraintDto[];
  targetFunction: WorshipFunctionDto | null;
  vocalGender: WorshipSlotGender;
  selectedMemberId?: string;
  currentAssignmentId?: string | null;
  currentAssigneeMemberId?: string | null;
  disabled?: boolean;
  onSelect: (teamMemberId: string) => void;
  onClearVocalGender?: () => void;
}

export function ScheduleMemberPicker({
  mode,
  ariaLabel,
  teamMembers,
  allServices,
  service,
  constraints,
  targetFunction,
  vocalGender,
  selectedMemberId = '',
  currentAssignmentId = null,
  currentAssigneeMemberId = null,
  disabled = false,
  onSelect,
  onClearVocalGender,
}: ScheduleMemberPickerProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showExceptions, setShowExceptions] = useState(false);
  const [overrideAllGenders, setOverrideAllGenders] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const effectiveVocalGender = overrideAllGenders ? WorshipSlotGender.ANY : vocalGender;
  const showGenderFilterBanner =
    targetFunction?.category === WorshipFunctionCategory.VOCAL &&
    effectiveVocalGender !== WorshipSlotGender.ANY;

  const pickerData = useMemo(
    () =>
      buildMemberPickerData({
        teamMembers,
        allServices,
        service,
        constraints,
        targetFunction,
        vocalGender: effectiveVocalGender,
        searchQuery,
        currentAssignmentId,
        currentAssigneeMemberId,
      }),
    [
      teamMembers,
      allServices,
      service,
      constraints,
      targetFunction,
      effectiveVocalGender,
      searchQuery,
      currentAssignmentId,
      currentAssigneeMemberId,
    ],
  );

  const visibleCandidates = useMemo(() => {
    const list = [...pickerData.primary, ...pickerData.secondary];
    if (showExceptions) {
      list.push(...pickerData.exceptions);
    }
    return list;
  }, [pickerData, showExceptions]);

  const enabledIndices = useMemo(() => {
    const indices: number[] = [];
    visibleCandidates.forEach((candidate, idx) => {
      if (!candidate.disabled) {
        indices.push(idx);
      }
    });
    return indices;
  }, [visibleCandidates]);

  const selectedMember = useMemo(
    () => (selectedMemberId ? teamMembers.find((m) => m.id === selectedMemberId) ?? null : null),
    [selectedMemberId, teamMembers],
  );

  function closePopover() {
    setIsOpen(false);
    setSearchQuery('');
    setShowExceptions(false);
    setOverrideAllGenders(false);
    setActiveIndex(-1);
  }

  function openPopover() {
    if (disabled) return;
    setIsOpen(true);
    setActiveIndex(-1);
  }

  // Close when switching function or vocal filter externally
  useEffect(() => {
    setSearchQuery('');
    setShowExceptions(false);
    setOverrideAllGenders(false);
    setActiveIndex(-1);
  }, [targetFunction?.id, vocalGender]);

  // Focus search input when popover opens
  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closePopover();
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  function handleSelectCandidate(candidate: MemberPickerCandidate) {
    if (candidate.disabled) return;
    onSelect(candidate.member.id);
    closePopover();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!isOpen) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
        event.preventDefault();
        openPopover();
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePopover();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (enabledIndices.length === 0) return;
      const currentPos = enabledIndices.indexOf(activeIndex);
      const nextPos = currentPos === -1 || currentPos >= enabledIndices.length - 1 ? 0 : currentPos + 1;
      setActiveIndex(enabledIndices[nextPos] ?? -1);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (enabledIndices.length === 0) return;
      const currentPos = enabledIndices.indexOf(activeIndex);
      const prevPos = currentPos <= 0 ? enabledIndices.length - 1 : currentPos - 1;
      setActiveIndex(enabledIndices[prevPos] ?? -1);
      return;
    }

    if (event.key === 'Enter') {
      if (activeIndex >= 0 && visibleCandidates[activeIndex] && !visibleCandidates[activeIndex]!.disabled) {
        event.preventDefault();
        handleSelectCandidate(visibleCandidates[activeIndex]!);
      }
    }
  }

  const hasSearch = searchQuery.trim().length > 0;
  const noQualifiedResults =
    pickerData.primary.length === 0 && pickerData.secondary.length === 0;
  const showVocalTag = targetFunction?.category === WorshipFunctionCategory.VOCAL;
  const exceptionCountToShow = hasSearch
    ? pickerData.matchingExceptionsCount
    : pickerData.totalExceptionsCount;

  function renderOptionRow(candidate: MemberPickerCandidate, globalIndex: number) {
    const isHighlighted = globalIndex === activeIndex;
    const isSelected = mode === 'select' && candidate.member.id === selectedMemberId;
    const genderShort =
      showVocalTag && candidate.member.person.gender
        ? candidate.member.person.gender === PersonGender.MALE
          ? 'M'
          : 'F'
        : null;

    return (
      <button
        key={candidate.member.id}
        type="button"
        role="option"
        aria-selected={isSelected}
        aria-disabled={candidate.disabled}
        disabled={candidate.disabled}
        onMouseEnter={() => {
          if (!candidate.disabled) setActiveIndex(globalIndex);
        }}
        onClick={() => handleSelectCandidate(candidate)}
        className={cn(
          'flex w-full flex-col gap-1 rounded-md px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          candidate.disabled
            ? 'cursor-not-allowed opacity-60'
            : isHighlighted
              ? 'cursor-pointer bg-primary-soft/70 text-ink'
              : 'cursor-pointer hover:bg-surface-muted text-ink',
          isSelected && !isHighlighted ? 'bg-primary-soft/40' : null,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {isSelected ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            ) : null}
            <span className="truncate font-medium text-ink">
              {candidate.displayName}
              {genderShort ? (
                <span className="ml-1 font-normal text-muted">({genderShort})</span>
              ) : null}
            </span>
            {candidate.matchedFullNameOnly ? (
              <span className="truncate text-[11px] text-muted">({candidate.fullName})</span>
            ) : null}
          </div>

          <span className="shrink-0 tabular-nums text-[11px] text-muted">
            {formatWorkloadLabel(candidate.monthlyServiceCount)}
          </span>
        </div>

        {candidate.isCurrentAssignee ||
        candidate.sameFunctionInService ||
        candidate.exceptionReason ||
        candidate.otherFunctionsInService.length > 0 ||
        candidate.constraintBadges.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {candidate.isCurrentAssignee ? (
              <span className="inline-flex items-center rounded-full border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted">
                Atual
              </span>
            ) : null}

            {candidate.sameFunctionInService && !candidate.isCurrentAssignee ? (
              <span className="inline-flex items-center rounded-full border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted">
                Já nesta função
              </span>
            ) : null}

            {candidate.exceptionReason ? (
              <span className="inline-flex items-center rounded-full border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted">
                {candidate.exceptionReason}
              </span>
            ) : null}

            {candidate.otherFunctionsInService.map((fn, idx) => (
              <span
                key={`${candidate.member.id}-other-${idx}`}
                className={cn(
                  'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium',
                  fn.allowed
                    ? 'border-border bg-surface-muted text-ink'
                    : 'border-warning-border bg-accent-bg text-accent',
                )}
                title={
                  fn.allowed
                    ? `Já está escalado neste culto em ${fn.name} (combinação permitida)`
                    : `Já está escalado neste culto em ${fn.name} (combinação não liberada)`
                }
              >
                No culto: {fn.name}
              </span>
            ))}

            {candidate.constraintBadges.map((badge, idx) => (
              <span
                key={`${candidate.member.id}-badge-${idx}`}
                title={badge.title}
                className={cn(
                  'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold',
                  badge.tone === 'danger'
                    ? 'border-danger/30 bg-danger-bg text-danger'
                    : 'border-warning-border bg-accent-bg text-accent',
                )}
              >
                {badge.label}
              </span>
            ))}
          </div>
        ) : null}
      </button>
    );
  }

  let runningIndex = 0;

  return (
    <div ref={containerRef} className={cn('relative', mode === 'select' ? 'w-full' : 'shrink-0')}>
      {mode === 'select' ? (
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          disabled={disabled}
          onClick={() => (isOpen ? closePopover() : openPopover())}
          onKeyDown={handleKeyDown}
          className={cn(
            'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 text-left text-xs text-ink transition-colors hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50',
            isOpen ? 'ring-2 ring-primary' : null,
          )}
        >
          <span className={cn('truncate', selectedMember ? 'text-ink' : 'text-muted')}>
            {selectedMember ? getMemberDisplayName(selectedMember) : 'Selecionar pessoa...'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          disabled={disabled}
          onClick={() => (isOpen ? closePopover() : openPopover())}
          onKeyDown={handleKeyDown}
          className={cn(
            'inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50',
            isOpen ? 'border-primary text-primary' : null,
          )}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Trocar</span>
        </button>
      )}

      {isOpen ? (
        <div
          className={cn(
            'absolute z-40 mt-1.5 flex w-[min(20rem,calc(100vw-2.5rem))] flex-col rounded-lg border border-border bg-surface shadow-lg',
            mode === 'swap' ? 'right-0' : 'left-0 sm:w-[min(22rem,calc(100vw-2.5rem))]',
          )}
        >
          <div className="flex flex-col gap-2 border-b border-border p-2">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setActiveIndex(-1);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Buscar pessoa..."
                aria-label="Buscar pessoa"
                className="h-8 w-full rounded-md border border-border bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveIndex(-1);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-1.5 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-muted hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {showGenderFilterBanner ? (
              <div className="flex items-center justify-between gap-2 rounded-md bg-primary-soft/60 px-2 py-1 text-[11px] text-primary">
                <span className="font-medium">
                  Filtro: {SLOT_GENDER_LABELS[effectiveVocalGender]}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOverrideAllGenders(true);
                    onClearVocalGender?.();
                    setActiveIndex(-1);
                  }}
                  className="cursor-pointer font-semibold underline hover:no-underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                >
                  Ver todos os gêneros
                </button>
              </div>
            ) : null}
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="flex max-h-64 flex-col gap-2 overflow-y-auto p-1.5"
          >
            {pickerData.primary.length > 0 ? (
              <div className="flex flex-col gap-0.5">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Titulares ({pickerData.primary.length})
                </div>
                {pickerData.primary.map((candidate) => renderOptionRow(candidate, runningIndex++))}
              </div>
            ) : null}

            {pickerData.secondary.length > 0 ? (
              <div className="flex flex-col gap-0.5">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Reservas ({pickerData.secondary.length})
                </div>
                {pickerData.secondary.map((candidate) =>
                  renderOptionRow(candidate, runningIndex++),
                )}
              </div>
            ) : null}

            {noQualifiedResults && !showExceptions ? (
              <p className="px-2.5 py-4 text-center text-xs text-muted">
                {hasSearch
                  ? 'Nenhuma pessoa habilitada encontrada para esta busca.'
                  : 'Nenhuma pessoa habilitada para esta vaga.'}
              </p>
            ) : null}

            {showExceptions ? (
              pickerData.exceptions.length > 0 ? (
                <div className="flex flex-col gap-0.5 border-t border-border pt-1.5">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-accent">
                    Outras pessoas (exceção) ({pickerData.exceptions.length})
                  </div>
                  {pickerData.exceptions.map((candidate) =>
                    renderOptionRow(candidate, runningIndex++),
                  )}
                </div>
              ) : (
                <p className="border-t border-border px-2.5 py-3 text-center text-xs text-muted">
                  {hasSearch
                    ? 'Nenhuma outra pessoa encontrada para esta busca.'
                    : 'Nenhuma outra pessoa na equipe.'}
                </p>
              )
            ) : null}
          </div>

          {pickerData.totalExceptionsCount > 0 ? (
            <div className="border-t border-border p-1.5">
              <button
                type="button"
                aria-pressed={showExceptions}
                onClick={() => {
                  setShowExceptions((prev) => !prev);
                  setActiveIndex(-1);
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showExceptions
                    ? 'Ocultar outras pessoas'
                    : `Mostrar outras pessoas (exceção) (${exceptionCountToShow})`}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
