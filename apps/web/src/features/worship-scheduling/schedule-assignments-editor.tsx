import {
  WorshipFunctionCategory,
  WorshipSlotGender,
  type WorshipFunctionDto,
  type WorshipScheduleDetailDto,
  type WorshipScheduleServiceDto,
  type WorshipTeamMemberPublicDto,
  type WorshipUnfilledSlotDiagnosticDto,
} from '@comuniva/shared';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import { SLOT_GENDER_LABELS, formatServiceDatePtBr } from './worship-scheduling-helpers';

export interface ScheduleAssignmentsEditorProps {
  detail: WorshipScheduleDetailDto;
  functions: WorshipFunctionDto[];
  teamMembers: WorshipTeamMemberPublicDto[];
  canManage: boolean;
  myTeamMemberId: string | null;
  isMutating: boolean;
  copiedServiceId: string | null;
  onAddAssignment: (serviceId: string, functionId: string, teamMemberId: string) => void;
  onRemoveAssignment: (serviceId: string, assignmentId: string) => void;
  onCopyServiceWhatsApp: (service: WorshipScheduleServiceDto) => void;
  onOpenServiceImage?: (service: WorshipScheduleServiceDto) => void;
}

function getMemberDisplayName(member: WorshipTeamMemberPublicDto): string {
  const display = member.person.displayName?.trim();
  return display && display.length > 0 ? display : member.person.fullName;
}

function buildSlotKey(functionId: string, vocalGender: WorshipSlotGender): string {
  return `${functionId}:${vocalGender}`;
}

export function ScheduleAssignmentsEditor({
  detail,
  functions,
  teamMembers,
  canManage,
  myTeamMemberId,
  isMutating,
  copiedServiceId,
  onAddAssignment,
  onRemoveAssignment,
  onCopyServiceWhatsApp,
  onOpenServiceImage,
}: ScheduleAssignmentsEditorProps) {
  const [draftSelection, setDraftSelection] = useState<
    Record<string, { functionId: string; teamMemberId: string }>
  >({});
  const [onlyUnfilled, setOnlyUnfilled] = useState(false);
  const [showDiagnosticsDetails, setShowDiagnosticsDetails] = useState(false);

  const diagnostics = detail.diagnostics;

  const { unfilledByServiceId, totalMissingSlots, servicesWithMissingCount } = useMemo(() => {
    const map = new Map<string, WorshipUnfilledSlotDiagnosticDto[]>();
    let total = 0;

    for (const slot of diagnostics?.unfilledSlots ?? []) {
      total += slot.missingCount;
      const list = map.get(slot.serviceId);
      if (list) {
        list.push(slot);
      } else {
        map.set(slot.serviceId, [slot]);
      }
    }

    return {
      unfilledByServiceId: map,
      totalMissingSlots: total,
      servicesWithMissingCount: map.size,
    };
  }, [diagnostics?.unfilledSlots]);

  const hasCollapsibleDiagnostics = Boolean(
    diagnostics &&
    (diagnostics.unfilledSlots.length > 0 ||
      diagnostics.warnings.length > 0 ||
      diagnostics.softViolations.length > 0),
  );

  const visibleServices = useMemo(() => {
    if (!onlyUnfilled || servicesWithMissingCount === 0) {
      return detail.services;
    }
    return detail.services.filter((service) => unfilledByServiceId.has(service.id));
  }, [detail.services, onlyUnfilled, servicesWithMissingCount, unfilledByServiceId]);

  function getDraftForService(serviceId: string) {
    const existing = draftSelection[serviceId];
    return {
      functionId: existing?.functionId || functions[0]?.id || '',
      teamMemberId: existing?.teamMemberId || teamMembers[0]?.id || '',
    };
  }

  function handleSelectMissingSlot(serviceId: string, functionId: string) {
    setDraftSelection((prev) => {
      const current = prev[serviceId];
      return {
        ...prev,
        [serviceId]: {
          functionId,
          teamMemberId: current?.teamMemberId || teamMembers[0]?.id || '',
        },
      };
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {canManage && diagnostics ? (
        <div className="flex flex-col gap-2.5">
          {diagnostics.hardViolations.length > 0 ? (
            <Alert variant="danger">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Alertas de regras obrigatórias (edição manual liberada):
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                    {diagnostics.hardViolations.map((item, idx) => (
                      <li key={`hard-${idx}`}>{item.message}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </Alert>
          ) : null}

          {detail.services.length > 0 ? (
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {totalMissingSlots > 0 ? (
                    <Badge variant="warning" dot>
                      {totalMissingSlots}{' '}
                      {totalMissingSlots === 1 ? 'vaga em aberto' : 'vagas em aberto'} em{' '}
                      {servicesWithMissingCount}{' '}
                      {servicesWithMissingCount === 1 ? 'culto' : 'cultos'}
                    </Badge>
                  ) : (
                    <Badge variant="success" dot>
                      Todas as vagas preenchidas
                    </Badge>
                  )}

                  {diagnostics.warnings.length > 0 ? (
                    <Badge variant="warning">
                      {diagnostics.warnings.length}{' '}
                      {diagnostics.warnings.length === 1 ? 'aviso' : 'avisos'}
                    </Badge>
                  ) : null}

                  {diagnostics.softViolations.length > 0 ? (
                    <Badge variant="secondary">
                      {diagnostics.softViolations.length}{' '}
                      {diagnostics.softViolations.length === 1
                        ? 'preferência flexibilizada'
                        : 'preferências flexibilizadas'}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {servicesWithMissingCount > 0 &&
                  servicesWithMissingCount < detail.services.length ? (
                    <button
                      type="button"
                      aria-pressed={onlyUnfilled}
                      onClick={() => setOnlyUnfilled((prev) => !prev)}
                      className={cn(
                        'min-h-8 cursor-pointer rounded-full border px-3 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                        onlyUnfilled
                          ? 'border-primary bg-primary text-primary-fg'
                          : 'border-border bg-surface text-muted hover:bg-surface-muted hover:text-ink',
                      )}
                    >
                      Somente com pendências
                    </button>
                  ) : null}

                  {hasCollapsibleDiagnostics ? (
                    <button
                      type="button"
                      aria-expanded={showDiagnosticsDetails}
                      onClick={() => setShowDiagnosticsDetails((prev) => !prev)}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-primary whitespace-nowrap transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
                    >
                      <span>{showDiagnosticsDetails ? 'Ocultar detalhes' : 'Ver detalhes'}</span>
                      {showDiagnosticsDetails ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              {showDiagnosticsDetails ? (
                <div className="flex flex-col gap-3 border-t border-border pt-3">
                  {diagnostics.warnings.length > 0 ? (
                    <Alert variant="warning">
                      <p className="font-semibold">Avisos da escala:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                        {diagnostics.warnings.map((item, idx) => (
                          <li key={`warn-${idx}`}>{item.message}</li>
                        ))}
                      </ul>
                    </Alert>
                  ) : null}

                  {diagnostics.softViolations.length > 0 ? (
                    <Alert variant="neutral">
                      <p className="font-semibold">Preferências não atendidas:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                        {diagnostics.softViolations.map((item, idx) => (
                          <li key={`soft-${idx}`}>{item.message}</li>
                        ))}
                      </ul>
                    </Alert>
                  ) : null}

                  {diagnostics.unfilledSlots.length > 0 ? (
                    <Alert variant="warning">
                      <p className="font-semibold">Vagas ainda descobertas:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                        {diagnostics.unfilledSlots.map((slot, idx) => (
                          <li key={`unfilled-${idx}`}>
                            {slot.serviceTitle} ({formatServiceDatePtBr(slot.serviceDate)}):{' '}
                            {slot.functionName}
                            {slot.vocalGender !== WorshipSlotGender.ANY
                              ? ` (${SLOT_GENDER_LABELS[slot.vocalGender]})`
                              : ''}{' '}
                            — faltam {slot.missingCount} ({slot.reasons[0]})
                          </li>
                        ))}
                      </ul>
                    </Alert>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {detail.services.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted">
            Nenhum culto cadastrado neste mês ainda.
          </CardContent>
        </Card>
      ) : (
        visibleServices.map((service) => {
          const draft = getDraftForService(service.id);
          const isCopied = copiedServiceId === service.id;
          const serviceUnfilled = unfilledByServiceId.get(service.id) ?? [];
          const serviceUnfilledMap = new Map(
            serviceUnfilled.map((item) => [buildSlotKey(item.functionId, item.vocalGender), item]),
          );
          const serviceMissingCount = serviceUnfilled.reduce(
            (acc, item) => acc + item.missingCount,
            0,
          );

          return (
            <Card key={service.id}>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle as="h3" className="text-base">
                      {service.title}
                    </CardTitle>
                    {canManage && diagnostics && service.slots.length > 0 ? (
                      serviceMissingCount > 0 ? (
                        <Badge variant="warning">
                          Falta {serviceMissingCount} {serviceMissingCount === 1 ? 'vaga' : 'vagas'}
                        </Badge>
                      ) : (
                        <Badge variant="success">Completo</Badge>
                      )
                    ) : null}
                  </div>
                  <p className="text-xs text-muted">
                    {formatServiceDatePtBr(service.serviceDate)} às {service.startTime}
                  </p>
                  {service.notes ? (
                    <p className="mt-1 text-xs italic text-ink">Obs.: {service.notes}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {onOpenServiceImage ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Gerar imagem de ${service.title}`}
                      onClick={() => onOpenServiceImage(service)}
                    >
                      <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Gerar imagem</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onCopyServiceWhatsApp(service)}
                  >
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{isCopied ? 'Copiado!' : 'Copiar culto p/ WhatsApp'}</span>
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-3 border-t border-border pt-3">
                {service.slots.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {service.slots.map((slot) => {
                      const label = `${slot.functionName}${
                        slot.functionCategory === WorshipFunctionCategory.VOCAL
                          ? ` (${SLOT_GENDER_LABELS[slot.vocalGender]})`
                          : ''
                      }`;
                      const unfilled = serviceUnfilledMap.get(
                        buildSlotKey(slot.functionId, slot.vocalGender),
                      );

                      if (canManage && unfilled && unfilled.missingCount > 0) {
                        const isSelected = draft.functionId === slot.functionId;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            title={unfilled.reasons[0] ?? `Selecionar ${label}`}
                            onClick={() => handleSelectMissingSlot(service.id, slot.functionId)}
                            className={cn(
                              'inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                              isSelected
                                ? 'border-primary bg-primary-soft text-primary'
                                : 'border-warning-border bg-accent-bg text-accent hover:bg-warning-border/40',
                            )}
                          >
                            <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {label} · falta {unfilled.missingCount}
                            </span>
                          </button>
                        );
                      }

                      if (canManage && diagnostics) {
                        return (
                          <Badge key={slot.id} variant="success">
                            <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {label}: {slot.requiredCount}
                            </span>
                          </Badge>
                        );
                      }

                      return (
                        <Badge key={slot.id} variant="secondary">
                          {label}: {slot.requiredCount}
                        </Badge>
                      );
                    })}
                  </div>
                ) : null}

                {service.assignments.length === 0 ? (
                  <p className="text-xs text-muted">Nenhum membro escalado neste culto ainda.</p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {service.assignments.map((assignment) => {
                      const isMine = assignment.teamMemberId === myTeamMemberId;
                      return (
                        <div
                          key={assignment.id}
                          className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${
                            isMine
                              ? 'border-primary/40 bg-success-bg/50'
                              : 'border-border bg-surface-muted/35'
                          }`}
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">
                              {assignment.functionName}
                              {assignment.functionCategory === WorshipFunctionCategory.VOCAL &&
                              assignment.memberGender
                                ? ` (${assignment.memberGender === 'MALE' ? 'M' : 'F'})`
                                : ''}
                              :
                            </span>
                            <span className="truncate text-ink">{assignment.memberName}</span>
                            {isMine ? <Badge variant="primary">Você</Badge> : null}
                          </div>

                          {canManage ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isMutating}
                              aria-label={`Remover ${assignment.memberName} de ${assignment.functionName}`}
                              onClick={() => onRemoveAssignment(service.id, assignment.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}

                {canManage && functions.length > 0 && teamMembers.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-[1fr_1fr_auto]">
                    <select
                      aria-label={`Função para adicionar em ${service.title}`}
                      value={draft.functionId}
                      onChange={(event) =>
                        setDraftSelection((prev) => ({
                          ...prev,
                          [service.id]: { ...draft, functionId: event.target.value },
                        }))
                      }
                      className="h-10 rounded-md border border-border bg-surface px-2.5 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {functions.map((fn) => (
                        <option key={fn.id} value={fn.id}>
                          {fn.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Membro para adicionar em ${service.title}`}
                      value={draft.teamMemberId}
                      onChange={(event) =>
                        setDraftSelection((prev) => ({
                          ...prev,
                          [service.id]: { ...draft, teamMemberId: event.target.value },
                        }))
                      }
                      className="h-10 rounded-md border border-border bg-surface px-2.5 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {teamMembers.map((member) => (
                        <option key={member.id} value={member.id}>
                          {getMemberDisplayName(member)}
                        </option>
                      ))}
                    </select>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isMutating || !draft.functionId || !draft.teamMemberId}
                      onClick={() =>
                        onAddAssignment(service.id, draft.functionId, draft.teamMemberId)
                      }
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Adicionar</span>
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
