import type { WorshipSongDto } from '@comuniva/shared';
import { ExternalLink, FileText, X } from 'lucide-react';
import { useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface SongLyricsSheetProps {
  song: WorshipSongDto | null;
  isLoading?: boolean;
  onClose: () => void;
}

export function SongLyricsSheet({ song, isLoading = false, onClose }: SongLyricsSheetProps) {
  useEffect(() => {
    if (!song && !isLoading) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [song, isLoading, onClose]);

  if (!song && !isLoading) {
    return null;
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
        aria-labelledby="song-lyrics-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-xl border border-border bg-surface p-5 shadow-lg sm:rounded-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-2 border-b border-border pb-3">
          <div className="min-w-0">
            <h2 id="song-lyrics-title" className="text-base font-semibold text-ink">
              {song?.title ?? 'Carregando música...'}
            </h2>
            {song?.artist ? <p className="text-xs text-muted">{song.artist}</p> : null}
          </div>
          <Button variant="ghost" size="sm" aria-label="Fechar letra" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {isLoading || !song ? (
          <p className="py-6 text-sm text-muted">Carregando letra e detalhes...</p>
        ) : (
          <div className="flex flex-col gap-4">
            {song.openingLine ? (
              <p className="rounded-md bg-surface-muted px-3 py-2 text-xs italic text-ink">
                Primeira frase: “{song.openingLine}”
              </p>
            ) : null}

            <div className="flex flex-wrap gap-1.5">
              {song.defaultKey ? (
                <Badge variant="primary">Tom padrão: {song.defaultKey}</Badge>
              ) : null}
              {song.frequentKeys.map((key) => (
                <Badge key={key} variant="secondary">
                  {key}
                </Badge>
              ))}
              {song.tags.map((tag) => (
                <Badge key={tag.id} variant="outline">
                  {tag.name}
                </Badge>
              ))}
            </div>

            {song.ministerKeys.length > 0 ? (
              <div className="rounded-md border border-border bg-surface-muted/50 p-3">
                <p className="mb-1.5 text-xs font-medium text-ink">Tons memorizados por ministro</p>
                <div className="flex flex-wrap gap-1.5">
                  {song.ministerKeys.map((entry) => (
                    <Badge key={entry.id} variant="secondary">
                      {entry.ministerName}: {entry.preferredKey}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {song.chordChartUrl || song.referenceUrl ? (
              <div className="flex flex-wrap gap-2">
                {song.chordChartUrl ? (
                  <a
                    href={song.chordChartUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Abrir cifra</span>
                    <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
                  </a>
                ) : null}
                {song.referenceUrl ? (
                  <a
                    href={song.referenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                  >
                    <span>Ouvir referência</span>
                    <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            ) : null}

            {song.notes ? (
              <div className="rounded-md border border-border p-3 text-xs text-muted">
                <strong className="font-medium text-ink">Observações:</strong> {song.notes}
              </div>
            ) : null}

            <div className="rounded-md border border-border bg-bg p-4">
              {song.lyrics && song.lyrics.trim().length > 0 ? (
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink">
                  {song.lyrics}
                </pre>
              ) : (
                <p className="text-sm text-muted">Nenhuma letra cadastrada para esta música.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
