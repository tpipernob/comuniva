import {
  KidsAlertStatus,
  KidsRoomCheckinMode,
  PersonAffiliation,
  evaluateKidsRoomAgeMatch,
  type KidsCheckinDto,
  type KidsRoomDto,
} from '@comuniva/shared';
import { AlertTriangle, MessageCircle, Monitor, Pencil, Phone, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  KIDS_ALERT_REASON_LABELS,
  KIDS_ALERT_STATUS_LABELS,
  buildGuardianCallUrl,
  buildGuardianWhatsAppUrl,
  formatChildAgeLabel,
  formatKidsTime,
} from './kids-helpers';
import { RoomAgeMismatchNotice } from './room-age-mismatch-notice';

export interface KidsCheckinCardProps {
  checkin: KidsCheckinDto;
  rooms: KidsRoomDto[];
  activeRooms: KidsRoomDto[];
  pendingMoveTargetId: string | null;
  isMovingRoom: boolean;
  isCheckoutPending: boolean;
  onPendingMoveChange: (targetRoomId: string | null) => void;
  onMoveRoom: (checkinId: string, targetRoomId: string) => void;
  onTriggerAlert: (checkin: KidsCheckinDto) => void;
  onEditVisitor: (checkin: KidsCheckinDto) => void;
  onCancelCheckin: (checkin: KidsCheckinDto) => void;
  onCheckout: (checkin: KidsCheckinDto) => void;
  onQuickExit: (checkin: KidsCheckinDto) => void;
}

export function KidsCheckinCard({
  checkin,
  rooms,
  activeRooms,
  pendingMoveTargetId,
  isMovingRoom,
  isCheckoutPending,
  onPendingMoveChange,
  onMoveRoom,
  onTriggerAlert,
  onEditVisitor,
  onCancelCheckin,
  onCheckout,
  onQuickExit,
}: KidsCheckinCardProps) {
  const activeAlert =
    checkin.activeAlert &&
    (checkin.activeAlert.status === KidsAlertStatus.PENDING ||
      checkin.activeAlert.status === KidsAlertStatus.DISPLAYED)
      ? checkin.activeAlert
      : null;

  const hasCare = Boolean(
    checkin.care.allergies || checkin.care.medicalNotes || checkin.care.specialNeeds,
  );
  const checkinNote = checkin.checkinNotes?.trim() || null;
  const internalNote = checkin.internalNotes?.trim() || null;

  const showDisplayName = Boolean(
    checkin.childDisplayName &&
      checkin.childDisplayName.trim().toLowerCase() !== checkin.childFullName.trim().toLowerCase(),
  );
  const alertTime = activeAlert ? formatKidsTime(activeAlert.triggeredAt) : '';
  const alertReason = activeAlert?.reason ? KIDS_ALERT_REASON_LABELS[activeAlert.reason] : null;

  const currentRoomEval = evaluateKidsRoomAgeMatch({
    rooms,
    selectedRoomId: checkin.roomId,
    ageYears: checkin.childAgeYears,
    defaultRoomId: checkin.defaultRoomId,
  });
  const pendingMoveEval = pendingMoveTargetId
    ? evaluateKidsRoomAgeMatch({
        rooms: activeRooms,
        selectedRoomId: pendingMoveTargetId,
        ageYears: checkin.childAgeYears,
        defaultRoomId: checkin.defaultRoomId,
      })
    : null;
  const suggestedMoveRoom =
    pendingMoveEval?.ageSuggestedRoom && pendingMoveEval.ageSuggestedRoom.id !== checkin.roomId
      ? pendingMoveEval.ageSuggestedRoom
      : null;

  const cardBorderClass = activeAlert
    ? 'border-2 border-warning-border'
    : hasCare
      ? 'border-warning-border'
      : '';

  return (
    <Card className={cardBorderClass}>
      <CardContent className="flex flex-col gap-3 pt-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {checkin.pickupCode ? (
                <span className="inline-flex h-8 items-center rounded-md bg-primary px-2.5 text-sm font-bold tabular-nums text-primary-fg">
                  #{checkin.pickupCode}
                </span>
              ) : null}
              <h3 className="text-base font-semibold leading-snug text-ink">
                {checkin.childFullName}
              </h3>
              {currentRoomEval.isOutsideRoomRange ? (
                <Badge
                  variant="warning"
                  title={
                    currentRoomEval.selectedRoom
                      ? `${checkin.childAgeYears} anos em ${currentRoomEval.selectedRoom.name} (${currentRoomEval.selectedRoom.minAgeYears}–${currentRoomEval.selectedRoom.maxAgeYears} anos)`
                      : undefined
                  }
                >
                  Fora da faixa
                </Badge>
              ) : null}
              {checkin.childAffiliation === PersonAffiliation.VISITOR ? (
                <Badge variant="warning">Visitante</Badge>
              ) : null}
              {checkin.childAgeYears !== null ? (
                <Badge variant="secondary">{formatChildAgeLabel(checkin.childAgeYears)}</Badge>
              ) : null}
            </div>

            {showDisplayName ? (
              <p className="text-xs text-muted">Chamado(a) de {checkin.childDisplayName}</p>
            ) : null}
          </div>

          {activeRooms.length > 1 ? (
            <div className="inline-flex shrink-0 items-center gap-1.5">
              <span className="text-xs font-medium text-muted">Sala</span>
              <select
                aria-label={`Trocar sala de ${checkin.childFullName}`}
                value={pendingMoveTargetId ?? checkin.roomId}
                onChange={(e) => {
                  const nextRoomId = e.target.value;
                  if (nextRoomId === checkin.roomId) {
                    onPendingMoveChange(null);
                    return;
                  }
                  const moveEval = evaluateKidsRoomAgeMatch({
                    rooms: activeRooms,
                    selectedRoomId: nextRoomId,
                    ageYears: checkin.childAgeYears,
                    defaultRoomId: checkin.defaultRoomId,
                  });
                  if (moveEval.requiresConfirmation) {
                    onPendingMoveChange(nextRoomId);
                    return;
                  }
                  onPendingMoveChange(null);
                  onMoveRoom(checkin.id, nextRoomId);
                }}
                className="h-9 rounded-md border border-border bg-surface px-2.5 text-base font-medium text-ink md:h-8 md:px-2 md:text-xs"
              >
                {activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <Badge variant="outline">Sala: {checkin.roomName}</Badge>
          )}
        </div>

        {activeAlert ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning"
          >
            <div className="flex items-center gap-2 font-medium">
              <Monitor className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Chamando pais no telão
                {alertTime ? ` às ${alertTime}` : ''}
                {alertReason ? ` · ${alertReason}` : ''}
              </span>
            </div>
            <Badge variant={activeAlert.status === KidsAlertStatus.DISPLAYED ? 'primary' : 'warning'}>
              {KIDS_ALERT_STATUS_LABELS[activeAlert.status]}
            </Badge>
          </div>
        ) : null}

        {hasCare ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded bg-warning-bg px-2.5 py-1.5 text-xs text-warning">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {checkin.care.allergies ? `Alergia: ${checkin.care.allergies}. ` : ''}
              {checkin.care.medicalNotes ? `Médico: ${checkin.care.medicalNotes}. ` : ''}
              {checkin.care.specialNeeds ?? ''}
            </span>
          </div>
        ) : null}

        {checkinNote || internalNote ? (
          <div className="flex flex-col gap-1 rounded-md border border-border bg-surface-muted/50 px-3 py-2 text-xs text-ink">
            {checkinNote ? (
              <p>
                <strong className="font-semibold">Obs. de hoje:</strong> {checkinNote}
              </p>
            ) : null}
            {internalNote ? (
              <p className="text-muted">
                <strong className="font-semibold text-ink">Nota da equipe:</strong> {internalNote}
              </p>
            ) : null}
          </div>
        ) : null}

        {checkin.guardians.length > 0 ? (
          <div className="flex flex-col gap-1.5 rounded-lg border border-border/80 bg-surface-muted/30 px-3 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              {checkin.guardians.length === 1 ? 'Responsável' : 'Responsáveis'}
            </span>
            {checkin.guardians.map((g) => {
              const guardianLabel = g.displayName || g.fullName;
              const callUrl = buildGuardianCallUrl(g.phone);
              const whatsappUrl = buildGuardianWhatsAppUrl(g.phone);
              return (
                <div
                  key={g.linkId}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted"
                >
                  <span className="font-medium text-ink">{guardianLabel}</span>
                  {!g.canPickup ? <Badge variant="outline">Sem retirada</Badge> : null}
                  {g.phone ? <span className="tabular-nums text-muted">{g.phone}</span> : null}
                  {callUrl || whatsappUrl ? (
                    <div className="inline-flex flex-wrap items-center gap-1.5">
                      {callUrl ? (
                        <a
                          href={callUrl}
                          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
                          aria-label={`Ligar para ${g.fullName}`}
                        >
                          <Phone className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>Ligar</span>
                        </a>
                      ) : null}
                      {whatsappUrl ? (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-success-border bg-success-bg px-2.5 py-1 text-xs font-medium text-success transition-colors hover:bg-success-border/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
                          aria-label={`WhatsApp de ${g.fullName}`}
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
            Nenhum responsável vinculado a esta criança.
          </div>
        )}

        {pendingMoveEval?.selectedRoom && checkin.childAgeYears !== null ? (
          <RoomAgeMismatchNotice
            childName={checkin.childDisplayName || checkin.childFullName}
            ageYears={checkin.childAgeYears}
            selectedRoom={pendingMoveEval.selectedRoom}
            suggestedRoom={suggestedMoveRoom}
            confirmLabel={`Mover para ${pendingMoveEval.selectedRoom.name} mesmo assim`}
            isPending={isMovingRoom}
            onUseSuggestedRoom={
              suggestedMoveRoom
                ? () => {
                    onPendingMoveChange(null);
                    onMoveRoom(checkin.id, suggestedMoveRoom.id);
                  }
                : undefined
            }
            onConfirmOverride={() => {
              const targetId = pendingMoveEval.selectedRoom!.id;
              onPendingMoveChange(null);
              onMoveRoom(checkin.id, targetId);
            }}
            onCancel={() => onPendingMoveChange(null)}
          />
        ) : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
          {checkin.checkinMode === KidsRoomCheckinMode.ATTENDANCE ? (
            <Button
              size="sm"
              disabled={isCheckoutPending}
              onClick={() => onQuickExit(checkin)}
            >
              Registrar saída
            </Button>
          ) : (
            <Button size="sm" onClick={() => onCheckout(checkin)}>
              Registrar retirada
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            title="Enviar aviso para o telão da igreja"
            onClick={() => onTriggerAlert(checkin)}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Chamar pais no telão</span>
          </Button>
          {checkin.childAffiliation === PersonAffiliation.VISITOR ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onEditVisitor(checkin)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Editar visitante</span>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="text-danger hover:bg-danger-bg hover:text-danger sm:ml-auto"
            onClick={() => onCancelCheckin(checkin)}
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancelar check-in</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
