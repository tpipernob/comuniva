import {
  KidsRoomCheckinMode,
  buildKidsCheckinShortcutPath,
  type KidsRoomDto,
  type KidsSessionSummaryDto,
} from '@comuniva/shared';
import { Baby, ChevronRight, QrCode } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface HomeKidsArrivalBannerProps {
  openSession: KidsSessionSummaryDto | null;
  todayAssignment: {
    teamName: string;
    teamColorHex: string;
    rooms: ReadonlyArray<{ roomId: string; roomName: string }>;
  } | null;
  matchedRoom: KidsRoomDto | null;
}

export function HomeKidsArrivalBanner({
  openSession,
  todayAssignment,
  matchedRoom,
}: HomeKidsArrivalBannerProps) {
  if (!openSession && !todayAssignment) {
    return null;
  }

  const singleScheduledRoom =
    todayAssignment && todayAssignment.rooms.length === 1 ? todayAssignment.rooms[0]! : null;
  const resolvedRoomName = matchedRoom?.name ?? singleScheduledRoom?.roomName ?? null;
  const isAttendanceRoom = matchedRoom?.checkinMode === KidsRoomCheckinMode.ATTENDANCE;

  const targetHref = matchedRoom
    ? buildKidsCheckinShortcutPath(matchedRoom.slug)
    : singleScheduledRoom
      ? buildKidsCheckinShortcutPath(singleScheduledRoom.roomId)
      : '/checkin';

  const primaryLabel = resolvedRoomName
    ? isAttendanceRoom
      ? `Fazer chamada — ${resolvedRoomName}`
      : `Iniciar check-in — ${resolvedRoomName}`
    : 'Iniciar check-in';

  return (
    <section
      aria-label="Atalho rápido do check-in infantil"
      className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary-soft/50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg">
          <Baby className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-primary">Ministério Infantil</span>
            {openSession ? (
              <Badge variant="success" dot>
                Culto aberto
              </Badge>
            ) : (
              <Badge variant="outline">Escala de hoje</Badge>
            )}
            {todayAssignment ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: todayAssignment.teamColorHex }}
                  aria-hidden="true"
                />
                {todayAssignment.teamName}
              </span>
            ) : null}
          </div>
          <p className="text-sm font-semibold text-ink">
            {resolvedRoomName
              ? `Sua sala hoje: ${resolvedRoomName}`
              : openSession
                ? openSession.title
                : `Escala de hoje · ${todayAssignment?.rooms.map((r) => r.roomName).join(', ')}`}
          </p>
          <p className="text-xs text-muted">
            {openSession
              ? `${openSession.title} · ${openSession.activeCheckinsCount} criança(s) presente(s) agora.`
              : 'Culto ainda não aberto — toque para abrir e iniciar o check-in.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        <Link
          to={targetHref}
          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'flex-1 sm:flex-none')}
        >
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>{primaryLabel}</span>
        </Link>
        <Link
          to="/kids"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}
        >
          <span>Ver salas</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
