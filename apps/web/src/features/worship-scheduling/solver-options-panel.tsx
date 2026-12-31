import type { WorshipSolverOptionDto } from '@comuniva/shared';
import { CheckCircle2, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export interface SolverOptionsPanelProps {
  options: WorshipSolverOptionDto[];
  isApplying: boolean;
  onApplyOption: (option: WorshipSolverOptionDto) => void;
  onDismiss: () => void;
}

export function SolverOptionsPanel({
  options,
  isApplying,
  onApplyOption,
  onDismiss,
}: SolverOptionsPanelProps) {
  const [expandedOptions, setExpandedOptions] = useState<Record<string, boolean>>({});

  if (options.length === 0) {
    return null;
  }

  return (
    <Card className="border-primary/40 bg-surface">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <CardTitle as="h2" className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Opções geradas pelo motor ({options.length})</span>
          </CardTitle>
          <CardDescription>
            Compare as alternativas e escolha uma para aplicar ao rascunho (você poderá editar
            livremente depois).
          </CardDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onDismiss} disabled={isApplying}>
          Fechar
        </Button>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {options.map((option) => {
          const { scoreBreakdown, diagnostics } = option;
          const isUnfilledExpanded = Boolean(expandedOptions[option.optionKey]);

          return (
            <div
              key={option.optionKey}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/30 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{option.label}</h3>
                    <Badge variant={scoreBreakdown.unfilledCount === 0 ? 'success' : 'warning'}>
                      {scoreBreakdown.unfilledCount === 0
                        ? 'Todas as vagas preenchidas'
                        : `${scoreBreakdown.unfilledCount} ${
                            scoreBreakdown.unfilledCount === 1
                              ? 'vaga descoberta'
                              : 'vagas descobertas'
                          }`}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{option.description}</p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={isApplying}
                  onClick={() => onApplyOption(option)}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Usar Opção {option.optionKey}</span>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Pref. quebradas:</span>{' '}
                  <strong className="tabular-nums text-ink">
                    {scoreBreakdown.softViolationCount}
                  </strong>
                </div>
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Reservas:</span>{' '}
                  <strong className="tabular-nums text-ink">{scoreBreakdown.secondaryCount}</strong>
                </div>
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Dobras:</span>{' '}
                  <strong className="tabular-nums text-ink">
                    {scoreBreakdown.doubleDutyCount}
                  </strong>
                </div>
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Dif. cultos:</span>{' '}
                  <strong className="tabular-nums text-ink">
                    {scoreBreakdown.maxWorkloadSpread}
                  </strong>
                </div>
              </div>

              {diagnostics.unfilledSlots.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    aria-expanded={isUnfilledExpanded}
                    onClick={() =>
                      setExpandedOptions((prev) => ({
                        ...prev,
                        [option.optionKey]: !prev[option.optionKey],
                      }))
                    }
                    className="inline-flex w-fit cursor-pointer items-center gap-1 text-xs font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span>
                      {isUnfilledExpanded ? 'Ocultar' : 'Ver'} {diagnostics.unfilledSlots.length}{' '}
                      {diagnostics.unfilledSlots.length === 1
                        ? 'vaga descoberta'
                        : 'vagas descobertas'}
                    </span>
                    {isUnfilledExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>

                  {isUnfilledExpanded ? (
                    <Alert variant="warning">
                      <p className="font-semibold">Vagas sem preenchimento nesta opção:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                        {diagnostics.unfilledSlots.map((slot, idx) => (
                          <li
                            key={`${slot.serviceId}-${slot.functionId}-${slot.vocalGender}-${idx}`}
                          >
                            {slot.serviceTitle} ({slot.serviceDate}): {slot.functionName} —{' '}
                            {slot.reasons[0]}
                          </li>
                        ))}
                      </ul>
                    </Alert>
                  ) : null}
                </div>
              ) : null}

              {diagnostics.softViolations.length > 0 ? (
                <p className="text-xs text-muted">
                  Preferências flexibilizadas:{' '}
                  {diagnostics.softViolations.map((v) => v.message).join(' · ')}
                </p>
              ) : null}

              {diagnostics.suggestions.length > 0 ? (
                <p className="text-xs text-primary">Sugestão: {diagnostics.suggestions[0]}</p>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
