import {
  FamilyInvitationKind,
  FamilyMemberRole,
  GuardianRelationship,
  buildDefaultFamilyName,
  normalizeFamilyInviteCode,
  type MyChildCareItemDto,
  type MyDependentDto,
} from '@comuniva/shared';
import {
  AlertTriangle,
  Cake,
  Check,
  Copy,
  Home,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  ShieldPlus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FamilyInviteSheet, type FamilyInviteSheetMode } from './family-invite-sheet';
import {
  formatAgeLabel,
  formatBirthDatePtBr,
  formatFamilyMemberRoleLabel,
  formatRelationshipLabel,
  getPeopleErrorMessage,
} from './people-helpers';
import {
  useAcceptFamilyInvitationByCodeMutation,
  useAcceptFamilyInvitationByIdMutation,
  useApproveMyDependentLinkRequestMutation,
  useCancelFamilyInvitationMutation,
  useCancelMyDependentLinkRequestMutation,
  useCreateMyFamilyMutation,
  useDeclineFamilyInvitationMutation,
  useLeaveMyFamilyMutation,
  useMyFamilyHubQuery,
  usePreviewFamilyInvitationByCodeQuery,
  useRejectMyDependentLinkRequestMutation,
  useRevokeMyDependentExternalGuardianMutation,
  useUpdateMyFamilyMutation,
} from './people-hooks';

export interface MyFamilySectionProps {
  personFullName: string;
  dependents: MyDependentDto[];
  dependentsLoading: boolean;
  dependentsError: unknown;
  careByChildId: Map<string, MyChildCareItemDto>;
  initialInviteCode: string | null;
  onClearInitialInviteCode: () => void;
  onAddDependent: () => void;
  onEditDependent: (dep: MyDependentDto) => void;
  onEditCare: (dep: MyDependentDto) => void;
  openCodeFormSignal?: number;
  feedback: string | null;
  onFeedback: (message: string | null) => void;
}

export function MyFamilySection({
  personFullName,
  dependents,
  dependentsLoading,
  dependentsError,
  careByChildId,
  initialInviteCode,
  onClearInitialInviteCode,
  onAddDependent,
  onEditDependent,
  onEditCare,
  openCodeFormSignal,
  feedback,
  onFeedback,
}: MyFamilySectionProps) {
  const hubQuery = useMyFamilyHubQuery(true);
  const createFamilyMutation = useCreateMyFamilyMutation();
  const updateFamilyMutation = useUpdateMyFamilyMutation();
  const leaveFamilyMutation = useLeaveMyFamilyMutation();
  const acceptByIdMutation = useAcceptFamilyInvitationByIdMutation();
  const acceptByCodeMutation = useAcceptFamilyInvitationByCodeMutation();
  const declineMutation = useDeclineFamilyInvitationMutation();
  const cancelInviteMutation = useCancelFamilyInvitationMutation();
  const revokeGuardianMutation = useRevokeMyDependentExternalGuardianMutation();
  const approveRequestMutation = useApproveMyDependentLinkRequestMutation();
  const rejectRequestMutation = useRejectMyDependentLinkRequestMutation();
  const cancelRequestMutation = useCancelMyDependentLinkRequestMutation();

  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newFamilyName, setNewFamilyName] = useState(() => buildDefaultFamilyName(personFullName));
  const [editingFamilyName, setEditingFamilyName] = useState(false);
  const [draftFamilyName, setDraftFamilyName] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  const [showCodeForm, setShowCodeForm] = useState(false);
  const [prevCodeSignal, setPrevCodeSignal] = useState(openCodeFormSignal ?? 0);
  if ((openCodeFormSignal ?? 0) !== prevCodeSignal) {
    setPrevCodeSignal(openCodeFormSignal ?? 0);
    setShowCodeForm(true);
  }
  const [codeInput, setCodeInput] = useState('');
  const [activePreviewCode, setActivePreviewCode] = useState<string | null>(initialInviteCode);
  const [inviteSheetMode, setInviteSheetMode] = useState<FamilyInviteSheetMode | null>(null);
  const [alsoAddByRequestId, setAlsoAddByRequestId] = useState<Record<string, boolean>>({});
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const effectivePreviewCode = activePreviewCode ?? initialInviteCode;
  const previewQuery = usePreviewFamilyInvitationByCodeQuery(
    effectivePreviewCode,
    Boolean(effectivePreviewCode),
  );

  const hub = hubQuery.data;
  const family = hub?.family ?? null;
  const receivedInvites = hub?.pendingInvitationsReceived ?? [];
  const sentInvites = hub?.pendingInvitationsSent ?? [];
  const receivedRequests = hub?.pendingLinkRequestsReceived ?? [];
  const sentRequests = hub?.pendingLinkRequestsSent ?? [];

  const canRenameFamily =
    family?.myRole === FamilyMemberRole.SPOUSE || family?.myRole === FamilyMemberRole.RESPONSIBLE;

  function dismissCodePreview() {
    setActivePreviewCode(null);
    setShowCodeForm(false);
    setCodeInput('');
    if (initialInviteCode) {
      onClearInitialInviteCode();
    }
  }

  async function handleCreateFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await createFamilyMutation.mutateAsync({
        name: newFamilyName.trim() || buildDefaultFamilyName(personFullName),
      });
      setShowCreateForm(false);
      onFeedback('Família criada com sucesso!');
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível criar a família.'));
    }
  }

  async function handleRenameFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await updateFamilyMutation.mutateAsync({ name: draftFamilyName.trim() });
      setEditingFamilyName(false);
      onFeedback('Nome da família atualizado.');
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível atualizar o nome.'));
    }
  }

  async function handleLeaveFamily() {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await leaveFamilyMutation.mutateAsync();
      setConfirmLeave(false);
      onFeedback(
        'Você saiu do núcleo familiar. Os vínculos de guarda com seus filhos foram preservados.',
      );
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível sair da família.'));
    }
  }

  async function handleAcceptCode() {
    if (!effectivePreviewCode) return;
    setErrorFeedback(null);
    onFeedback(null);
    try {
      const result = await acceptByCodeMutation.mutateAsync(effectivePreviewCode);
      dismissCodePreview();
      onFeedback(
        result.mergedFromPreviousFamily
          ? 'Convite aceito! Sua família anterior foi unificada automaticamente.'
          : 'Convite aceito com sucesso!',
      );
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível aceitar o convite.'));
    }
  }

  async function handleAcceptInvite(invitationId: string) {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      const result = await acceptByIdMutation.mutateAsync(invitationId);
      onFeedback(
        result.mergedFromPreviousFamily
          ? 'Convite aceito! Sua família anterior foi unificada automaticamente.'
          : 'Convite aceito com sucesso!',
      );
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível aceitar o convite.'));
    }
  }

  async function handleDeclineInvite(invitationId: string) {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await declineMutation.mutateAsync(invitationId);
      onFeedback('Convite recusado.');
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível recusar o convite.'));
    }
  }

  async function handleCancelInvite(invitationId: string) {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await cancelInviteMutation.mutateAsync(invitationId);
      onFeedback('Convite cancelado.');
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível cancelar o convite.'));
    }
  }

  async function handleApproveRequest(requestId: string) {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      const result = await approveRequestMutation.mutateAsync({
        requestId,
        input: {
          alsoAddToMyFamily: Boolean(alsoAddByRequestId[requestId]),
          familyRole: FamilyMemberRole.SPOUSE,
        },
      });
      onFeedback(
        result.familyMergeSkippedReason
          ? `Responsável vinculado! Obs.: ${result.familyMergeSkippedReason}`
          : result.addedToFamily
            ? 'Solicitação aprovada! Responsável vinculado e incluído na sua família.'
            : 'Solicitação aprovada! Responsável vinculado à criança.',
      );
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível aprovar a solicitação.'));
    }
  }

  async function handleRejectRequest(requestId: string) {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await rejectRequestMutation.mutateAsync(requestId);
      onFeedback('Solicitação recusada.');
    } catch (error) {
      setErrorFeedback(getPeopleErrorMessage(error, 'Não foi possível recusar a solicitação.'));
    }
  }

  async function handleRevokeExternalGuardian(dependentId: string, linkId: string) {
    setErrorFeedback(null);
    onFeedback(null);
    try {
      await revokeGuardianMutation.mutateAsync({ dependentId, linkId });
      onFeedback('Responsável externo revogado.');
    } catch (error) {
      setErrorFeedback(
        getPeopleErrorMessage(error, 'Não foi possível revogar o responsável externo.'),
      );
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Home className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Minha Família</span>
              </CardTitle>
              <CardDescription>
                Gerencie seu núcleo familiar, convide seu cônjuge/responsável e mantenha os dados
                dos seus filhos para o Ministério Infantil.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {!family ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCodeForm((prev) => !prev)}
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>Tenho um código</span>
                </Button>
              ) : null}
              {!family || canRenameFamily ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setInviteSheetMode({ kind: FamilyInvitationKind.FAMILY_MEMBER })}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Convidar</span>
                </Button>
              ) : null}
              <Button type="button" size="sm" onClick={onAddDependent}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Adicionar filho(a)</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 border-t border-border pt-5">
          {feedback ? <Alert variant="success">{feedback}</Alert> : null}
          {errorFeedback ? <Alert variant="danger">{errorFeedback}</Alert> : null}

          {/* Code preview confirmation */}
          {effectivePreviewCode ? (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-4">
              {previewQuery.isPending ? (
                <p className="text-sm text-muted">Verificando código {effectivePreviewCode}...</p>
              ) : previewQuery.isError ? (
                <div className="flex flex-col gap-2">
                  <Alert variant="danger">
                    {getPeopleErrorMessage(
                      previewQuery.error,
                      'Código inválido, já utilizado ou expirado.',
                    )}
                  </Alert>
                  <div className="flex justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={dismissCodePreview}>
                      Fechar
                    </Button>
                  </div>
                </div>
              ) : previewQuery.data ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {previewQuery.data.kind === FamilyInvitationKind.FAMILY_MEMBER
                        ? `Confirmar entrada em ${previewQuery.data.familyName ?? 'família'}`
                        : `Confirmar vínculo como responsável por ${previewQuery.data.dependentName ?? 'criança'}`}
                    </p>
                    <p className="text-xs text-muted">
                      Convite enviado por {previewQuery.data.inviterName} · Papel:{' '}
                      {previewQuery.data.kind === FamilyInvitationKind.FAMILY_MEMBER
                        ? formatFamilyMemberRoleLabel(
                            previewQuery.data.familyRole ?? FamilyMemberRole.RESPONSIBLE,
                          )
                        : formatRelationshipLabel(
                            previewQuery.data.guardianRelationship ?? GuardianRelationship.OTHER,
                          )}
                    </p>
                  </div>

                  {previewQuery.data.willMergeSoloFamily ? (
                    <Alert variant="warning">
                      Sua família anterior será unificada automaticamente nesta família
                      {previewQuery.data.soloFamilyChildrenCount > 0
                        ? ` (levando ${previewQuery.data.soloFamilyChildrenCount} filho(s)).`
                        : '.'}
                    </Alert>
                  ) : null}

                  {previewQuery.data.blockedByExistingFamilyWithOtherAdult ? (
                    <Alert variant="danger">
                      Você já pertence a outra família com outros adultos. Saia da família anterior
                      antes de aceitar este convite.
                    </Alert>
                  ) : null}

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={dismissCodePreview}>
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        previewQuery.data.blockedByExistingFamilyWithOtherAdult ||
                        acceptByCodeMutation.isPending
                      }
                      onClick={() => {
                        void handleAcceptCode();
                      }}
                    >
                      {acceptByCodeMutation.isPending ? 'Aceitando...' : 'Aceitar convite'}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Enter invite code form */}
          {showCodeForm && !effectivePreviewCode ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const normalized = normalizeFamilyInviteCode(codeInput);
                if (normalized.length < 6) {
                  setErrorFeedback('Informe um código válido com pelo menos 6 caracteres.');
                  return;
                }
                setErrorFeedback(null);
                setActivePreviewCode(normalized);
              }}
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/40 p-3.5 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor="family-code-input"
                  className="mb-1 block text-xs font-medium text-ink"
                >
                  Código de convite recebido
                </label>
                <Input
                  id="family-code-input"
                  value={codeInput}
                  onChange={(event) => setCodeInput(event.target.value)}
                  placeholder="Ex.: ABCD1234"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm">
                  Verificar código
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCodeForm(false)}
                >
                  Fechar
                </Button>
              </div>
            </form>
          ) : null}

          {/* Pending received invitations & link requests */}
          {receivedInvites.length > 0 || receivedRequests.length > 0 ? (
            <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Pendências aguardando sua resposta
              </p>

              {receivedInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm">
                    <p className="font-medium text-ink">
                      {inv.kind === FamilyInvitationKind.FAMILY_MEMBER
                        ? `${inv.inviter.fullName} convidou você para ${inv.familyName ?? 'uma família'}`
                        : `${inv.inviter.fullName} autorizou você como responsável por ${inv.dependentName ?? 'uma criança'}`}
                    </p>
                    <p className="text-xs text-muted">
                      Papel:{' '}
                      {inv.kind === FamilyInvitationKind.FAMILY_MEMBER
                        ? formatFamilyMemberRoleLabel(inv.familyRole ?? FamilyMemberRole.OTHER)
                        : formatRelationshipLabel(
                            inv.guardianRelationship ?? GuardianRelationship.OTHER,
                          )}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={acceptByIdMutation.isPending}
                      onClick={() => {
                        void handleAcceptInvite(inv.id);
                      }}
                    >
                      Aceitar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={declineMutation.isPending}
                      onClick={() => {
                        void handleDeclineInvite(inv.id);
                      }}
                    >
                      Recusar
                    </Button>
                  </div>
                </div>
              ))}

              {receivedRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3"
                >
                  <div className="text-sm">
                    <p className="font-medium text-ink">
                      {req.requesterFullName} informou ser responsável por {req.dependentFullName}
                    </p>
                    <p className="text-xs text-muted">
                      Parentesco solicitado: {formatRelationshipLabel(req.relationship)}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={Boolean(alsoAddByRequestId[req.id])}
                      onChange={(event) =>
                        setAlsoAddByRequestId((prev) => ({
                          ...prev,
                          [req.id]: event.target.checked,
                        }))
                      }
                    />
                    <span>Também incluir na minha família (mesmo lar)</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={rejectRequestMutation.isPending}
                      onClick={() => {
                        void handleRejectRequest(req.id);
                      }}
                    >
                      Recusar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={approveRequestMutation.isPending}
                      onClick={() => {
                        void handleApproveRequest(req.id);
                      }}
                    >
                      Aprovar vínculo
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Household section */}
          <div className="space-y-3">
            {family ? (
              <div className="rounded-lg border border-border bg-surface-muted/30 p-3.5">
                {editingFamilyName ? (
                  <form
                    onSubmit={(event) => {
                      void handleRenameFamily(event);
                    }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <Input
                      value={draftFamilyName}
                      onChange={(event) => setDraftFamilyName(event.target.value)}
                      aria-label="Novo nome da família"
                      required
                    />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={updateFamilyMutation.isPending}>
                        Salvar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingFamilyName(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{family.name}</p>
                        <Badge variant="secondary">
                          {formatFamilyMemberRoleLabel(family.myRole)}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted">
                        {family.members
                          .map(
                            (m) =>
                              `${m.displayName ?? m.fullName} (${formatFamilyMemberRoleLabel(m.role)})`,
                          )
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {canRenameFamily ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setDraftFamilyName(family.name);
                            setEditingFamilyName(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Renomear</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmLeave((prev) => !prev)}
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sair</span>
                      </Button>
                    </div>
                  </div>
                )}

                {confirmLeave ? (
                  <div className="mt-3 rounded-md border border-warning-border bg-warning-bg p-3 text-xs text-warning">
                    <p>
                      Ao sair deste núcleo familiar, seus vínculos de guarda com seus filhos
                      continuarão intactos no Ministério Infantil.
                    </p>
                    <div className="mt-2 flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmLeave(false)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-danger text-danger hover:bg-danger/10"
                        disabled={leaveFamilyMutation.isPending}
                        onClick={() => {
                          void handleLeaveFamily();
                        }}
                      >
                        Confirmar saída
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : showCreateForm ? (
              <form
                onSubmit={(event) => {
                  void handleCreateFamily(event);
                }}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted/30 p-3.5 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="new-family-name"
                    className="mb-1 block text-xs font-medium text-ink"
                  >
                    Nome do seu núcleo familiar
                  </label>
                  <Input
                    id="new-family-name"
                    value={newFamilyName}
                    onChange={(event) => setNewFamilyName(event.target.value)}
                    placeholder="Ex.: Família Silva"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={createFamilyMutation.isPending}>
                    {createFamilyMutation.isPending ? 'Criando...' : 'Criar família'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowCreateForm(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border p-3.5">
                <p className="text-xs text-muted">
                  Você ainda não criou um núcleo familiar. Ao cadastrar seu primeiro filho ou
                  convidar seu cônjuge, ele é criado automaticamente.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setNewFamilyName(buildDefaultFamilyName(personFullName));
                    setShowCreateForm(true);
                  }}
                >
                  Criar minha família
                </Button>
              </div>
            )}

            {/* Pending sent invites */}
            {sentInvites.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted">Convites enviados pendentes</p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {sentInvites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="text-ink">
                        {inv.kind === FamilyInvitationKind.FAMILY_MEMBER
                          ? `Família (${formatFamilyMemberRoleLabel(inv.familyRole ?? FamilyMemberRole.OTHER)})`
                          : `Responsável por ${inv.dependentName ?? 'criança'} (${formatRelationshipLabel(inv.guardianRelationship ?? GuardianRelationship.OTHER)})`}
                        {' · '}
                        {inv.invitee ? inv.invitee.fullName : `Código: ${inv.code}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {inv.code ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              void navigator.clipboard.writeText(inv.code ?? '');
                              setCopiedCodeId(inv.id);
                              window.setTimeout(() => setCopiedCodeId(null), 2000);
                            }}
                          >
                            {copiedCodeId === inv.id ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedCodeId === inv.id ? 'Copiado' : 'Copiar'}</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="Cancelar convite"
                          onClick={() => {
                            void handleCancelInvite(inv.id);
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Pending sent link requests (zero-leak) */}
            {sentRequests.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted">Solicitações de vínculo enviadas</p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {sentRequests.map((req) => (
                    <li
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="text-ink">
                        Aguardando aprovação para <strong>{req.requestedChildName}</strong>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          void cancelRequestMutation.mutateAsync(req.id);
                        }}
                      >
                        Cancelar
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {/* Dependents subsection */}
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-ink">Filhos e Dependentes</h3>

            {dependentsLoading ? (
              <p className="py-3 text-center text-sm text-muted">Carregando dependentes...</p>
            ) : null}

            {dependentsError ? (
              <Alert variant="danger" title="Não foi possível carregar seus dependentes">
                {getPeopleErrorMessage(
                  dependentsError,
                  'Ocorreu um erro ao buscar seus filhos e dependentes.',
                )}
              </Alert>
            ) : null}

            {!dependentsLoading && !dependentsError && dependents.length === 0 ? (
              <p className="py-1 text-sm text-muted">
                Nenhum filho ou dependente cadastrado ainda.
              </p>
            ) : null}

            {dependents.length > 0 ? (
              <div className="flex flex-col gap-3">
                {dependents.map((dep) => {
                  const ageLabel = formatAgeLabel(dep.birthDate);
                  const care = careByChildId.get(dep.dependentPersonId);
                  const hasCare = Boolean(
                    care?.allergies || care?.medicalNotes || care?.specialNeeds,
                  );

                  return (
                    <div
                      key={dep.dependentPersonId}
                      className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">{dep.fullName}</p>
                          {dep.displayName ? (
                            <span className="text-xs text-muted">({dep.displayName})</span>
                          ) : null}
                          <Badge variant="outline">
                            {formatRelationshipLabel(dep.relationship)}
                          </Badge>
                          {ageLabel ? <Badge variant="secondary">{ageLabel}</Badge> : null}
                          {hasCare ? (
                            <Badge variant="warning">
                              <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                              Alergia / Cuidados
                            </Badge>
                          ) : null}
                        </div>

                        {dep.birthDate ? (
                          <p className="inline-flex items-center gap-1 text-xs text-muted">
                            <Cake className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Nascimento: {formatBirthDatePtBr(dep.birthDate)}</span>
                          </p>
                        ) : null}

                        {hasCare ? (
                          <p className="text-xs text-warning">
                            {care?.allergies ? `Alergias: ${care.allergies}. ` : ''}
                            {care?.medicalNotes ? `Cuidados: ${care.medicalNotes}. ` : ''}
                            {care?.specialNeeds ?? ''}
                          </p>
                        ) : null}

                        {dep.coGuardians.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                            <span>
                              Também vinculado a:{' '}
                              {dep.coGuardians
                                .map((item) => item.displayName || item.fullName)
                                .join(', ')}
                            </span>
                            {dep.isPrimary
                              ? dep.coGuardians
                                  .filter((g) => g.relationship !== GuardianRelationship.PARENT)
                                  .map((ext) => (
                                    <button
                                      key={ext.linkId}
                                      type="button"
                                      className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] text-danger hover:bg-surface-muted"
                                      onClick={() => {
                                        void handleRevokeExternalGuardian(
                                          dep.dependentPersonId,
                                          ext.linkId,
                                        );
                                      }}
                                    >
                                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                                      <span>Revogar {ext.displayName || ext.fullName}</span>
                                    </button>
                                  ))
                              : null}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {dep.isPrimary ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setInviteSheetMode({
                                kind: FamilyInvitationKind.EXTERNAL_GUARDIAN,
                                dependentPersonId: dep.dependentPersonId,
                                dependentName: dep.displayName || dep.fullName,
                              })
                            }
                          >
                            <ShieldPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Autorizar externo</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEditCare(dep)}
                        >
                          Alergias e cuidados
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEditDependent(dep)}
                        >
                          Editar
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <FamilyInviteSheet
        mode={inviteSheetMode}
        onClose={() => setInviteSheetMode(null)}
        onCreated={(message) => {
          setInviteSheetMode(null);
          onFeedback(message);
        }}
      />
    </>
  );
}
