import {
  MergePeopleDiscardedAccountAction,
  MinistryCode,
  PersonMembershipStatus,
  PersonMergeConflictField,
  PersonMergeNotesChoice,
  PersonMergeSide,
  formatMinistryRoleLabel,
  type MergePeopleFieldChoices,
  type MergePeopleInput,
  type PersonDto,
  type PersonMergePreviewResponseDto,
} from '@comuniva/shared';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  GitMerge,
  Home,
  Link2,
  Mail,
  Phone,
  Search,
  Shield,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CHURCH_ROLE_LABELS } from '@/features/auth/auth-helpers';
import {
  formatFamilyMemberRoleLabel,
  formatMembershipStatusLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useMergePeopleMutation,
  usePeopleListQuery,
  usePersonMergePreviewQuery,
} from './people-hooks';

export interface PersonMergeSheetProps {
  person: PersonDto | null;
  onClose: () => void;
  onMerged: (message: string) => void;
}

function getInitialSearchTerm(fullName: string): string {
  const firstToken = fullName.trim().split(/\s+/)[0] ?? '';
  return firstToken.length >= 2 ? firstToken : '';
}

interface ReviewStepProps {
  preview: PersonMergePreviewResponseDto;
  isSubmitting: boolean;
  errorMessage: string | null;
  onSwap: () => void;
  onBack: () => void;
  onCancel: () => void;
  onConfirm: (input: MergePeopleInput) => void;
}

function MergeReviewStep({
  preview,
  isSubmitting,
  errorMessage,
  onSwap,
  onBack,
  onCancel,
  onConfirm,
}: ReviewStepProps) {
  const initialFieldChoices = useMemo<MergePeopleFieldChoices>(() => {
    const result: MergePeopleFieldChoices = {};
    for (const conflict of preview.fieldConflicts) {
      if (conflict.field === PersonMergeConflictField.NOTES) {
        result.notes = conflict.defaultChoice;
      } else {
        const side =
          conflict.defaultChoice === PersonMergeNotesChoice.SOURCE
            ? PersonMergeSide.SOURCE
            : PersonMergeSide.TARGET;
        result[conflict.field] = side;
      }
    }
    return result;
  }, [preview.fieldConflicts]);

  const [fieldChoices, setFieldChoices] = useState<MergePeopleFieldChoices>(initialFieldChoices);
  const [accountChoice, setAccountChoice] = useState<PersonMergeSide | undefined>(
    preview.accountConflict.requiresChoice
      ? (preview.accountConflict.defaultKeep ?? PersonMergeSide.TARGET)
      : undefined,
  );
  const [familyChoice, setFamilyChoice] = useState<PersonMergeSide | undefined>(
    preview.familyConflict.requiresChoice
      ? (preview.familyConflict.defaultKeep ?? PersonMergeSide.TARGET)
      : undefined,
  );

  const canKeepTargetAccount = preview.accountConflict.sourceAccount?.canDiscard ?? true;
  const canKeepSourceAccount = preview.accountConflict.targetAccount?.canDiscard ?? true;
  const accountSelectionBlocked =
    preview.accountConflict.requiresChoice && !canKeepTargetAccount && !canKeepSourceAccount;

  const chosenAccountInvalid =
    preview.accountConflict.requiresChoice &&
    ((accountChoice === PersonMergeSide.TARGET && !canKeepTargetAccount) ||
      (accountChoice === PersonMergeSide.SOURCE && !canKeepSourceAccount));

  const transferItems = useMemo(() => {
    const items: string[] = [];
    const summary = preview.transferSummary;

    if (summary.resultingWorshipRole) {
      const roleLabel = formatMinistryRoleLabel(MinistryCode.WORSHIP, summary.resultingWorshipRole);
      if (summary.worshipMergedBoth) {
        items.push(`Louvor unificado (papel final: ${roleLabel})`);
      } else if (summary.worshipTransferredFromSource) {
        items.push(`Louvor transferido (${roleLabel})`);
      } else {
        items.push(`Louvor mantido (${roleLabel})`);
      }
    }
    if (summary.worshipSkillsFromSource > 0) {
      items.push(
        `${summary.worshipSkillsFromSource} ${summary.worshipSkillsFromSource === 1 ? 'habilidade do Louvor transferida' : 'habilidades do Louvor transferidas'}`,
      );
    }
    if (summary.worshipAssignmentsFromSource > 0) {
      items.push(
        `${summary.worshipAssignmentsFromSource} ${summary.worshipAssignmentsFromSource === 1 ? 'escala do Louvor transferida' : 'escalas do Louvor transferidas'}`,
      );
    }
    if (summary.resultingKidsRole) {
      const roleLabel = formatMinistryRoleLabel(MinistryCode.KIDS, summary.resultingKidsRole);
      if (summary.kidsMergedBoth) {
        items.push(`Infantil unificado (papel final: ${roleLabel})`);
      } else if (summary.kidsTransferredFromSource) {
        items.push(`Infantil transferido (${roleLabel})`);
      } else {
        items.push(`Infantil mantido (${roleLabel})`);
      }
    }
    if (summary.kidsRotationFromSource > 0) {
      items.push(
        `${summary.kidsRotationFromSource} ${summary.kidsRotationFromSource === 1 ? 'escala do Infantil transferida' : 'escalas do Infantil transferidas'}`,
      );
    }
    if (summary.kidsCheckinsFromSource > 0) {
      items.push(
        `${summary.kidsCheckinsFromSource} ${summary.kidsCheckinsFromSource === 1 ? 'registro de check-in Infantil transferido' : 'registros de check-in Infantil transferidos'}`,
      );
    }
    if (summary.hasKidsChildProfileFromSource) {
      items.push('Ficha Infantil (alergias/observações) unificada');
    }
    if (summary.guardianLinksFromSource > 0) {
      items.push(
        `${summary.guardianLinksFromSource} ${summary.guardianLinksFromSource === 1 ? 'vínculo de responsável/dependente transferido' : 'vínculos de responsáveis/dependentes transferidos'}`,
      );
    }
    if (summary.relationshipsFromSource > 0) {
      items.push(
        `${summary.relationshipsFromSource} ${summary.relationshipsFromSource === 1 ? 'parentesco transferido' : 'parentescos transferidos'}`,
      );
    }
    if (!preview.familyConflict.requiresChoice) {
      if (preview.familyConflict.sameFamily && preview.familyConflict.targetFamily) {
        items.push(`Família "${preview.familyConflict.targetFamily.name}" unificada`);
      } else if (!preview.familyConflict.targetFamily && preview.familyConflict.sourceFamily) {
        items.push(`Família "${preview.familyConflict.sourceFamily.name}" transferida`);
      }
    }
    return items;
  }, [preview]);

  function handleFieldChoice(
    field: PersonMergeConflictField,
    value: PersonMergeNotesChoice,
  ) {
    setFieldChoices((prev) => {
      if (field === PersonMergeConflictField.NOTES) {
        return { ...prev, notes: value };
      }
      const side =
        value === PersonMergeNotesChoice.SOURCE ? PersonMergeSide.SOURCE : PersonMergeSide.TARGET;
      return { ...prev, [field]: side };
    });
  }

  function handleSubmit() {
    onConfirm({
      targetPersonId: preview.target.id,
      sourcePersonId: preview.source.id,
      fieldChoices,
      ...(preview.accountConflict.requiresChoice && accountChoice ? { accountChoice } : {}),
      ...(preview.familyConflict.requiresChoice && familyChoice ? { familyChoice } : {}),
    });
  }

  const singleAccount =
    !preview.accountConflict.requiresChoice
      ? (preview.accountConflict.targetAccount ?? preview.accountConflict.sourceAccount)
      : null;

  return (
    <div className="space-y-5">
      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Direção da mesclagem
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            onClick={onSwap}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Inverter</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-primary/40 bg-surface p-3">
            <div className="mb-1 flex items-center gap-1.5">
              <Badge variant="primary">Cadastro mantido</Badge>
            </div>
            <p className="text-sm font-semibold text-ink">{preview.target.fullName}</p>
            {preview.target.email ? (
              <p className="truncate text-xs text-muted">{preview.target.email}</p>
            ) : null}
          </div>

          <div className="rounded-md border border-danger/30 bg-surface p-3">
            <div className="mb-1 flex items-center gap-1.5">
              <Badge variant="danger">Será excluído</Badge>
            </div>
            <p className="text-sm font-semibold text-ink">{preview.source.fullName}</p>
            {preview.source.email ? (
              <p className="truncate text-xs text-muted">{preview.source.email}</p>
            ) : null}
          </div>
        </div>
      </div>

      {preview.accountConflict.requiresChoice &&
      preview.accountConflict.targetAccount &&
      preview.accountConflict.sourceAccount ? (
        <section className="space-y-2.5 rounded-lg border border-warning/50 bg-warning/5 p-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-warning" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Conta de acesso (ambos possuem conta vinculada)
            </h3>
          </div>
          <p className="text-xs text-muted">
            Escolha qual conta permanecerá vinculada ao cadastro unificado.
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(
              [
                {
                  side: PersonMergeSide.TARGET,
                  account: preview.accountConflict.targetAccount,
                  otherAccount: preview.accountConflict.sourceAccount,
                  canKeepThis: canKeepTargetAccount,
                  label: 'Manter conta do cadastro principal',
                },
                {
                  side: PersonMergeSide.SOURCE,
                  account: preview.accountConflict.sourceAccount,
                  otherAccount: preview.accountConflict.targetAccount,
                  canKeepThis: canKeepSourceAccount,
                  label: 'Manter conta do cadastro duplicado',
                },
              ] as const
            ).map((opt) => {
              const selected = accountChoice === opt.side;
              return (
                <label
                  key={opt.side}
                  className={`flex cursor-pointer flex-col gap-1.5 rounded-md border p-3 text-xs transition-colors ${
                    !opt.canKeepThis
                      ? 'cursor-not-allowed border-border bg-surface-muted/40 opacity-60'
                      : selected
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-border bg-surface hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="merge-account-choice"
                      value={opt.side}
                      checked={selected}
                      disabled={isSubmitting || !opt.canKeepThis}
                      onChange={() => setAccountChoice(opt.side)}
                      className="mt-0.5 accent-primary"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold text-ink">{opt.account.email}</p>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={opt.account.role === 'ADMIN' ? 'primary' : 'secondary'}>
                          {CHURCH_ROLE_LABELS[opt.account.role]}
                        </Badge>
                        <Badge variant={opt.account.hasLoggedIn ? 'success' : 'warning'}>
                          {opt.account.hasLoggedIn ? 'Já fez login' : 'Pré-cadastro'}
                        </Badge>
                      </div>
                      {opt.canKeepThis ? (
                        <p className="text-[11px] text-muted">
                          {opt.otherAccount.isPreRegistration
                            ? `O pré-cadastro (${opt.otherAccount.email}) será cancelado.`
                            : `A conta ${opt.otherAccount.email} será desativada.`}
                        </p>
                      ) : (
                        <p className="text-[11px] text-danger">
                          {opt.otherAccount.discardBlockedReason}
                        </p>
                      )}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      ) : singleAccount ? (
        <div className="flex items-center gap-2 rounded-md border border-border bg-surface-muted/30 px-3 py-2 text-xs text-ink">
          <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            A conta vinculada <strong>{singleAccount.email}</strong> será mantida no cadastro
            unificado.
          </span>
        </div>
      ) : null}

      {preview.familyConflict.requiresChoice &&
      preview.familyConflict.targetFamily &&
      preview.familyConflict.sourceFamily ? (
        <section className="space-y-2.5 rounded-lg border border-warning/50 bg-warning/5 p-4">
          <div className="flex items-center gap-2">
            <Home className="h-4 w-4 text-warning" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">
              Núcleo familiar (cadastros em famílias diferentes)
            </h3>
          </div>
          <p className="text-xs text-muted">
            Escolha qual núcleo familiar manter. Vínculos de guarda com filhos e dependentes são
            sempre preservados e unificados.
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(
              [
                {
                  side: PersonMergeSide.TARGET,
                  family: preview.familyConflict.targetFamily,
                },
                {
                  side: PersonMergeSide.SOURCE,
                  family: preview.familyConflict.sourceFamily,
                },
              ] as const
            ).map((opt) => {
              const selected = familyChoice === opt.side;
              return (
                <label
                  key={opt.side}
                  className={`flex cursor-pointer flex-col gap-1.5 rounded-md border p-3 text-xs transition-colors ${
                    selected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border bg-surface hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="merge-family-choice"
                      value={opt.side}
                      checked={selected}
                      disabled={isSubmitting}
                      onChange={() => setFamilyChoice(opt.side)}
                      className="mt-0.5 accent-primary"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-semibold text-ink">{opt.family.name}</p>
                      <p className="text-[11px] text-muted">
                        Papel: {formatFamilyMemberRoleLabel(opt.family.role)}
                      </p>
                      <p className="text-[11px] text-muted">
                        Integrantes:{' '}
                        {opt.family.members.map((member) => member.fullName).join(', ')}
                      </p>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      ) : null}

      {preview.fieldConflicts.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Campos com valores diferentes ({preview.fieldConflicts.length})
            </h3>
            <p className="text-xs text-muted">
              Já sugerimos a melhor opção em cada campo. Ajuste se precisar.
            </p>
          </div>

          <div className="space-y-2.5">
            {preview.fieldConflicts.map((conflict) => {
              const currentValue =
                conflict.field === PersonMergeConflictField.NOTES
                  ? (fieldChoices.notes ?? conflict.defaultChoice)
                  : (fieldChoices[conflict.field] ?? conflict.defaultChoice);

              return (
                <div
                  key={conflict.field}
                  className="rounded-lg border border-border bg-surface p-3 space-y-2"
                >
                  <p className="text-xs font-semibold text-ink">{conflict.label}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label
                      className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-xs transition-colors ${
                        currentValue === PersonMergeNotesChoice.TARGET
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:border-primary/40'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`merge-field-${conflict.field}`}
                        value={PersonMergeNotesChoice.TARGET}
                        checked={currentValue === PersonMergeNotesChoice.TARGET}
                        disabled={isSubmitting}
                        onChange={() =>
                          handleFieldChoice(conflict.field, PersonMergeNotesChoice.TARGET)
                        }
                        className="mt-0.5 accent-primary"
                      />
                      <span className="min-w-0 flex-1 break-words text-ink">
                        <span className="block text-[10px] font-medium uppercase text-muted">
                          Mantido
                        </span>
                        {conflict.targetValue}
                      </span>
                    </label>

                    <label
                      className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-xs transition-colors ${
                        currentValue === PersonMergeNotesChoice.SOURCE
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:border-primary/40'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`merge-field-${conflict.field}`}
                        value={PersonMergeNotesChoice.SOURCE}
                        checked={currentValue === PersonMergeNotesChoice.SOURCE}
                        disabled={isSubmitting}
                        onChange={() =>
                          handleFieldChoice(conflict.field, PersonMergeNotesChoice.SOURCE)
                        }
                        className="mt-0.5 accent-primary"
                      />
                      <span className="min-w-0 flex-1 break-words text-ink">
                        <span className="block text-[10px] font-medium uppercase text-muted">
                          Duplicado
                        </span>
                        {conflict.sourceValue}
                      </span>
                    </label>
                  </div>

                  {conflict.supportsCombine ? (
                    <label
                      className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-xs transition-colors ${
                        currentValue === PersonMergeNotesChoice.COMBINE
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:border-primary/40'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`merge-field-${conflict.field}`}
                        value={PersonMergeNotesChoice.COMBINE}
                        checked={currentValue === PersonMergeNotesChoice.COMBINE}
                        disabled={isSubmitting}
                        onChange={() =>
                          handleFieldChoice(conflict.field, PersonMergeNotesChoice.COMBINE)
                        }
                        className="accent-primary"
                      />
                      <span className="text-ink">Combinar as duas observações</span>
                    </label>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="flex items-center gap-2 rounded-md border border-border bg-surface-muted/30 px-3 py-2 text-xs text-muted">
          <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
          <span>Nenhum dado pessoal diverge entre os dois cadastros.</span>
        </div>
      )}

      {preview.autoFilledFields.length > 0 ? (
        <section className="space-y-1.5 rounded-lg border border-border bg-surface-muted/30 p-3.5">
          <h3 className="text-xs font-semibold text-ink">
            Preenchidos automaticamente do cadastro duplicado
          </h3>
          <ul className="space-y-1 text-xs text-muted">
            {preview.autoFilledFields.map((item) => (
              <li key={item.field}>
                <span className="font-medium text-ink">{item.label}:</span> {item.value}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {transferItems.length > 0 ? (
        <section className="space-y-1.5 rounded-lg border border-border bg-surface-muted/30 p-3.5">
          <h3 className="text-xs font-semibold text-ink">
            Vínculos e históricos unificados automaticamente
          </h3>
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">
            {transferItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <Alert variant="warning" title="Ação irreversível">
        <span className="inline-flex items-start gap-1.5">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            O cadastro de <strong>{preview.source.fullName}</strong> será excluído permanentemente
            após transferir todos os dados e vínculos para{' '}
            <strong>{preview.target.fullName}</strong>.
          </span>
        </span>
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" size="sm" onClick={onBack} disabled={isSubmitting}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Trocar pessoa</span>
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || accountSelectionBlocked || chosenAccountInvalid}
            onClick={handleSubmit}
          >
            <GitMerge className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Mesclando...' : 'Confirmar mesclagem'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PersonMergeSheet({ person, onClose, onMerged }: PersonMergeSheetProps) {
  const [targetPersonId, setTargetPersonId] = useState<string | null>(null);
  const [sourcePersonId, setSourcePersonId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isOpen = person !== null;

  useEffect(() => {
    if (!person) {
      setTargetPersonId(null);
      setSourcePersonId(null);
      setSearchInput('');
      setDebouncedSearch('');
      setSubmitError(null);
      return;
    }

    setTargetPersonId(person.id);
    setSourcePersonId(null);
    const initialSearch = getInitialSearchTerm(person.fullName);
    setSearchInput(initialSearch);
    setDebouncedSearch(initialSearch);
    setSubmitError(null);
  }, [person]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [isOpen, searchInput]);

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

  const isReviewStep = targetPersonId !== null && sourcePersonId !== null;

  const candidatesQuery = usePeopleListQuery(
    {
      page: 1,
      pageSize: 20,
      ...(debouncedSearch.length > 0 ? { search: debouncedSearch } : {}),
    },
    isOpen && !isReviewStep,
  );

  const previewQuery = usePersonMergePreviewQuery(
    isReviewStep ? { targetPersonId, sourcePersonId } : null,
    isOpen && isReviewStep,
  );

  const mergeMutation = useMergePeopleMutation();

  if (!person) {
    return null;
  }

  const candidates = (candidatesQuery.data?.data ?? []).filter(
    (candidate) => candidate.id !== person.id,
  );

  async function handleConfirmMerge(input: MergePeopleInput) {
    setSubmitError(null);
    try {
      const result = await mergeMutation.mutateAsync(input);
      let detail = '';
      if (
        result.discardedAccountAction ===
          MergePeopleDiscardedAccountAction.CANCELLED_PRE_REGISTRATION &&
        result.discardedAccountEmail
      ) {
        detail = ` Pré-cadastro ${result.discardedAccountEmail} cancelado.`;
      } else if (
        result.discardedAccountAction === MergePeopleDiscardedAccountAction.DEACTIVATED &&
        result.discardedAccountEmail
      ) {
        detail = ` Conta secundária ${result.discardedAccountEmail} desativada.`;
      }

      onMerged(
        `Cadastro de ${result.mergedSourceFullName} mesclado em ${result.person.fullName}.${detail}`,
      );
    } catch (error) {
      setSubmitError(
        getPeopleErrorMessage(
          error,
          'Não foi possível concluir a mesclagem dos cadastros. Tente novamente.',
        ),
      );
    }
  }

  function handleSwap() {
    if (!targetPersonId || !sourcePersonId) {
      return;
    }
    setSubmitError(null);
    setTargetPersonId(sourcePersonId);
    setSourcePersonId(targetPersonId);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !mergeMutation.isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-merge-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="person-merge-title" className="text-base font-semibold text-ink">
              Mesclar cadastros duplicados
            </h2>
            <p className="text-xs text-muted">
              {isReviewStep
                ? 'Passo 2 de 2: revise e escolha os dados finais'
                : 'Passo 1 de 2: selecione o cadastro duplicado para unificar'}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar mesclagem"
            disabled={mergeMutation.isPending}
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {!isReviewStep ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-primary">
                  Cadastro base selecionado
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-semibold text-ink">{person.fullName}</p>
                  {person.displayName ? (
                    <span className="text-xs text-muted">({person.displayName})</span>
                  ) : null}
                  <Badge variant={person.isActive ? 'primary' : 'warning'}>
                    {person.isActive ? 'Ativa' : 'Inativa'}
                  </Badge>
                  <Badge
                    variant={
                      person.membershipStatus === PersonMembershipStatus.MEMBER
                        ? 'primary'
                        : person.membershipStatus === PersonMembershipStatus.VISITOR
                          ? 'warning'
                          : 'secondary'
                    }
                  >
                    {formatMembershipStatusLabel(person.membershipStatus)}
                  </Badge>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  {person.email ? (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3 w-3" aria-hidden="true" />
                      {person.email}
                    </span>
                  ) : null}
                  {person.linkedUser ? (
                    <span className="inline-flex items-center gap-1 text-ink">
                      <Link2 className="h-3 w-3 text-primary" aria-hidden="true" />
                      Conta: {person.linkedUser.email}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <UserX className="h-3 w-3" aria-hidden="true" />
                      Sem conta vinculada
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="merge-search-input" className="text-sm font-medium text-ink">
                  Buscar o cadastro duplicado
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <Input
                    id="merge-search-input"
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Digite nome, apelido, e-mail ou telefone..."
                    className="pl-9"
                  />
                </div>
              </div>

              {candidatesQuery.isPending ? (
                <p className="py-6 text-center text-sm text-muted">Buscando cadastros...</p>
              ) : null}

              {candidatesQuery.isError ? (
                <Alert variant="danger">
                  {getPeopleErrorMessage(
                    candidatesQuery.error,
                    'Não foi possível buscar cadastros para mesclar.',
                  )}
                </Alert>
              ) : null}

              {candidatesQuery.isSuccess && candidates.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-8 text-center">
                  <Users className="mx-auto mb-2 h-5 w-5 text-muted" aria-hidden="true" />
                  <p className="text-sm font-medium text-ink">Nenhum outro cadastro encontrado</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Tente buscar por outro nome, e-mail ou telefone.
                  </p>
                </div>
              ) : null}

              {candidatesQuery.isSuccess && candidates.length > 0 ? (
                <div className="space-y-2">
                  {candidates.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-ink">
                            {candidate.fullName}
                          </span>
                          {candidate.displayName ? (
                            <span className="text-xs text-muted">({candidate.displayName})</span>
                          ) : null}
                          <Badge variant={candidate.isActive ? 'primary' : 'warning'}>
                            {candidate.isActive ? 'Ativa' : 'Inativa'}
                          </Badge>
                          <Badge variant="secondary">
                            {formatMembershipStatusLabel(candidate.membershipStatus)}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                          {candidate.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" aria-hidden="true" />
                              {candidate.email}
                            </span>
                          ) : null}
                          {candidate.phone ? (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" aria-hidden="true" />
                              {candidate.phone}
                            </span>
                          ) : null}
                          {candidate.linkedUser ? (
                            <span className="inline-flex items-center gap-1 text-ink">
                              <Link2 className="h-3 w-3 text-primary" aria-hidden="true" />
                              Conta: {candidate.linkedUser.email}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <UserX className="h-3 w-3" aria-hidden="true" />
                              Sem conta vinculada
                            </span>
                          )}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          setSubmitError(null);
                          setSourcePersonId(candidate.id);
                        }}
                      >
                        Selecionar
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : previewQuery.isPending ? (
            <p className="py-10 text-center text-sm text-muted">
              Comparando cadastros e vínculos...
            </p>
          ) : previewQuery.isError ? (
            <div className="space-y-3">
              <Alert variant="danger" title="Erro ao preparar comparação">
                {getPeopleErrorMessage(
                  previewQuery.error,
                  'Não foi possível comparar os dois cadastros.',
                )}
              </Alert>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSourcePersonId(null)}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Voltar</span>
              </Button>
            </div>
          ) : previewQuery.data ? (
            <MergeReviewStep
              key={`${previewQuery.data.target.id}-${previewQuery.data.source.id}`}
              preview={previewQuery.data}
              isSubmitting={mergeMutation.isPending}
              errorMessage={submitError}
              onSwap={handleSwap}
              onBack={() => {
                setSubmitError(null);
                setSourcePersonId(null);
              }}
              onCancel={onClose}
              onConfirm={(input) => {
                void handleConfirmMerge(input);
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
