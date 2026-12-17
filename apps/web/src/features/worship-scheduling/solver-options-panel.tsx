import type { WorshipSolverOptionDto } from '@comuniva/shared';
import { CheckCircle2, Sparkles } from 'lucide-react';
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
  if (options.length === 0) {
    return null;
  }

  return (
    <Card className="border-primary/40 bg-surface">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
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
          return (
            <div
              key={option.optionKey}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/30 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{option.label}</h3>
                    <Badge variant={scoreBreakdown.unfilledCount === 0 ? 'primary' : 'warning'}>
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
                  <strong className="text-ink">{scoreBreakdown.softViolationCount}</strong>
                </div>
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Reservas:</span>{' '}
                  <strong className="text-ink">{scoreBreakdown.secondaryCount}</strong>
                </div>
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Dobras:</span>{' '}
                  <strong className="text-ink">{scoreBreakdown.doubleDutyCount}</strong>
                </div>
                <div className="rounded border border-border bg-surface px-2.5 py-1.5">
                  <span className="text-muted">Dif. cultos:</span>{' '}
                  <strong className="text-ink">{scoreBreakdown.maxWorkloadSpread}</strong>
                </div>
              </div>

              {diagnostics.unfilledSlots.length > 0 ? (
                <Alert variant="warning">
                  <p className="font-medium">Vagas sem preenchimento nesta opção:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                    {diagnostics.unfilledSlots.slice(0, 4).map((slot, idx) => (
                      <li key={`${slot.serviceId}-${slot.functionId}-${slot.vocalGender}-${idx}`}>
                        {slot.serviceTitle} ({slot.serviceDate}): {slot.functionName} —{' '}
                        {slot.reasons[0]}
                      </li>
                    ))}
                  </ul>
                </Alert>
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
