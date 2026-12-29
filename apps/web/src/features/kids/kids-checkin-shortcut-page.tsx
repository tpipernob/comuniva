import { ChurchRole, getZonedDateParts, resolveKidsCheckinShortcutRoom } from '@comuniva/shared';
import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/auth-context';
import { useMyUpcomingKidsScheduleQuery } from '@/features/kids-scheduling/kids-scheduling-hooks';
import { useKidsAccessQuery } from './kids-access-hook';
import { useKidsRoomsQuery } from './kids-hooks';

export interface KidsArrivalIntent {
  source: 'checkin-shortcut';
  roomId: string | null;
  autoOpenCheckin: boolean;
  roomWarning: string | null;
  autoSelectedFromSchedule: boolean;
}

export interface KidsArrivalLocationState {
  kidsArrival?: KidsArrivalIntent;
}

function ShortcutLoadingView({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh items-center justify-center bg-bg px-4 text-sm text-muted"
    >
      {message}
    </div>
  );
}

export function KidsCheckinShortcutPage() {
  const { roomRef } = useParams<{ roomRef?: string }>();
  const { role, church, access } = useAuth();
  const isAdmin = role === ChurchRole.ADMIN;
  const shouldFetchAccess = !isAdmin && !access;
  const accessQuery = useKidsAccessQuery(shouldFetchAccess);

  const accessResolved = isAdmin || Boolean(access) || accessQuery.isSuccess || accessQuery.isError;
  const canOperateKids =
    isAdmin || Boolean(access?.kids.canOperate ?? accessQuery.data?.canOperateKids);
  const canViewAlerts =
    isAdmin || Boolean(access?.kids.canViewAlerts ?? accessQuery.data?.canViewAlerts);
  const hasKidsDependents = Boolean(
    access?.kids.hasKidsDependents ?? accessQuery.data?.hasKidsDependents,
  );

  const shouldLoadRooms = accessResolved && canOperateKids;
  const shouldLoadSchedule = shouldLoadRooms && !roomRef;

  const roomsQuery = useKidsRoomsQuery(shouldLoadRooms);
  const upcomingScheduleQuery = useMyUpcomingKidsScheduleQuery(shouldLoadSchedule);

  const todayLocalIso = useMemo(() => {
    const timeZone = church?.timezone || 'America/Sao_Paulo';
    return getZonedDateParts(new Date(), timeZone).dateIso;
  }, [church?.timezone]);

  if (!accessResolved) {
    return <ShortcutLoadingView message="Verificando acesso ao Ministério Infantil..." />;
  }

  if (!canOperateKids) {
    if (!hasKidsDependents && canViewAlerts) {
      return <Navigate to="/kids/alerts" replace />;
    }
    return <Navigate to="/kids" replace />;
  }

  if (roomsQuery.isPending) {
    return <ShortcutLoadingView message="Preparando check-in..." />;
  }

  if (shouldLoadSchedule && upcomingScheduleQuery.isPending) {
    return <ShortcutLoadingView message="Verificando sua escala de hoje..." />;
  }

  const activeRooms = (roomsQuery.data?.data ?? []).filter((room) => room.isActive);
  const todayScheduledRoomIds = !roomRef
    ? (upcomingScheduleQuery.data?.assignments ?? [])
        .filter((assignment) => assignment.serviceDate === todayLocalIso)
        .flatMap((assignment) => assignment.rooms.map((room) => room.roomId))
    : [];

  const resolution = resolveKidsCheckinShortcutRoom({
    roomRef: roomRef ?? null,
    activeRooms,
    todayScheduledRoomIds,
  });

  const arrivalState: KidsArrivalLocationState = {
    kidsArrival: {
      source: 'checkin-shortcut',
      roomId: resolution.roomId,
      autoOpenCheckin: true,
      roomWarning: resolution.notFound
        ? 'A sala do atalho não foi encontrada ou está inativa. Exibindo todas as salas.'
        : null,
      autoSelectedFromSchedule: resolution.source === 'schedule',
    },
  };

  return <Navigate to="/kids" replace state={arrivalState} />;
}
