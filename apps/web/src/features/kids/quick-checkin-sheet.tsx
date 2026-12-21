import {
  GuardianRelationship,
  PersonAffiliation,
  PersonGender,
  QuickVisitorCheckinSchema,
  buildWhatsAppShareUrl,
  formatCheckinReceiptForWhatsApp,
  type KidsCheckinDto,
  type KidsRoomDto,
} from '@comuniva/shared';
import { Check, Copy, ExternalLink, Search, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/features/auth/auth-context';
import { GUARDIAN_RELATIONSHIP_LABELS } from '@/features/people/people-helpers';
import { getKidsErrorMessage } from './kids-helpers';
import {
  useCreateKidsCheckinMutation,
  useKidsChildrenSearchQuery,
  useQuickVisitorCheckinMutation,
} from './kids-hooks';

export interface QuickCheckinSheetProps {
  isOpen: boolean;
  sessionId: string | null;
  sessionTitle: string;
  rooms: KidsRoomDto[];
  onClose: () => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50';

function ReceiptView({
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

  const message = formatCheckinReceiptForWhatsApp({
    churchName: church?.name ?? 'Comuniva',
    sessionTitle,
    childName: checkin.childDisplayName || checkin.childFullName,
    roomName: checkin.roomName,
    pickupCode: checkin.pickupCode,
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
        <p className="mt-1 text-5xl font-bold tracking-tight text-ink">#{checkin.pickupCode}</p>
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

function InnerQuickCheckin({
  sessionId,
  sessionTitle,
  rooms,
  onClose,
}: Omit<QuickCheckinSheetProps, 'isOpen' | 'sessionId'> & { sessionId: string }) {
  const activeRooms = rooms.filter((r) => r.isActive);
  const [mode, setMode] = useState<'registered' | 'visitor'>('registered');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedRooms, setSelectedRooms] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<KidsCheckinDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
  const [visitorRoomId, setVisitorRoomId] = useState(activeRooms[0]?.id ?? '');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const searchQuery = useKidsChildrenSearchQuery(
    { search: debouncedSearch || undefined, sessionId },
    mode === 'registered' && !receipt,
  );
  const checkinMutation = useCreateKidsCheckinMutation();
  const visitorMutation = useQuickVisitorCheckinMutation();

  if (receipt) {
    return <ReceiptView checkin={receipt} sessionTitle={sessionTitle} onDone={onClose} />;
  }

  async function handleRegisteredCheckin(childPersonId: string, fallbackRoomId: string | null) {
    setErrorMessage(null);
    const roomId = selectedRooms[childPersonId] ?? fallbackRoomId ?? activeRooms[0]?.id;
    if (!roomId) {
      setErrorMessage('Selecione uma sala ativa para realizar o check-in.');
      return;
    }

    try {
      const result = await checkinMutation.mutateAsync({
        sessionId,
        input: { childPersonId, roomId },
      });
      setReceipt(result);
    } catch (error) {
      setErrorMessage(getKidsErrorMessage(error, 'Não foi possível realizar o check-in.'));
    }
  }

  async function handleVisitorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = QuickVisitorCheckinSchema.safeParse({
      childFullName,
      childApproximateAgeYears: childApproximateAgeYears.trim()
        ? Number(childApproximateAgeYears)
        : null,
      childGender: childGender || null,
      affiliation: PersonAffiliation.VISITOR,
      allergies,
      guardianFullName,
      guardianPhone,
      guardianRelationship,
      roomId: visitorRoomId,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Verifique os dados do visitante.');
      return;
    }

    try {
      const result = await visitorMutation.mutateAsync({ sessionId, input: parsed.data });
      setReceipt(result);
    } catch (error) {
      setErrorMessage(
        getKidsErrorMessage(error, 'Não foi possível realizar o check-in do visitante.'),
      );
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-surface-muted/40 p-1">
        <Button
          type="button"
          size="sm"
          variant={mode === 'registered' ? 'primary' : 'ghost'}
          onClick={() => {
            setMode('registered');
            setErrorMessage(null);
          }}
        >
          Cadastrados
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === 'visitor' ? 'primary' : 'ghost'}
          onClick={() => {
            setMode('visitor');
            setErrorMessage(null);
          }}
        >
          Visitante expresso
        </Button>
      </div>

      {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

      {activeRooms.length === 0 ? (
        <Alert variant="warning">
          Cadastre ao menos uma sala ativa na aba Configuração antes de fazer check-in.
        </Alert>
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

          {searchQuery.isPending ? (
            <p className="py-4 text-center text-sm text-muted">Buscando crianças...</p>
          ) : null}

          {searchQuery.isSuccess && searchQuery.data.data.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">
              Nenhuma criança encontrada. Use a aba Visitante expresso para cadastrar na hora.
            </p>
          ) : null}

          {searchQuery.isSuccess ? (
            <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
              {searchQuery.data.data.map((child) => {
                const chosenRoomId =
                  selectedRooms[child.childPersonId] ??
                  child.suggestedRoomId ??
                  activeRooms[0]?.id ??
                  '';
                const hasCare = Boolean(
                  child.care.allergies || child.care.medicalNotes || child.care.specialNeeds,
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
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          aria-label={`Sala para ${child.fullName}`}
                          value={chosenRoomId}
                          onChange={(e) =>
                            setSelectedRooms((prev) => ({
                              ...prev,
                              [child.childPersonId]: e.target.value,
                            }))
                          }
                          className="h-9 flex-1 rounded-md border border-border bg-surface px-2.5 text-sm text-ink"
                        >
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
                            void handleRegisteredCheckin(
                              child.childPersonId,
                              child.suggestedRoomId,
                            );
                          }}
                        >
                          Confirmar
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : (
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
                onChange={(e) => setChildApproximateAgeYears(e.target.value)}
                placeholder="Ex.: 4"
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
                Nome do responsável
              </label>
              <Input
                id="vis-guardian-name"
                value={guardianFullName}
                onChange={(e) => setGuardianFullName(e.target.value)}
                placeholder="Ex.: Fernanda Costa"
                required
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
                onChange={(e) => setVisitorRoomId(e.target.value)}
                className={SELECT_CLASS}
              >
                {activeRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({room.minAgeYears}–{room.maxAgeYears})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={visitorMutation.isPending || activeRooms.length === 0}>
              {visitorMutation.isPending ? 'Registrando...' : 'Fazer check-in'}
            </Button>
          </div>
        </form>
      )}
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
            Novo Check-in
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
            key={props.sessionId}
            sessionId={props.sessionId}
            sessionTitle={props.sessionTitle}
            rooms={props.rooms}
            onClose={props.onClose}
          />
        </div>
      </div>
    </div>
  );
}
