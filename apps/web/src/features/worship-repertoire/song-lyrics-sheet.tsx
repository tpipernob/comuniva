import {
  parsePlainLyricsSections,
  stripSectionHeadersFromLyrics,
  type WorshipSongDto,
} from '@comuniva/shared';
import { Check, Copy, ExternalLink, Music, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface SongLyricsSheetProps {
  song: WorshipSongDto | null;
  isLoading?: boolean;
  onClose: () => void;
}

export function SongLyricsSheet({ song, isLoading = false, onClose }: SongLyricsSheetProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!song && !isLoading) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [song, isLoading, onClose]);

  useEffect(() => {
    setCopied(false);
  }, [song?.id]);

  const lyricsSections = useMemo(
    () => (song?.lyrics ? parsePlainLyricsSections(song.lyrics) : []),
    [song?.lyrics],
  );

  async function handleCopyLyrics() {
    if (!song?.lyrics) return;
    const cleanText = stripSectionHeadersFromLyrics(song.lyrics);
    if (!cleanText) return;
    try {
      await navigator.clipboard.writeText(cleanText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors gracefully
    }
  }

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

            <div className="flex flex-wrap gap-2">
              <Link
                to={`/worship/repertoire/songs/${song.id}/chart`}
                onClick={onClose}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-primary/30 bg-primary/5 px-3 text-xs font-medium text-primary hover:bg-primary/10"
              >
                <Music className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{song.hasChordChart ? 'Ver cifra' : 'Criar cifra'}</span>
              </Link>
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
              {lyricsSections.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void handleCopyLyrics();
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copiada!' : 'Copiar letra'}</span>
                </Button>
              ) : null}
            </div>

            {song.notes ? (
              <div className="rounded-md border border-border p-3 text-xs text-muted">
                <strong className="font-medium text-ink">Observações:</strong> {song.notes}
              </div>
            ) : null}

            <div className="rounded-md border border-border bg-bg p-4">
              {lyricsSections.length > 0 ? (
                <div className="space-y-4 font-sans text-sm leading-relaxed text-ink">
                  {lyricsSections.map((sec, idx) => (
                    <div key={`${sec.label ?? 'sec'}-${idx}`}>
                      {sec.label ? (
                        <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-primary">
                          {sec.label}
                        </h3>
                      ) : null}
                      <div className="space-y-0.5">
                        {sec.lines.map((line, lIdx) => (
                          <p key={lIdx} className="whitespace-pre-wrap">
                            {line}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted">
                  Nenhuma letra disponível ainda. Crie a cifra desta música para gerar a letra
                  automaticamente.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
