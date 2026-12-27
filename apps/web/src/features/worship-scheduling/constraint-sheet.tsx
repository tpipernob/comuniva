import {
  BatchCreateWorshipConstraintsSchema,
  CreateWorshipConstraintSchema,
  UpdateWorshipConstraintSchema,
  WorshipConstraintSeverity,
  WorshipConstraintType,
  WorshipPairMode,
  type WorshipConstraintDto,
  type WorshipScheduleServiceDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  CONSTRAINT_SEVERITY_LABELS,
  CONSTRAINT_TYPE_LABELS,
  PAIR_MODE_LABELS,
  formatServiceDatePtBr,
  getSchedulingErrorMessage,
} from './worship-scheduling-helpers';
import {
  useBatchCreateWorshipConstraintsMutation,
  useCreateWorshipConstraintMutation,
  useUpdateWorshipConstraintMutation,
} from './worship-scheduling-hooks';

export interface ConstraintSheetProps {
  isOpen: boolean;
  scheduleId: string;
  canManage: boolean;
  myTeamMemberId: string | null;
  constraint: WorshipConstraintDto | null;
  services: WorshipScheduleServiceDto[];
  teamMembers: WorshipTeamMemberPublicDto[];
  existingConstraints?: WorshipConstraintDto[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

function getMemberLabel(member: WorshipTeamMemberPublicDto): string {
  const display = member.person.displayName?.trim();
  return display && display.length > 0 ? display : member.person.fullName;
}

function InnerConstraintForm({
  scheduleId,
  canManage,
  myTeamMemberId,
  constraint,
  services,
  teamMembers,
  existingConstraints = [],
  onClose,
  onSaved,
}: Omit<ConstraintSheetProps, 'isOpen'>) {
  const isEditing = constraint !== null;
  const createMutation = useCreateWorshipConstraintMutation(scheduleId);
  const batchCreateMutation = useBatchCreateWorshipConstraintsMutation(scheduleId);
  const updateMutation = useUpdateWorshipConstraintMutation(scheduleId);

  const [teamMemberId, setTeamMemberId] = useState(
    constraint?.teamMemberId ?? myTeamMemberId ?? teamMembers[0]?.id ?? '',
  );
  const [type, setType] = useState<WorshipConstraintType>(
    constraint?.type ?? WorshipConstraintType.UNAVAILABLE_SERVICE,
  );
  const [severity, setSeverity] = useState<WorshipConstraintSeverity>(
    constraint?.severity ?? WorshipConstraintSeverity.HARD,
  );
  const [serviceId, setServiceId] = useState(constraint?.serviceId ?? services[0]?.id ?? '');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [maxServices, setMaxServices] = useState<number>(constraint?.maxServices ?? 2);
  const [targetTeamMemberId, setTargetTeamMemberId] = useState(
    constraint?.targetTeamMemberId ?? '',
  );
  const [pairMode, setPairMode] = useState<WorshipPairMode>(
    constraint?.pairMode ?? WorshipPairMode.SYMMETRIC,
  );
  const [reason, setReason] = useState(constraint?.reason ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSubmitting =
    createMutation.isPending || batchCreateMutation.isPending || updateMutation.isPending;
  const eligibleTargets = teamMembers.filter((m) => m.id !== teamMemberId);

  const activeOwnerTeamMemberId = canManage ? teamMemberId : myTeamMemberId;
  const alreadyRegisteredServiceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of existingConstraints) {
      if (
        item.type === WorshipConstraintType.UNAVAILABLE_SERVICE &&
        item.teamMemberId === activeOwnerTeamMemberId &&
        item.serviceId
      ) {
        ids.add(item.serviceId);
      }
    }
    return ids;
  }, [existingConstraints, activeOwnerTeamMemberId]);

  const selectableServiceIds = useMemo(
    () => services.filter((svc) => !alreadyRegisteredServiceIds.has(svc.id)).map((svc) => svc.id),
    [services, alreadyRegisteredServiceIds],
  );

  const isBatchUnavailableCreate = !isEditing && type === WorshipConstraintType.UNAVAILABLE_SERVICE;

  function toggleServiceSelection(targetServiceId: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(targetServiceId)
        ? prev.filter((id) => id !== targetServiceId)
        : [...prev, targetServiceId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (isBatchUnavailableCreate) {
      const parsed = BatchCreateWorshipConstraintsSchema.safeParse({
        ...(canManage ? { teamMemberId } : {}),
        severity,
        serviceIds: selectedServiceIds,
        reason: reason.trim() || null,
      });

      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Selecione ao menos um culto.');
        return;
      }

      try {
        const res = await batchCreateMutation.mutateAsync(parsed.data);
        const count = res.data.length;
        onSaved(
          count === 1
            ? 'Restrição/preferência salva com sucesso.'
            : `${count} restrições/preferências salvas com sucesso.`,
        );
      } catch (error) {
        setErrorMessage(getSchedulingErrorMessage(error));
      }
      return;
    }

    if (!isEditing) {
      const payload = {
        ...(canManage ? { teamMemberId } : {}),
        type,
        severity,
        serviceId: type === WorshipConstraintType.UNAVAILABLE_SERVICE ? serviceId : null,
        maxServices:
          type === WorshipConstraintType.MAX_SERVICES_PER_MONTH ? Number(maxServices) : null,
        targetTeamMemberId:
          type === WorshipConstraintType.PAIR_WITH_MEMBER ? targetTeamMemberId : null,
        pairMode: type === WorshipConstraintType.PAIR_WITH_MEMBER ? pairMode : null,
        reason: reason.trim() || null,
      };

      const parsed = CreateWorshipConstraintSchema.safeParse(payload);
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados da restrição.');
        return;
      }

      try {
        await createMutation.mutateAsync(parsed.data);
        onSaved('Restrição/preferência salva com sucesso.');
      } catch (error) {
        setErrorMessage(getSchedulingErrorMessage(error));
      }
      return;
    }

    const parsed = UpdateWorshipConstraintSchema.safeParse({
      severity,
      ...(constraint.type === WorshipConstraintType.UNAVAILABLE_SERVICE ? { serviceId } : {}),
      ...(constraint.type === WorshipConstraintType.MAX_SERVICES_PER_MONTH
        ? { maxServices: Number(maxServices) }
        : {}),
      ...(constraint.type === WorshipConstraintType.PAIR_WITH_MEMBER
        ? { targetTeamMemberId, pairMode }
        : {}),
      reason: reason.trim() || null,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados da restrição.');
      return;
    }

    try {
      await updateMutation.mutateAsync({ constraintId: constraint.id, input: parsed.data });
      onSaved('Restrição/preferência atualizada com sucesso.');
    } catch (error) {
      setErrorMessage(getSchedulingErrorMessage(error));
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

      {canManage && !isEditing ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="constraint-owner" className="text-sm font-medium text-ink">
            Membro da equipe *
          </label>
          <select
            id="constraint-owner"
            value={teamMemberId}
            onChange={(event) => {
              const nextOwner = event.target.value;
              setTeamMemberId(nextOwner);
              setSelectedServiceIds([]);
              setErrorMessage(null);
              if (targetTeamMemberId === nextOwner) {
                setTargetTeamMemberId('');
              }
            }}
            disabled={isSubmitting}
            className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {teamMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {getMemberLabel(member)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="constraint-type" className="text-sm font-medium text-ink">
          Tipo *
        </label>
        <select
          id="constraint-type"
          value={type}
          onChange={(event) => setType(event.target.value as WorshipConstraintType)}
          disabled={isSubmitting || isEditing}
          className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink disabled:opacity-60"
        >
          {Object.values(WorshipConstraintType).map((item) => (
            <option key={item} value={item}>
              {CONSTRAINT_TYPE_LABELS[item]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Severidade *</span>
        <div className="grid grid-cols-2 gap-2">
          {[WorshipConstraintSeverity.HARD, WorshipConstraintSeverity.SOFT].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverity(sev)}
              className={`min-h-10 rounded-md border px-3 text-sm font-medium transition-colors ${
                severity === sev
                  ? 'border-primary bg-success-bg text-primary'
                  : 'border-border bg-surface text-muted hover:text-ink'
              }`}
            >
              {CONSTRAINT_SEVERITY_LABELS[sev]}
            </button>
          ))}
        </div>
      </div>

      {type === WorshipConstraintType.UNAVAILABLE_SERVICE ? (
        isEditing ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="constraint-service" className="text-sm font-medium text-ink">
              Culto *
            </label>
            <select
              id="constraint-service"
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
              disabled={isSubmitting}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
            >
              {services.map((svc) => (
                <option key={svc.id} value={svc.id}>
                  {svc.title} — {formatServiceDatePtBr(svc.serviceDate)} às {svc.startTime}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium text-ink">Cultos indisponíveis *</legend>
              <span className="text-xs text-muted">
                {selectedServiceIds.length}{' '}
                {selectedServiceIds.length === 1 ? 'selecionado' : 'selecionados'}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting || selectableServiceIds.length === 0}
                onClick={() => setSelectedServiceIds(selectableServiceIds)}
              >
                Selecionar todos
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting || selectableServiceIds.length === 0}
                onClick={() =>
                  setSelectedServiceIds((prev) =>
                    selectableServiceIds.filter((id) => !prev.includes(id)),
                  )
                }
              >
                Inverter seleção
              </Button>
              {selectedServiceIds.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setSelectedServiceIds([])}
                >
                  Limpar
                </Button>
              ) : null}
            </div>

            <p className="text-xs text-muted">
              Dica: se puder servir em apenas 1 culto, marque-o e clique em Inverter seleção.
            </p>

            {services.length === 0 ? (
              <p className="rounded-md border border-border px-3 py-3 text-xs text-muted">
                Nenhum culto cadastrado neste mês.
              </p>
            ) : (
              <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {services.map((svc) => {
                  const isAlreadyRegistered = alreadyRegisteredServiceIds.has(svc.id);
                  const isChecked = selectedServiceIds.includes(svc.id);
                  return (
                    <label
                      key={svc.id}
                      className={`flex min-h-10 items-center justify-between gap-2 px-3 py-2 text-sm transition-colors ${
                        isAlreadyRegistered
                          ? 'cursor-not-allowed opacity-60'
                          : 'cursor-pointer hover:bg-surface-alt'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={isSubmitting || isAlreadyRegistered}
                          onChange={() => toggleServiceSelection(svc.id)}
                          className="h-4 w-4 shrink-0 rounded border-border accent-primary"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink">{svc.title}</span>
                          <span className="block text-xs text-muted">
                            {formatServiceDatePtBr(svc.serviceDate)} às {svc.startTime}
                          </span>
                        </span>
                      </span>
                      {isAlreadyRegistered ? (
                        <Badge variant="secondary" className="shrink-0">
                          Já cadastrado
                        </Badge>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            )}

            {services.length > 0 && selectableServiceIds.length === 0 ? (
              <Alert variant="neutral">
                Todos os cultos deste mês já possuem indisponibilidade registrada para este membro.
              </Alert>
            ) : null}
          </fieldset>
        )
      ) : null}

      {type === WorshipConstraintType.MAX_SERVICES_PER_MONTH ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="constraint-max" className="text-sm font-medium text-ink">
            Máximo de cultos distintos no mês *
          </label>
          <Input
            id="constraint-max"
            type="number"
            min={0}
            max={31}
            value={maxServices}
            onChange={(event) => setMaxServices(Number(event.target.value))}
            disabled={isSubmitting}
            required
          />
        </div>
      ) : null}

      {type === WorshipConstraintType.PAIR_WITH_MEMBER ? (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="constraint-target" className="text-sm font-medium text-ink">
              Colega vinculado *
            </label>
            <select
              id="constraint-target"
              value={targetTeamMemberId}
              onChange={(event) => setTargetTeamMemberId(event.target.value)}
              disabled={isSubmitting}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
            >
              <option value="">Selecione um membro...</option>
              {eligibleTargets.map((member) => (
                <option key={member.id} value={member.id}>
                  {getMemberLabel(member)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="constraint-pair-mode" className="text-sm font-medium text-ink">
              Modo do vínculo *
            </label>
            <select
              id="constraint-pair-mode"
              value={pairMode}
              onChange={(event) => setPairMode(event.target.value as WorshipPairMode)}
              disabled={isSubmitting}
              className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
            >
              <option value={WorshipPairMode.SYMMETRIC}>
                {PAIR_MODE_LABELS[WorshipPairMode.SYMMETRIC]} (ambos vão ou nenhum vai)
              </option>
              <option value={WorshipPairMode.DEPENDENCY}>
                {PAIR_MODE_LABELS[WorshipPairMode.DEPENDENCY]} (eu dependo do colega ir)
              </option>
            </select>
          </div>
        </>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="constraint-reason" className="text-sm font-medium text-ink">
          Motivo / observação (opcional)
        </label>
        <Input
          id="constraint-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ex.: Viagem, carona, trabalho"
          disabled={isSubmitting}
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || (isBatchUnavailableCreate && selectableServiceIds.length === 0)}
        >
          {isSubmitting
            ? 'Salvando...'
            : isEditing
              ? 'Atualizar'
              : isBatchUnavailableCreate && selectedServiceIds.length > 1
                ? `Salvar ${selectedServiceIds.length} restrições`
                : 'Salvar restrição'}
        </Button>
      </div>
    </form>
  );
}

export function ConstraintSheet({
  isOpen,
  scheduleId,
  canManage,
  myTeamMemberId,
  constraint,
  services,
  teamMembers,
  existingConstraints = [],
  onClose,
  onSaved,
}: ConstraintSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="constraint-sheet-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="constraint-sheet-title" className="text-base font-semibold text-ink">
            {constraint ? 'Editar restrição' : 'Nova restrição / preferência'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar formulário de restrição"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <InnerConstraintForm
            key={constraint ? `${constraint.id}-${constraint.updatedAt}` : 'new-constraint'}
            scheduleId={scheduleId}
            canManage={canManage}
            myTeamMemberId={myTeamMemberId}
            constraint={constraint}
            services={services}
            teamMembers={teamMembers}
            existingConstraints={existingConstraints}
            onClose={onClose}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
