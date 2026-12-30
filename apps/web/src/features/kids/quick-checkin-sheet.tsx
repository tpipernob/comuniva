import {
  APP_BRAND,
  GuardianRelationship,
  KidsRoomCheckinMode,
  PersonAffiliation,
  PersonGender,
  QuickVisitorCheckinSchema,
  buildWhatsAppShareUrl,
  evaluateKidsRoomAgeMatch,
  formatCheckinReceiptForWhatsApp,
  suggestKidsRoomForAge,
  type KidsCheckinDto,
  type KidsChildSearchItemDto,
  type KidsRoomDto,
} from '@comuniva/shared';
import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { GUARDIAN_RELATIONSHIP_LABELS } from '@/features/people/people-helpers';
import { getKidsErrorMessage } from './kids-helpers';
import {
  useBatchCreateKidsCheckinsMutation,
  useCreateKidsCheckinMutation,
  useKidsChildrenSearchQuery,
  useQuickVisitorCheckinMutation,
} from './kids-hooks';
import { RoomAgeMismatchNotice } from './room-age-mismatch-notice';

export type QuickCheckinMode = 'batch' | 'registered' | 'visitor';

function parseAgeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 0 || num > 18) {
    return null;
  }
  return num;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface QuickCheckinSheetProps {
  isOpen: boolean;
  sessionId: string | null;
  sessionTitle: string;
  rooms: KidsRoomDto[];
  initialMode?: QuickCheckinMode;
  initialRoomId?: string | null;
  onClose: () => void;
  onCompleted?: (message: string) => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50';

export function PickupReceiptContent({
  checkin,
  sessionTitle,
  onDone,
}: {
  checkin: KidsCheckinDto;
  sessionTitle: string;
  onDone: () => void;
}) {
  const { church } = useAuth();
  const [copied, setCopied] = useState(false);
  const pickupCode = checkin.pickupCode ?? '';

  const message = formatCheckinReceiptForWhatsApp({
    churchName: church?.name ?? APP_BRAND.name,
    sessionTitle,
    childName: checkin.childDisplayName || checkin.childFullName,
    roomName: checkin.roomName,
    pickupCode,
  });

  const primaryPhone =
    checkin.guardians.find((g) => g.isPrimary && g.phone)?.phone ??
    checkin.guardians.find((g) => g.phone)?.phone ??
    null;
  const waUrl = buildWhatsAppShareUrl(primaryPhone, message);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure in unsupported contexts.
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center">
      <div className="rounded-xl border-2 border-primary bg-success-bg px-8 py-4">
        <p className="text-xs font-medium uppercase tracking-wider text-success">
          Código para retirada
        </p>
        <p className="mt-1 text-5xl font-bold tracking-tight text-ink">#{pickupCode}</p>
      </div>

      <div className="space-y-1">
        <p className="text-base font-semibold text-ink">{checkin.childFullName}</p>
        <p className="text-sm text-muted">Sala: {checkin.roomName}</p>
      </div>

      <div className="flex w-full flex-col gap-2 pt-1 sm:flex-row sm:justify-center">
        {waUrl ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:opacity-90"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>Enviar no WhatsApp</span>
          </a>
        ) : null}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void handleCopy();
          }}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span>{copied ? 'Copiado!' : 'Copiar mensagem'}</span>
        </Button>
      </div>

      <Button type="button" variant="ghost" onClick={onDone} className="mt-1">
        Concluir
      </Button>
    </div>
  );
}

function isChildExpectedInRoom(child: KidsChildSearchItemDto, roomId: string): boolean {
  if (child.defaultRoomId) {
    return child.defaultRoomId === roomId;
  }
  return child.suggestedRoomId === roomId;
}

function InnerQuickCheckin({
  sessionId,
  sessionTitle,
  rooms,
  initialMode,
  initialRoomId,
  onClose,
  onCompleted,
}: Omit<QuickCheckinSheetProps, 'isOpen' | 'sessionId'> & { sessionId: string }) {
  const activeRooms = rooms.filter((r) => r.isActive);
  const attendanceRooms = activeRooms.filter(
    (r) => r.checkinMode === KidsRoomCheckinMode.ATTENDANCE,
  );
  const defaultBatchRoomId =
    initialRoomId && attendanceRooms.some((r) => r.id === initialRoomId)
      ? initialRoomId
      : (attendanceRooms[0]?.id ?? '');
  const resolvedInitialMode: QuickCheckinMode =
    initialMode === 'batch' && attendanceRooms.length > 0
      ? 'batch'
      : initialMode && initialMode !== 'batch'
        ? initialMode
        : attendanceRooms.length > 0 && defaultBatchRoomId === initialRoomId
          ? 'batch'
          : 'registered';

  const [mode, setMode] = useState<QuickCheckinMode>(resolvedInitialMode);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedRooms, setSelectedRooms] = useState<Record<string, string>>({});
  const [pendingRegisteredMismatch, setPendingRegisteredMismatch] = useState<{
    childPersonId: string;
    roomId: string;
  } | null>(null);
  const [receipt, setReceipt] = useState<KidsCheckinDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Batch (Chamada) fields
  const [batchRoomId, setBatchRoomId] = useState(defaultBatchRoomId);
  const [batchSearch, setBatchSearch] = useState('');
  const [showOtherChildren, setShowOtherChildren] = useState(false);
  const [selectedBatchChildIds, setSelectedBatchChildIds] = useState<string[]>([]);
  const [pendingBatchMismatchChildren, setPendingBatchMismatchChildren] = useState<
    KidsChildSearchItemDto[]
  >([]);

  // Visitor fields
  const [childFullName, setChildFullName] = useState('');
  const [childApproximateAgeYears, setChildApproximateAgeYears] = useState('');
  const [childGender, setChildGender] = useState<'' | PersonGender>('');
  const [allergies, setAllergies] = useState('');
  const [guardianFullName, setGuardianFullName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState<GuardianRelationship>(
    GuardianRelationship.PARENT,
  );
  const [visitorRoomId, setVisitorRoomId] = useState(initialRoomId ?? '');
  const [visitorRoomTouchedManually, setVisitorRoomTouchedManually] = useState(
    Boolean(initialRoomId),
  );
  const [pendingVisitorMismatch, setPendingVisitorMismatch] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const registeredSearchQuery = useKidsChildrenSearchQuery(
    { search: debouncedSearch || undefined, sessionId },
    mode === 'registered' && !receipt,
  );
  const batchSearchQuery = useKidsChildrenSearchQuery({ sessionId }, mode === 'batch' && !receipt);
  const checkinMutation = useCreateKidsCheckinMutation();
  const batchCheckinMutation = useBatchCreateKidsCheckinsMutation();
  const visitorMutation = useQuickVisitorCheckinMutation();

  const selectedBatchRoom = attendanceRooms.find((r) => r.id === batchRoomId) ?? null;

  const { visibleBatchChildren, hiddenMatchesCount } = useMemo(() => {
    const all = [...(batchSearchQuery.data?.data ?? [])].sort((a, b) =>
      (a.displayName || a.fullName).localeCompare(b.displayName || b.fullName, 'pt-BR'),
    );
    if (!batchRoomId) {
      return { visibleBatchChildren: [], hiddenMatchesCount: 0 };
    }

    const normTerm = normalizeSearchText(batchSearch);
    const digitsTerm = batchSearch.replace(/\D/g, '');
    const matchesSearch = (child: KidsChildSearchItemDto) => {
      if (!normTerm && !digitsTerm) return true;
      const childMatch =
        normTerm.length > 0 &&
        (normalizeSearchText(child.fullName).includes(normTerm) ||
          (child.displayName ? normalizeSearchText(child.displayName).includes(normTerm) : false));
      const guardianMatch = child.guardians.some((g) => {
        const nameHit =
          normTerm.length > 0 &&
          (normalizeSearchText(g.fullName).includes(normTerm) ||
            (g.displayName ? normalizeSearchText(g.displayName).includes(normTerm) : false));
        const phoneHit =
          digitsTerm.length >= 3 && g.phone
            ? g.phone.replace(/\D/g, '').includes(digitsTerm)
            : false;
        return nameHit || phoneHit;
      });
      return childMatch || guardianMatch;
    };

    const matching = all.filter(matchesSearch);
    if (showOtherChildren) {
      return { visibleBatchChildren: matching, hiddenMatchesCount: 0 };
    }
    const expected = matching.filter((child) => isChildExpectedInRoom(child, batchRoomId));
    return {
      visibleBatchChildren: expected,
      hiddenMatchesCount: matching.length - expected.length,
    };
  }, [batchSearchQuery.data?.data, batchRoomId, batchSearch, showOtherChildren]);

  const selectableVisibleIds = useMemo(
    () =>
      visibleBatchChildren
        .filter((child) => !child.isCheckedInActiveSession)
        .map((child) => child.childPersonId),
    [visibleBatchChildren],
  );

  const selectedVisitorRoom = activeRooms.find((r) => r.id === visitorRoomId) ?? null;
  const isVisitorAttendanceRoom =
    selectedVisitorRoom?.checkinMode === KidsRoomCheckinMode.ATTENDANCE;

  const parsedVisitorAge = parseAgeInput(childApproximateAgeYears);
  const visitorAgeEval = evaluateKidsRoomAgeMatch({
    rooms: activeRooms,
    selectedRoomId: visitorRoomId || null,
    ageYears: parsedVisitorAge,
  });

  if (receipt) {
    return <PickupReceiptContent checkin={receipt} sessionTitle={sessionTitle} onDone={onClose} />;
  }

  function finishWithoutReceipt(message: string) {
    if (onCompleted) {
      onCompleted(message);
    } else {
      onClose();
    }
  }

  async function executeRegisteredCheckin(childPersonId: string, roomId: string) {
    setErrorMessage(null);
    setPendingRegisteredMismatch(null);
    try {
      const result = await checkinMutation.mutateAsync({
        sessionId,
        input: { childPersonId, roomId },
      });
      if (result.pickupCode === null) {
        finishWithoutReceipt(
          `Presença registrada para ${result.childFullName} (${result.roomName}).`,
        );
        return;
      }
      setReceipt(result);
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível realizar o check-in.'));
    }
  }

  async function executeBatchCheckin() {
    setErrorMessage(null);
    setPendingBatchMismatchChildren([]);
    if (!batchRoomId) {
      setErrorMessage('Selecione uma sala em modo Chamada.');
      return;
    }
    if (selectedBatchChildIds.length === 0) {
      setErrorMessage('Selecione ao menos uma criança.');
      return;
    }

    try {
      const result = await batchCheckinMutation.mutateAsync({
        sessionId,
        input: {
          roomId: batchRoomId,
          childPersonIds: selectedBatchChildIds,
        },
      });
      const roomName = selectedBatchRoom?.name ?? 'sala';
      const createdCount = result.created.length;
      const skippedCount = result.skippedAlreadyCheckedInIds.length;
      const message =
        skippedCount > 0
          ? `Presença confirmada para ${createdCount} criança(s) em ${roomName} (${skippedCount} já estava(m) presente(s)).`
          : `Presença confirmada para ${createdCount} criança(s) em ${roomName}.`;
      finishWithoutReceipt(message);
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível confirmar a chamada.'));
    }
  }

  function handleBatchConfirmClick() {
    setErrorMessage(null);
    if (!batchRoomId) {
      setErrorMessage('Selecione uma sala em modo Chamada.');
      return;
    }
    if (selectedBatchChildIds.length === 0) {
      setErrorMessage('Selecione ao menos uma criança.');
      return;
    }

    const allChildren = batchSearchQuery.data?.data ?? [];
    const byId = new Map(allChildren.map((c) => [c.childPersonId, c]));
    const mismatched = selectedBatchChildIds
      .map((id) => byId.get(id))
      .filter((child): child is KidsChildSearchItemDto => {
        if (!child) return false;
        return evaluateKidsRoomAgeMatch({
          rooms: activeRooms,
          selectedRoomId: batchRoomId,
          ageYears: child.ageYears,
          defaultRoomId: child.defaultRoomId,
        }).requiresConfirmation;
      });

    if (mismatched.length > 0) {
      setPendingBatchMismatchChildren(mismatched);
      return;
    }

    void executeBatchCheckin();
  }

  async function executeVisitorCheckin(targetRoomId: string) {
    setErrorMessage(null);

    if (parsedVisitorAge === null) {
      setErrorMessage('Informe a idade aproximada da criança.');
      return;
    }

    if (!targetRoomId) {
      setErrorMessage('Selecione uma sala para realizar o check-in.');
      return;
    }

    const targetRoom = activeRooms.find((r) => r.id === targetRoomId) ?? null;
    const isTargetAttendance = targetRoom?.checkinMode === KidsRoomCheckinMode.ATTENDANCE;

    if (!isTargetAttendance && guardianFullName.trim().length === 0) {
      setErrorMessage('Informe o nome do responsável para salas com código de retirada.');
      return;
    }

    const parsed = QuickVisitorCheckinSchema.safeParse({
      childFullName,
      childApproximateAgeYears: parsedVisitorAge,
      childGender: childGender || null,
      affiliation: PersonAffiliation.VISITOR,
      allergies,
      guardianFullName: guardianFullName.trim() || null,
      guardianPhone,
      guardianRelationship,
      roomId: targetRoomId,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do visitante.');
      return;
    }

    try {
      const result = await visitorMutation.mutateAsync({ sessionId, input: parsed.data });
      if (result.pickupCode === null) {
        finishWithoutReceipt(
          `Visitante ${result.childFullName} registrado(a) em ${result.roomName}.`,
        );
        return;
      }
      setReceipt(result);
    } catch (error) {
      setErrorMessage(
        getKidsErrorMessage(error, 'Não foi possível realizar o check-in do visitante.'),
      );
    }
  }

  async function handleVisitorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (parsedVisitorAge === null) {
      setErrorMessage('Informe a idade aproximada da criança.');
      return;
    }

    if (!visitorRoomId) {
      setErrorMessage('Selecione uma sala para realizar o check-in.');
      return;
    }

    if (!isVisitorAttendanceRoom && guardianFullName.trim().length === 0) {
      setErrorMessage('Informe o nome do responsável para salas com código de retirada.');
      return;
    }

    const parsed = QuickVisitorCheckinSchema.safeParse({
      childFullName,
      childApproximateAgeYears: parsedVisitorAge,
      childGender: childGender || null,
      affiliation: PersonAffiliation.VISITOR,
      allergies,
      guardianFullName: guardianFullName.trim() || null,
      guardianPhone,
      guardianRelationship,
      roomId: visitorRoomId,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do visitante.');
      return;
    }

    if (visitorAgeEval.requiresConfirmation) {
      setPendingVisitorMismatch(true);
      return;
    }

    await executeVisitorCheckin(visitorRoomId);
  }

  function toggleBatchChild(childPersonId: string) {
    setPendingBatchMismatchChildren([]);
    setSelectedBatchChildIds((prev) =>
      prev.includes(childPersonId)
        ? prev.filter((id) => id !== childPersonId)
        : [...prev, childPersonId],
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Tipo de check-in"
        className={`grid gap-2 ${attendanceRooms.length > 0 ? 'grid-cols-3' : 'grid-cols-2'}`}
      >
        {attendanceRooms.length > 0 ? (
          <button
            type="button"
            aria-pressed={mode === 'batch'}
            onClick={() => {
              setMode('batch');
              setErrorMessage(null);
              setPendingBatchMismatchChildren([]);
            }}
            className={`flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[13px] ${
              mode === 'batch'
                ? 'border-primary bg-primary text-primary-fg shadow-xs'
                : 'border-border bg-surface text-ink hover:border-primary/40 hover:bg-surface-muted'
            }`}
          >
            <ClipboardCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-normal">Chamada (em lote)</span>
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={mode === 'registered'}
          onClick={() => {
            setMode('registered');
            setErrorMessage(null);
          }}
          className={`flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[13px] ${
            mode === 'registered'
              ? 'border-primary bg-primary text-primary-fg shadow-xs'
              : 'border-border bg-surface text-ink hover:border-primary/40 hover:bg-surface-muted'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-normal">Cadastrados</span>
        </button>
        <button
          type="button"
          aria-pressed={mode === 'visitor'}
          onClick={() => {
            setMode('visitor');
            setErrorMessage(null);
          }}
          className={`flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[13px] ${
            mode === 'visitor'
              ? 'border-primary bg-primary text-primary-fg shadow-xs'
              : 'border-border bg-surface text-ink hover:border-primary/40 hover:bg-surface-muted'
          }`}
        >
          <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-normal">Visitante expresso</span>
        </button>
      </div>

      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      {activeRooms.length === 0 ? (
        <Alert variant="warning">
          Cadastre ao menos uma sala ativa na aba Configuração antes de fazer check-in.
        </Alert>
      ) : null}

      {mode === 'batch' ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="batch-room" className="text-sm font-medium text-ink">
              Sala em modo Chamada
            </label>
            <select
              id="batch-room"
              value={batchRoomId}
              onChange={(e) => {
                setBatchRoomId(e.target.value);
                setSelectedBatchChildIds([]);
                setPendingBatchMismatchChildren([]);
              }}
              className={SELECT_CLASS}
            >
              {attendanceRooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} ({room.minAgeYears}–{room.maxAgeYears} anos)
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Buscar criança na chamada"
              value={batchSearch}
              onChange={(e) => setBatchSearch(e.target.value)}
              placeholder="Nome da criança, responsável ou telefone..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={selectableVisibleIds.length === 0}
                onClick={() => {
                  setPendingBatchMismatchChildren([]);
                  setSelectedBatchChildIds((prev) =>
                    Array.from(new Set([...prev, ...selectableVisibleIds])),
                  );
                }}
              >
                Selecionar todos
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={selectedBatchChildIds.length === 0}
                onClick={() => {
                  setPendingBatchMismatchChildren([]);
                  setSelectedBatchChildIds([]);
                }}
              >
                Limpar
              </Button>
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                checked={showOtherChildren}
                onChange={(e) => {
                  setShowOtherChildren(e.target.checked);
                  setPendingBatchMismatchChildren([]);
                }}
                className="h-3.5 w-3.5 accent-primary"
              />
              <span>Mostrar outras crianças</span>
            </label>
          </div>

          {batchSearchQuery.isPending ? (
            <p className="py-4 text-center text-sm text-muted">Carregando lista da chamada...</p>
          ) : null}

          {batchSearchQuery.isSuccess && visibleBatchChildren.length === 0 ? (
            <div className="space-y-2 py-4 text-center text-sm text-muted">
              <p>
                {showOtherChildren
                  ? 'Nenhuma criança encontrada.'
                  : 'Nenhuma criança prevista para esta sala.'}
              </p>
              {!showOtherChildren && hiddenMatchesCount > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowOtherChildren(true)}
                >
                  Mostrar outras crianças ({hiddenMatchesCount})
                </Button>
              ) : null}
            </div>
          ) : null}

          {batchSearchQuery.isSuccess && visibleBatchChildren.length > 0 ? (
            <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
              {visibleBatchChildren.map((child) => {
                const isSelected = selectedBatchChildIds.includes(child.childPersonId);
                const hasCare = Boolean(
                  child.care.allergies || child.care.medicalNotes || child.care.specialNeeds,
                );
                const ageEval = evaluateKidsRoomAgeMatch({
                  rooms: activeRooms,
                  selectedRoomId: batchRoomId || null,
                  ageYears: child.ageYears,
                  defaultRoomId: child.defaultRoomId,
                });

                return (
                  <label
                    key={child.childPersonId}
                    className={`flex items-start gap-2.5 rounded-md border p-3 text-sm ${
                      child.isCheckedInActiveSession
                        ? 'cursor-not-allowed border-border bg-surface-muted/40 opacity-70'
                        : isSelected
                          ? 'cursor-pointer border-primary bg-primary-soft/30'
                          : 'cursor-pointer border-border hover:bg-surface-muted/30'
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Marcar presença de ${child.fullName}`}
                      checked={isSelected}
                      disabled={child.isCheckedInActiveSession}
                      onChange={() => toggleBatchChild(child.childPersonId)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-ink">{child.fullName}</span>
                        {child.ageYears !== null ? (
                          <Badge variant="secondary">{child.ageYears} anos</Badge>
                        ) : null}
                        {child.affiliation === PersonAffiliation.VISITOR ? (
                          <Badge variant="warning">Visitante</Badge>
                        ) : null}
                        {hasCare ? <Badge variant="warning">Alergia / Cuidados</Badge> : null}
                        {child.isCheckedInActiveSession ? (
                          <Badge variant="primary">Já presente</Badge>
                        ) : null}
                        {ageEval.requiresConfirmation && !child.isCheckedInActiveSession ? (
                          <Badge variant="warning">Fora da faixa</Badge>
                        ) : null}
                      </div>
                      {child.guardians.length > 0 ? (
                        <p className="text-xs text-muted">
                          Resp.:{' '}
                          {child.guardians.map((g) => g.displayName || g.fullName).join(' · ')}
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}

              {!showOtherChildren && hiddenMatchesCount > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowOtherChildren(true)}
                >
                  Mostrar outras crianças ({hiddenMatchesCount})
                </Button>
              ) : null}
            </div>
          ) : null}

          {pendingBatchMismatchChildren.length > 0 && selectedBatchRoom ? (
            <div className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-bg p-3 text-xs text-warning">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Algumas crianças estão fora da faixa de {selectedBatchRoom.name} (
                    {selectedBatchRoom.minAgeYears}–{selectedBatchRoom.maxAgeYears} anos):
                  </p>
                  <ul className="list-inside list-disc space-y-0.5 text-ink">
                    {pendingBatchMismatchChildren.map((child) => (
                      <li key={child.childPersonId}>
                        {child.displayName || child.fullName}
                        {child.ageYears !== null ? ` (${child.ageYears} anos)` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPendingBatchMismatchChildren([])}
                  disabled={batchCheckinMutation.isPending}
                >
                  Revisar seleção
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={batchCheckinMutation.isPending}
                  onClick={() => {
                    void executeBatchCheckin();
                  }}
                >
                  {batchCheckinMutation.isPending
                    ? 'Confirmando...'
                    : `Confirmar mesmo assim (${selectedBatchChildIds.length})`}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={batchCheckinMutation.isPending || selectedBatchChildIds.length === 0}
              onClick={handleBatchConfirmClick}
            >
              {batchCheckinMutation.isPending
                ? 'Confirmando...'
                : `Confirmar presença (${selectedBatchChildIds.length})`}
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'registered' ? (
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Buscar criança ou responsável"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome da criança, responsável ou telefone..."
              className="pl-9"
            />
          </div>

          {registeredSearchQuery.isPending ? (
            <p className="py-4 text-center text-sm text-muted">Buscando crianças...</p>
          ) : null}

          {registeredSearchQuery.isSuccess && registeredSearchQuery.data.data.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">
              Nenhuma criança encontrada. Use a aba Visitante expresso para cadastrar na hora.
            </p>
          ) : null}

          {registeredSearchQuery.isSuccess ? (
            <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
              {registeredSearchQuery.data.data.map((child) => {
                const chosenRoomId =
                  selectedRooms[child.childPersonId] ?? child.suggestedRoomId ?? '';
                const hasCare = Boolean(
                  child.care.allergies || child.care.medicalNotes || child.care.specialNeeds,
                );
                const childRoomEval = evaluateKidsRoomAgeMatch({
                  rooms: activeRooms,
                  selectedRoomId: chosenRoomId || null,
                  ageYears: child.ageYears,
                  defaultRoomId: child.defaultRoomId,
                });
                const isShowingMismatch =
                  pendingRegisteredMismatch?.childPersonId === child.childPersonId &&
                  childRoomEval.selectedRoom !== null &&
                  child.ageYears !== null;
                const isDefaultSelected = Boolean(
                  child.defaultRoomId && chosenRoomId === child.defaultRoomId,
                );
                const isSuggestedSelected = Boolean(
                  !selectedRooms[child.childPersonId] &&
                  child.suggestedRoomId &&
                  chosenRoomId === child.suggestedRoomId &&
                  !isDefaultSelected,
                );

                return (
                  <div
                    key={child.childPersonId}
                    className="flex flex-col gap-2 rounded-md border border-border p-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-ink">{child.fullName}</p>
                      {child.ageYears !== null ? (
                        <Badge variant="secondary">{child.ageYears} anos</Badge>
                      ) : null}
                      {child.affiliation === PersonAffiliation.VISITOR ? (
                        <Badge variant="warning">Visitante</Badge>
                      ) : null}
                      {hasCare ? <Badge variant="warning">Alergia / Cuidados</Badge> : null}
                      {child.isCheckedInActiveSession ? (
                        <Badge variant="primary">Já presente</Badge>
                      ) : null}
                    </div>

                    {child.guardians.length > 0 ? (
                      <p className="text-xs text-muted">
                        Resp.:{' '}
                        {child.guardians
                          .map(
                            (g) =>
                              `${g.displayName || g.fullName}${g.phone ? ` (${g.phone})` : ''}`,
                          )
                          .join(' · ')}
                      </p>
                    ) : null}

                    {!child.isCheckedInActiveSession ? (
                      <div className="flex flex-col gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Sala para ${child.fullName}`}
                            value={chosenRoomId}
                            onChange={(e) => {
                              const nextRoomId = e.target.value;
                              setSelectedRooms((prev) => ({
                                ...prev,
                                [child.childPersonId]: nextRoomId,
                              }));
                              if (
                                pendingRegisteredMismatch?.childPersonId === child.childPersonId
                              ) {
                                setPendingRegisteredMismatch(null);
                              }
                            }}
                            className="h-9 flex-1 rounded-md border border-border bg-surface px-2.5 text-sm text-ink"
                          >
                            <option value="">Selecione a sala...</option>
                            {activeRooms.map((room) => (
                              <option key={room.id} value={room.id}>
                                {room.name} ({room.minAgeYears}–{room.maxAgeYears})
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            disabled={checkinMutation.isPending || activeRooms.length === 0}
                            onClick={() => {
                              setErrorMessage(null);
                              if (!chosenRoomId) {
                                setErrorMessage(
                                  'Selecione uma sala ativa para realizar o check-in.',
                                );
                                return;
                              }
                              if (childRoomEval.requiresConfirmation) {
                                setPendingRegisteredMismatch({
                                  childPersonId: child.childPersonId,
                                  roomId: chosenRoomId,
                                });
                                return;
                              }
                              void executeRegisteredCheckin(child.childPersonId, chosenRoomId);
                            }}
                          >
                            Confirmar
                          </Button>
                        </div>

                        {isDefaultSelected ? (
                          <p className="text-xs text-muted">Sala padrão definida pela equipe.</p>
                        ) : isSuggestedSelected ? (
                          <p className="text-xs text-success">Sugerida pela idade.</p>
                        ) : childRoomEval.requiresConfirmation &&
                          !isShowingMismatch &&
                          childRoomEval.selectedRoom ? (
                          <p className="text-xs text-warning">
                            Fora da faixa de {childRoomEval.selectedRoom.name} (
                            {childRoomEval.selectedRoom.minAgeYears}–
                            {childRoomEval.selectedRoom.maxAgeYears} anos)
                            {childRoomEval.ageSuggestedRoom
                              ? ` · Sugerida: ${childRoomEval.ageSuggestedRoom.name}`
                              : ''}
                            .
                          </p>
                        ) : null}

                        {isShowingMismatch &&
                        childRoomEval.selectedRoom &&
                        child.ageYears !== null ? (
                          <RoomAgeMismatchNotice
                            childName={child.displayName || child.fullName}
                            ageYears={child.ageYears}
                            selectedRoom={childRoomEval.selectedRoom}
                            suggestedRoom={childRoomEval.ageSuggestedRoom}
                            confirmLabel={`Manter ${childRoomEval.selectedRoom.name} mesmo assim`}
                            isPending={checkinMutation.isPending}
                            onUseSuggestedRoom={
                              childRoomEval.ageSuggestedRoom
                                ? () => {
                                    const suggestedId = childRoomEval.ageSuggestedRoom!.id;
                                    setSelectedRooms((prev) => ({
                                      ...prev,
                                      [child.childPersonId]: suggestedId,
                                    }));
                                    void executeRegisteredCheckin(child.childPersonId, suggestedId);
                                  }
                                : undefined
                            }
                            onConfirmOverride={() => {
                              void executeRegisteredCheckin(child.childPersonId, chosenRoomId);
                            }}
                            onCancel={() => setPendingRegisteredMismatch(null)}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'visitor' ? (
        <form
          onSubmit={(e) => {
            void handleVisitorSubmit(e);
          }}
          className="flex flex-col gap-3"
          noValidate
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="vis-child-name" className="text-sm font-medium text-ink">
              Nome da criança
            </label>
            <Input
              id="vis-child-name"
              value={childFullName}
              onChange={(e) => setChildFullName(e.target.value)}
              placeholder="Ex.: Sofia Costa"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="vis-age" className="text-sm font-medium text-ink">
                Idade aprox. (anos)
              </label>
              <Input
                id="vis-age"
                type="number"
                min={0}
                max={18}
                value={childApproximateAgeYears}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setChildApproximateAgeYears(nextValue);
                  setPendingVisitorMismatch(false);
                  if (!visitorRoomTouchedManually) {
                    const nextAge = parseAgeInput(nextValue);
                    setVisitorRoomId(
                      nextAge !== null ? (suggestKidsRoomForAge(activeRooms, nextAge) ?? '') : '',
                    );
                  }
                }}
                placeholder="Ex.: 4"
                required
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="vis-gender" className="text-sm font-medium text-ink">
                Gênero
              </label>
              <select
                id="vis-gender"
                value={childGender}
                onChange={(e) => setChildGender(e.target.value as '' | PersonGender)}
                className={SELECT_CLASS}
              >
                <option value="">Não informado</option>
                <option value={PersonGender.MALE}>Masculino</option>
                <option value={PersonGender.FEMALE}>Feminino</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="vis-allergies" className="text-sm font-medium text-ink">
              Alergias / cuidados (opcional)
            </label>
            <Input
              id="vis-allergies"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="Ex.: Lactose, amendoim"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="vis-guardian-name" className="text-sm font-medium text-ink">
                {isVisitorAttendanceRoom ? 'Nome do responsável (opcional)' : 'Nome do responsável'}
              </label>
              <Input
                id="vis-guardian-name"
                value={guardianFullName}
                onChange={(e) => setGuardianFullName(e.target.value)}
                placeholder="Ex.: Fernanda Costa"
                required={!isVisitorAttendanceRoom}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="vis-guardian-phone" className="text-sm font-medium text-ink">
                WhatsApp / Telefone
              </label>
              <Input
                id="vis-guardian-phone"
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="(11) 99999-0000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="vis-rel" className="text-sm font-medium text-ink">
                Parentesco
              </label>
              <select
                id="vis-rel"
                value={guardianRelationship}
                onChange={(e) => setGuardianRelationship(e.target.value as GuardianRelationship)}
                className={SELECT_CLASS}
              >
                {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="vis-room" className="text-sm font-medium text-ink">
                Sala
              </label>
              <select
                id="vis-room"
                value={visitorRoomId}
                onChange={(e) => {
                  const nextRoomId = e.target.value;
                  setVisitorRoomId(nextRoomId);
                  setVisitorRoomTouchedManually(nextRoomId !== '');
                  setPendingVisitorMismatch(false);
                }}
                className={SELECT_CLASS}
              >
                <option value="">
                  {parsedVisitorAge !== null && !visitorAgeEval.ageSuggestedRoom
                    ? 'Nenhuma sala para esta idade — selecione...'
                    : 'Selecione a sala (ou informe a idade)'}
                </option>
                {activeRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({room.minAgeYears}–{room.maxAgeYears})
                  </option>
                ))}
              </select>
              {parsedVisitorAge !== null &&
              visitorAgeEval.ageSuggestedRoom &&
              visitorRoomId === visitorAgeEval.ageSuggestedRoom.id &&
              !visitorRoomTouchedManually ? (
                <p className="text-xs text-success">Sugerida automaticamente pela idade.</p>
              ) : parsedVisitorAge !== null &&
                !visitorAgeEval.ageSuggestedRoom &&
                !visitorRoomId ? (
                <p className="text-xs text-warning">
                  Nenhuma sala ativa cobre esta idade. Selecione manualmente.
                </p>
              ) : visitorAgeEval.isOutsideRoomRange &&
                !pendingVisitorMismatch &&
                visitorAgeEval.selectedRoom ? (
                <p className="text-xs text-warning">
                  Fora da faixa de {visitorAgeEval.selectedRoom.name} (
                  {visitorAgeEval.selectedRoom.minAgeYears}–
                  {visitorAgeEval.selectedRoom.maxAgeYears} anos)
                  {visitorAgeEval.ageSuggestedRoom
                    ? ` · Sugerida: ${visitorAgeEval.ageSuggestedRoom.name}`
                    : ''}
                  .
                </p>
              ) : null}
            </div>
          </div>

          {pendingVisitorMismatch && visitorAgeEval.selectedRoom && parsedVisitorAge !== null ? (
            <RoomAgeMismatchNotice
              childName={childFullName}
              ageYears={parsedVisitorAge}
              selectedRoom={visitorAgeEval.selectedRoom}
              suggestedRoom={visitorAgeEval.ageSuggestedRoom}
              confirmLabel={`Manter ${visitorAgeEval.selectedRoom.name} mesmo assim`}
              isPending={visitorMutation.isPending}
              onUseSuggestedRoom={
                visitorAgeEval.ageSuggestedRoom
                  ? () => {
                      const suggestedId = visitorAgeEval.ageSuggestedRoom!.id;
                      setVisitorRoomId(suggestedId);
                      setVisitorRoomTouchedManually(false);
                      setPendingVisitorMismatch(false);
                      void executeVisitorCheckin(suggestedId);
                    }
                  : undefined
              }
              onConfirmOverride={() => {
                setPendingVisitorMismatch(false);
                void executeVisitorCheckin(visitorRoomId);
              }}
              onCancel={() => setPendingVisitorMismatch(false)}
            />
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={visitorMutation.isPending || activeRooms.length === 0}>
              {visitorMutation.isPending ? 'Registrando...' : 'Fazer check-in'}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function QuickCheckinSheet(props: QuickCheckinSheetProps) {
  useEffect(() => {
    if (!props.isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') props.onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props]);

  if (!props.isOpen || !props.sessionId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-checkin-title"
        className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="quick-checkin-title" className="text-base font-semibold text-ink">
            {props.initialMode === 'batch' ? 'Fazer chamada' : 'Novo Check-in'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar check-in"
            onClick={props.onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4">
          <InnerQuickCheckin
            key={`${props.sessionId}:${props.initialMode ?? 'default'}:${props.initialRoomId ?? 'none'}`}
            sessionId={props.sessionId}
            sessionTitle={props.sessionTitle}
            rooms={props.rooms}
            initialMode={props.initialMode}
            initialRoomId={props.initialRoomId}
            onClose={props.onClose}
            onCompleted={props.onCompleted}
          />
        </div>
      </div>
    </div>
  );
}
