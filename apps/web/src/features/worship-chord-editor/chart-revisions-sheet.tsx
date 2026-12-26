import { RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  useRestoreSongChartRevisionMutation,
  useSongChartRevisionsQuery,
} from './worship-chord-editor-hooks';

export interface ChartRevisionsSheetProps {
  isOpen: boolean;
  songId: string;
  currentVersion: number | null;
  onClose: () => void;
  onRestored: () => void;
}

export function ChartRevisionsSheet({
  isOpen,
  songId,
  currentVersion,
  onClose,
  onRestored,
}: ChartRevisionsSheetProps) {
  const revisionsQuery = useSongChartRevisionsQuery(songId, isOpen);
  const restoreMutation = useRestoreSongChartRevisionMutation(songId);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  async function handleRestore(revisionId: string) {
    setErrorMessage(null);
    try {
      await restoreMutation.mutateAsync({
        revisionId,
        input: currentVersion ? { expectedVersion: currentVersion } : {},
      });
      onRestored();
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Não foi possível restaurar esta revisão.',
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chart-revisions-title"
        className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 id="chart-revisions-title" className="text-base font-semibold text-ink">
              Histórico de revisões
            </h2>
            <p className="text-xs text-muted">As últimas 10 versões salvas desta cifra.</p>
          </div>
          <Button variant="ghost" size="sm" aria-label="Fechar histórico" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {errorMessage ? (
          <Alert variant="danger" className="mb-3">
            {errorMessage}
          </Alert>
        ) : null}

        {revisionsQuery.isLoading ? (
          <p className="py-6 text-sm text-muted">Carregando revisões...</p>
        ) : (revisionsQuery.data?.data.length ?? 0) === 0 ? (
          <p className="py-6 text-sm text-muted">Nenhuma revisão registrada ainda.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {revisionsQuery.data?.data.map((revision) => {
              const isCurrent = revision.version === currentVersion;
              const isExpanded = expandedId === revision.id;
              return (
                <div
                  key={revision.id}
                  className="rounded-lg border border-border bg-bg p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={isCurrent ? 'primary' : 'secondary'}>
                        v{revision.version}
                      </Badge>
                      {isCurrent ? <Badge variant="outline">Atual</Badge> : null}
                      {revision.originalKey ? (
                        <Badge variant="outline">Tom: {revision.originalKey}</Badge>
                      ) : null}
                    </div>
                    <span className="text-xs text-muted">
                      {new Date(revision.createdAt).toLocaleString('pt-BR')}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-ink">
                    {revision.changeSummary ?? 'Sem descrição'}
                    {revision.editedByName ? (
                      <span className="text-muted"> · por {revision.editedByName}</span>
                    ) : null}
                  </p>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setExpandedId(isExpanded ? null : revision.id)}
                    >
                      {isExpanded ? 'Ocultar prévia' : 'Ver prévia'}
                    </Button>
                    {!isCurrent ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={restoreMutation.isPending}
                        onClick={() => {
                          void handleRestore(revision.id);
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Restaurar esta versão</span>
                      </Button>
                    ) : null}
                  </div>

                  {isExpanded ? (
                    <pre className="mt-2 max-h-48 overflow-auto rounded border border-border bg-surface p-2 font-mono text-xs text-ink">
                      {revision.contentChordPro}
                    </pre>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
