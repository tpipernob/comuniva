import {
  WorshipFunctionCategory,
  WorshipSlotGender,
  type WorshipFunctionDto,
} from '@comuniva/shared';
import { Minus, Plus } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import {
  FUNCTION_CATEGORY_LABELS,
  FUNCTION_CATEGORY_ORDER,
  calculateFormationSummary,
} from './worship-scheduling-helpers';

const VOCAL_GENDER_OPTIONS = [
  { gender: WorshipSlotGender.MALE, label: 'Masculino' },
  { gender: WorshipSlotGender.FEMALE, label: 'Feminino' },
  { gender: WorshipSlotGender.ANY, label: 'Indiferente' },
] as const;

export interface SlotStepperEditorProps {
  functions: WorshipFunctionDto[];
  slotMap: Record<string, number>;
  onChange: (key: string, nextValue: number) => void;
  disabled?: boolean;
  idPrefix: string;
  headerAction?: ReactNode;
}

interface StepperControlProps {
  id: string;
  value: number;
  decreaseLabel: string;
  increaseLabel: string;
  disabled?: boolean;
  onChange: (nextValue: number) => void;
}

function StepperControl({
  id,
  value,
  decreaseLabel,
  increaseLabel,
  disabled = false,
  onChange,
}: StepperControlProps) {
  return (
    <div className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={decreaseLabel}
        disabled={disabled || value <= 0}
        onClick={() => onChange(Math.max(0, value - 1))}
        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span
        id={id}
        aria-live="polite"
        className={cn(
          'inline-flex h-8 min-w-8 items-center justify-center text-sm tabular-nums',
          value > 0 ? 'font-semibold text-ink' : 'font-normal text-muted',
        )}
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={increaseLabel}
        disabled={disabled || value >= 20}
        onClick={() => onChange(Math.min(20, value + 1))}
        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function SlotStepperEditor({
  functions,
  slotMap,
  onChange,
  disabled = false,
  idPrefix,
  headerAction,
}: SlotStepperEditorProps) {
  const summary = useMemo(
    () => calculateFormationSummary(functions, slotMap),
    [functions, slotMap],
  );

  const groupedFunctions = useMemo(() => {
    const groups: Array<{
      category: WorshipFunctionCategory;
      label: string;
      items: WorshipFunctionDto[];
    }> = [];

    for (const category of FUNCTION_CATEGORY_ORDER) {
      const items = functions.filter((fn) => fn.category === category);
      if (items.length > 0) {
        groups.push({
          category,
          label: FUNCTION_CATEGORY_LABELS[category],
          items,
        });
      }
    }

    return groups;
  }, [functions]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2.5">
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={summary.totalPeople > 0 ? 'primary' : 'secondary'}>
              {summary.totalPeople === 0
                ? 'Nenhuma vaga definida'
                : `${summary.totalPeople} ${summary.totalPeople === 1 ? 'vaga na formação' : 'vagas na formação'}`}
            </Badge>
          </div>
          {summary.ministerCount > 0 && summary.vocalCount > 0 ? (
            <p className="text-[11px] text-muted">Ministro já contado na cota de Vocal.</p>
          ) : null}
        </div>
        {headerAction}
      </div>

      {groupedFunctions.length === 0 ? (
        <p className="text-xs text-muted">Nenhuma função ativa cadastrada na equipe de louvor.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {groupedFunctions.map((group) => (
            <div key={group.category} className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {group.label}
              </p>

              <div className="flex flex-col gap-2">
                {group.items.map((fn) => {
                  if (fn.category === WorshipFunctionCategory.VOCAL) {
                    const totalVocal =
                      (slotMap[`${fn.id}:${WorshipSlotGender.MALE}`] ?? 0) +
                      (slotMap[`${fn.id}:${WorshipSlotGender.FEMALE}`] ?? 0) +
                      (slotMap[`${fn.id}:${WorshipSlotGender.ANY}`] ?? 0);

                    return (
                      <div
                        key={fn.id}
                        className={cn(
                          'flex flex-col gap-2.5 rounded-lg border p-3 transition-colors',
                          totalVocal > 0
                            ? 'border-primary/40 bg-primary-soft/20'
                            : 'border-border bg-surface-muted/30',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p
                              className={cn(
                                'text-sm',
                                totalVocal > 0 ? 'font-medium text-ink' : 'text-muted',
                              )}
                            >
                              {fn.name}
                            </p>
                            <p className="text-[11px] text-muted">
                              Total de vozes desejado (o Ministro escalado abate 1 vaga do seu
                              gênero).
                            </p>
                          </div>
                          {totalVocal > 0 ? (
                            <Badge variant="secondary" className="shrink-0 tabular-nums">
                              {totalVocal}
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-col gap-2">
                          {VOCAL_GENDER_OPTIONS.map((item) => {
                            const key = `${fn.id}:${item.gender}`;
                            const count = slotMap[key] ?? 0;
                            return (
                              <div
                                key={item.gender}
                                className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-surface px-2.5 py-1.5"
                              >
                                <span
                                  className={cn(
                                    'text-xs',
                                    count > 0 ? 'font-medium text-ink' : 'text-muted',
                                  )}
                                >
                                  {item.label}
                                </span>
                                <StepperControl
                                  id={`${idPrefix}-${fn.id}-${item.gender}`}
                                  value={count}
                                  decreaseLabel={`Diminuir ${fn.name} (${item.label})`}
                                  increaseLabel={`Aumentar ${fn.name} (${item.label})`}
                                  disabled={disabled}
                                  onChange={(nextValue) => onChange(key, nextValue)}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  const key = `${fn.id}:${WorshipSlotGender.ANY}`;
                  const count = slotMap[key] ?? 0;

                  return (
                    <div
                      key={fn.id}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors',
                        count > 0
                          ? 'border-primary/40 bg-primary-soft/20'
                          : 'border-border bg-surface',
                      )}
                    >
                      <span
                        className={cn('text-sm', count > 0 ? 'font-medium text-ink' : 'text-muted')}
                      >
                        {fn.name}
                      </span>
                      <StepperControl
                        id={`${idPrefix}-${fn.id}-ANY`}
                        value={count}
                        decreaseLabel={`Diminuir ${fn.name}`}
                        increaseLabel={`Aumentar ${fn.name}`}
                        disabled={disabled}
                        onChange={(nextValue) => onChange(key, nextValue)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
