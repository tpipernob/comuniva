import {
  WorshipFunctionCategory,
  WorshipSlotGender,
  type WorshipFunctionDto,
  type WorshipScheduleDetailDto,
  type WorshipScheduleServiceDto,
  type WorshipTeamMemberPublicDto,
} from '@comuniva/shared';
import { AlertTriangle, Check, Copy, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
}

function getMemberDisplayName(member: WorshipTeamMemberPublicDto): string {
  const display = member.person.displayName?.trim();
  return display && display.length > 0 ? display : member.person.fullName;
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
}: ScheduleAssignmentsEditorProps) {
  const [draftSelection, setDraftSelection] = useState<
    Record<string, { functionId: string; teamMemberId: string }>
  >({});

  const diagnostics = detail.diagnostics;

  function getDraftForService(serviceId: string) {
    const existing = draftSelection[serviceId];
    return {
      functionId: existing?.functionId || functions[0]?.id || '',
      teamMemberId: existing?.teamMemberId || teamMembers[0]?.id || '',
    };
  }

  return (
    <div className="flex flex-col gap-4">
      {canManage && diagnostics ? (
        <div className="flex flex-col gap-2">
          {diagnostics.hardViolations.length > 0 ? (
            <Alert variant="danger">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium">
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

          {diagnostics.warnings.length > 0 ? (
            <Alert variant="warning">
              <p className="font-medium">Avisos da escala:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                {diagnostics.warnings.map((item, idx) => (
                  <li key={`warn-${idx}`}>{item.message}</li>
                ))}
              </ul>
            </Alert>
          ) : null}

          {diagnostics.softViolations.length > 0 ? (
            <Alert variant="neutral">
              <p className="font-medium">Preferências não atendidas:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                {diagnostics.softViolations.map((item, idx) => (
                  <li key={`soft-${idx}`}>{item.message}</li>
                ))}
              </ul>
            </Alert>
          ) : null}

          {diagnostics.unfilledSlots.length > 0 ? (
            <Alert variant="warning">
              <p className="font-medium">Vagas ainda descobertas:</p>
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

      {detail.services.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted">
            Nenhum culto cadastrado neste mês ainda.
          </CardContent>
        </Card>
      ) : (
        detail.services.map((service) => {
          const draft = getDraftForService(service.id);
          const isCopied = copiedServiceId === service.id;

          return (
            <Card key={service.id}>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle as="h3" className="text-base">
                    {service.title}
                  </CardTitle>
                  <p className="text-xs text-muted">
                    {formatServiceDatePtBr(service.serviceDate)} às {service.startTime}
                  </p>
                  {service.notes ? (
                    <p className="mt-1 text-xs italic text-ink">Obs.: {service.notes}</p>
                  ) : null}
                </div>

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
              </CardHeader>

              <CardContent className="flex flex-col gap-3 border-t border-border pt-3">
                {service.slots.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {service.slots.map((slot) => (
                      <Badge key={slot.id} variant="secondary">
                        {slot.functionName}
                        {slot.functionCategory === WorshipFunctionCategory.VOCAL
                          ? ` (${SLOT_GENDER_LABELS[slot.vocalGender]})`
                          : ''}
                        : {slot.requiredCount}
                      </Badge>
                    ))}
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
                              ? 'border-primary/50 bg-success-bg/40'
                              : 'border-border bg-surface-muted/30'
                          }`}
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="font-medium text-ink">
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
                      className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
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
                      className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs text-ink"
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
