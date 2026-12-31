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
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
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

const MOBILE_BREAKPOINT_PX = 640;
const VIEWPORT_PADDING_PX = 12;
const POPOVER_OFFSET_PX = 6;
const POPOVER_MAX_HEIGHT_PX = 420;
const POPOVER_MIN_SPACE_BELOW_PX = 300;

interface DesktopPopoverLayout {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [desktopLayout, setDesktopLayout] = useState<DesktopPopoverLayout>({
    left: VIEWPORT_PADDING_PX,
    width: 320,
    maxHeight: POPOVER_MAX_HEIGHT_PX,
    top: VIEWPORT_PADDING_PX,
  });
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
    () => (selectedMemberId ? (teamMembers.find((m) => m.id === selectedMemberId) ?? null) : null),
    [selectedMemberId, teamMembers],
  );

  const updateLayout = useCallback(() => {
    if (typeof window === 'undefined') return;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const mobile = viewportWidth < MOBILE_BREAKPOINT_PX;
    setIsMobile(mobile);
    if (mobile) return;

    const triggerEl = triggerRef.current ?? containerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const desiredWidth = mode === 'swap' ? 320 : 352;
    const width = Math.max(220, Math.min(desiredWidth, viewportWidth - VIEWPORT_PADDING_PX * 2));
    const idealLeft = mode === 'swap' ? rect.right - width : rect.left;
    const left = Math.max(
      VIEWPORT_PADDING_PX,
      Math.min(idealLeft, viewportWidth - width - VIEWPORT_PADDING_PX),
    );

    const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_PADDING_PX;
    const spaceAbove = rect.top - VIEWPORT_PADDING_PX;
    const openUpward = spaceBelow < POPOVER_MIN_SPACE_BELOW_PX && spaceAbove > spaceBelow;

    if (openUpward) {
      const bottom = Math.max(VIEWPORT_PADDING_PX, viewportHeight - rect.top + POPOVER_OFFSET_PX);
      const maxHeight = Math.max(
        180,
        Math.min(POPOVER_MAX_HEIGHT_PX, spaceAbove - POPOVER_OFFSET_PX),
      );
      setDesktopLayout({ left, width, maxHeight, bottom });
    } else {
      const top = Math.max(VIEWPORT_PADDING_PX, rect.bottom + POPOVER_OFFSET_PX);
      const maxHeight = Math.max(
        180,
        Math.min(POPOVER_MAX_HEIGHT_PX, spaceBelow - POPOVER_OFFSET_PX),
      );
      setDesktopLayout({ left, width, maxHeight, top });
    }
  }, [mode]);

  const closePopover = useCallback(() => {
    setIsOpen(false);
    setSearchQuery('');
    setShowExceptions(false);
    setOverrideAllGenders(false);
    setActiveIndex(-1);
  }, []);

  function openPopover() {
    if (disabled) return;
    updateLayout();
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

  // Focus search input when desktop popover opens (avoid auto-opening mobile keyboard over the list)
  useEffect(() => {
    if (!isOpen || isMobile) return;
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, isMobile]);

  // Keep layout synced and close on outside click / Escape
  useEffect(() => {
    if (!isOpen) return;

    updateLayout();

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      closePopover();
    }

    function handleScroll(event: Event) {
      if (panelRef.current?.contains(event.target as Node)) {
        return;
      }
      updateLayout();
    }

    function handleGlobalKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePopover();
        triggerRef.current?.focus();
      }
    }

    window.addEventListener('resize', updateLayout);
    window.addEventListener('scroll', handleScroll, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('resize', updateLayout);
      window.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isOpen, updateLayout, closePopover]);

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
      const nextPos =
        currentPos === -1 || currentPos >= enabledIndices.length - 1 ? 0 : currentPos + 1;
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
      if (
        activeIndex >= 0 &&
        visibleCandidates[activeIndex] &&
        !visibleCandidates[activeIndex]!.disabled
      ) {
        event.preventDefault();
        handleSelectCandidate(visibleCandidates[activeIndex]!);
      }
    }
  }

  const hasSearch = searchQuery.trim().length > 0;
  const noQualifiedResults = pickerData.primary.length === 0 && pickerData.secondary.length === 0;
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
          'flex min-h-11 w-full flex-col justify-center gap-1 rounded-md px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0',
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

  const desktopPanelStyle: CSSProperties | undefined = isMobile
    ? undefined
    : {
        left: desktopLayout.left,
        width: desktopLayout.width,
        maxHeight: desktopLayout.maxHeight,
        ...(desktopLayout.top !== undefined ? { top: desktopLayout.top } : {}),
        ...(desktopLayout.bottom !== undefined ? { bottom: desktopLayout.bottom } : {}),
      };

  const panelContent = (
    <div
      ref={panelRef}
      role={isMobile ? 'dialog' : undefined}
      aria-modal={isMobile ? 'true' : undefined}
      aria-label={isMobile ? ariaLabel : undefined}
      style={desktopPanelStyle}
      className={cn(
        'flex flex-col overflow-hidden border border-border bg-surface',
        isMobile
          ? 'max-h-[85dvh] w-full rounded-t-2xl border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] shadow-xl'
          : 'fixed z-50 rounded-lg shadow-lg',
      )}
    >
      {isMobile ? (
        <>
          <div
            className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border"
            aria-hidden="true"
          />
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
            <p className="min-w-0 truncate text-sm font-semibold text-ink">{ariaLabel}</p>
            <button
              type="button"
              aria-label="Fechar seleção de pessoa"
              onClick={closePopover}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : null}

      <div
        className={cn(
          'flex shrink-0 flex-col gap-2 border-b border-border',
          isMobile ? 'p-3' : 'p-2',
        )}
      >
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
            className={cn(
              'w-full rounded-md border border-border bg-surface pl-8 pr-8 text-xs text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              isMobile ? 'h-10' : 'h-8',
            )}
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
              className="absolute right-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-muted hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {showGenderFilterBanner ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-primary-soft/60 px-2.5 py-1.5 text-[11px] text-primary">
            <span className="font-medium">Filtro: {SLOT_GENDER_LABELS[effectiveVocalGender]}</span>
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
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain',
          isMobile ? 'p-2' : 'p-1.5',
        )}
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
            {pickerData.secondary.map((candidate) => renderOptionRow(candidate, runningIndex++))}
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
              {pickerData.exceptions.map((candidate) => renderOptionRow(candidate, runningIndex++))}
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
        <div className={cn('shrink-0 border-t border-border', isMobile ? 'p-2.5' : 'p-1.5')}>
          <button
            type="button"
            aria-pressed={showExceptions}
            onClick={() => {
              setShowExceptions((prev) => !prev);
              setActiveIndex(-1);
            }}
            className="flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0"
          >
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {showExceptions
                ? 'Ocultar outras pessoas'
                : `Mostrar outras pessoas (exceção) (${exceptionCountToShow})`}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div ref={containerRef} className={cn('relative', mode === 'select' ? 'w-full' : 'shrink-0')}>
      {mode === 'select' ? (
        <button
          ref={triggerRef}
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
          ref={triggerRef}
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

      {isOpen && typeof document !== 'undefined'
        ? createPortal(
            isMobile ? (
              <div
                className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45"
                onClick={(event) => {
                  if (event.target === event.currentTarget) {
                    closePopover();
                  }
                }}
              >
                {panelContent}
              </div>
            ) : (
              panelContent
            ),
            document.body,
          )
        : null}
    </div>
  );
}
