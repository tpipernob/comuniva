import {
  KidsRoomCheckinMode,
  buildKidsCheckinShortcutPath,
  buildWhatsAppTextShareUrl,
  formatAllKidsCheckinShortcutsWhatsAppMessage,
  formatKidsCheckinShortcutWhatsAppMessage,
  type KidsRoomDto,
} from '@comuniva/shared';
import { Check, Copy, Download, ExternalLink, Printer, QrCode, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { getPublicAppOrigin } from '@/lib/env';
import {
  downloadCheckinPlaquePng,
  printAllCheckinPlaques,
  type CheckinPlaqueItem,
} from './checkin-plaque-exporter';
import { KIDS_ROOM_CHECKIN_MODE_LABELS } from './kids-helpers';
import { encodeQrCodeMatrix } from './qr-code-matrix';

export interface KidsCheckinShortcutsModalProps {
  isOpen: boolean;
  churchName: string;
  rooms: KidsRoomDto[];
  onClose: () => void;
}

function QrCodePreview({ value, label }: { value: string; label: string }) {
  const { totalSize, pathD } = useMemo(() => {
    const matrix = encodeQrCodeMatrix(value);
    const quietZone = 4;
    const parts: string[] = [];
    for (let row = 0; row < matrix.size; row += 1) {
      const y = row + quietZone;
      for (let col = 0; col < matrix.size; col += 1) {
        if (matrix.modules[row]![col]) {
          parts.push(`M${col + quietZone},${y}h1v1h-1z`);
        }
      }
    }
    return { totalSize: matrix.size + quietZone * 2, pathD: parts.join('') };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={`QR Code de ${label}`}
      viewBox={`0 0 ${totalSize} ${totalSize}`}
      shapeRendering="crispEdges"
      className="h-28 w-28 shrink-0 rounded-lg border border-border bg-white p-1"
    >
      <rect width={totalSize} height={totalSize} fill="#ffffff" />
      <path d={pathD} fill="#0f172a" />
    </svg>
  );
}

export function KidsCheckinShortcutsModal({
  isOpen,
  churchName,
  rooms,
  onClose,
}: KidsCheckinShortcutsModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const origin = getPublicAppOrigin();

  const items = useMemo<CheckinPlaqueItem[]>(() => {
    const generalUrl = `${origin}${buildKidsCheckinShortcutPath()}`;
    const activeSortedRooms = rooms
      .filter((room) => room.isActive)
      .sort(
        (a, b) =>
          a.displayOrder - b.displayOrder ||
          a.minAgeYears - b.minAgeYears ||
          a.name.localeCompare(b.name, 'pt-BR'),
      );

    return [
      {
        key: 'general',
        title: 'Recepção — Check-in Infantil',
        subtitle:
          'Todas as salas · seleciona sua sala automaticamente se você estiver escalado hoje',
        qrUrl: generalUrl,
        displayUrl: generalUrl,
        fileSlug: 'recepcao-geral',
      },
      ...activeSortedRooms.map((room) => ({
        key: room.id,
        title: room.name,
        subtitle: `${room.minAgeYears}–${room.maxAgeYears} anos`,
        modeLabel: KIDS_ROOM_CHECKIN_MODE_LABELS[room.checkinMode],
        qrUrl: `${origin}${buildKidsCheckinShortcutPath(room.id)}`,
        displayUrl: `${origin}${buildKidsCheckinShortcutPath(room.slug)}`,
        fileSlug: room.slug || room.id,
      })),
    ];
  }, [origin, rooms]);

  const allLinksMessage = useMemo(() => {
    const generalItem = items[0];
    const roomItems = items.slice(1);
    return formatAllKidsCheckinShortcutsWhatsAppMessage({
      churchName,
      generalUrl: generalItem?.displayUrl ?? `${origin}${buildKidsCheckinShortcutPath()}`,
      rooms: roomItems.map((item) => ({
        name: item.title,
        ageRange: item.subtitle,
        url: item.displayUrl,
      })),
    });
  }, [churchName, items, origin]);

  const allLinksWhatsAppHref = useMemo(
    () => buildWhatsAppTextShareUrl(allLinksMessage),
    [allLinksMessage],
  );

  if (!isOpen) {
    return null;
  }

  async function copyTextWithFeedback(key: string, text: string) {
    setErrorMessage(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard indisponível');
      }
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      setErrorMessage(
        'Não foi possível copiar automaticamente. Selecione e copie o link exibido no cartão.',
      );
    }
  }

  async function handleCopyLink(item: CheckinPlaqueItem) {
    await copyTextWithFeedback(item.key, item.displayUrl);
  }

  async function handleCopyAllLinks() {
    await copyTextWithFeedback('all-links', allLinksMessage);
  }

  async function handleDownloadPlaque(item: CheckinPlaqueItem) {
    setErrorMessage(null);
    setDownloadingKey(item.key);
    try {
      await downloadCheckinPlaquePng({ churchName, item });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Não foi possível baixar a placa PNG.',
      );
    } finally {
      setDownloadingKey(null);
    }
  }

  function handlePrintAll() {
    setErrorMessage(null);
    const opened = printAllCheckinPlaques(churchName, items);
    if (!opened) {
      setErrorMessage(
        'Não foi possível abrir a impressão neste navegador. Você pode baixar as placas individualmente em PNG.',
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kids-shortcuts-modal-title"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 id="kids-shortcuts-modal-title" className="text-base font-semibold text-ink">
                QR Codes e Links de Chegada
              </h2>
            </div>
            <p className="text-xs text-muted">
              Fixe na porta das salas ou compartilhe no WhatsApp da equipe para abrir o check-in ou
              chamada em 1 toque.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar QR Codes e Links"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {errorMessage ? <Alert variant="warning">{errorMessage}</Alert> : null}

          <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3">
            <p className="text-xs text-muted">
              Envie todos os links juntos no grupo do WhatsApp da equipe ou imprima todas as placas
              em folha A4.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={allLinksWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: 'primary', size: 'sm' }))}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Enviar todos no WhatsApp</span>
              </a>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void handleCopyAllLinks();
                }}
              >
                {copiedKey === 'all-links' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                    <span>Links copiados!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copiar todos os links</span>
                  </>
                )}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handlePrintAll}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Imprimir todas as placas</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {items.map((item) => {
              const isGeneral = item.key === 'general';
              const matchingRoom = isGeneral
                ? null
                : (rooms.find((r) => r.id === item.key) ?? null);
              const whatsappMessage = formatKidsCheckinShortcutWhatsAppMessage({
                churchName,
                url: item.displayUrl,
                roomName: isGeneral ? null : item.title,
                roomAgeRange: isGeneral ? null : item.subtitle,
              });
              const whatsappHref = buildWhatsAppTextShareUrl(whatsappMessage);

              return (
                <article
                  key={item.key}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="flex justify-center sm:justify-start">
                    <QrCodePreview value={item.qrUrl} label={item.title} />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                        {isGeneral ? (
                          <Badge variant="primary">Recepção</Badge>
                        ) : matchingRoom ? (
                          <Badge
                            variant={
                              matchingRoom.checkinMode === KidsRoomCheckinMode.ATTENDANCE
                                ? 'secondary'
                                : 'outline'
                            }
                          >
                            {KIDS_ROOM_CHECKIN_MODE_LABELS[matchingRoom.checkinMode]}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted">{item.subtitle}</p>
                    </div>

                    <p className="truncate rounded border border-border bg-surface-muted/60 px-2.5 py-1 font-mono text-xs text-ink">
                      {item.displayUrl.replace(/^https?:\/\//, '')}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void handleCopyLink(item);
                        }}
                      >
                        {copiedKey === item.key ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                            <span>Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copiar link</span>
                          </>
                        )}
                      </Button>

                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={downloadingKey === item.key}
                        onClick={() => {
                          void handleDownloadPlaque(item);
                        }}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {downloadingKey === item.key ? 'Gerando...' : 'Baixar placa (PNG)'}
                        </span>
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
