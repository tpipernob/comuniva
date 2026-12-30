import {
  APP_BRAND,
  FamilyInvitationKind,
  FamilyMemberRole,
  GuardianRelationship,
  type FamilyInvitationDto,
} from '@comuniva/shared';
import { Check, Copy, Link2, Search, Send, Share2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getPublicAppOrigin } from '@/lib/env';
import {
  FAMILY_MEMBER_ROLE_LABELS,
  GUARDIAN_RELATIONSHIP_LABELS,
  getPeopleErrorMessage,
} from './people-helpers';
import { useCreateFamilyInvitationMutation, useFamilyInviteCandidatesQuery } from './people-hooks';

export type FamilyInviteSheetMode =
  | { kind: 'FAMILY_MEMBER' }
  | { kind: 'EXTERNAL_GUARDIAN'; dependentPersonId: string; dependentName: string };

export interface FamilyInviteSheetProps {
  mode: FamilyInviteSheetMode | null;
  onClose: () => void;
  onCreated: (message: string, created: FamilyInvitationDto) => void;
}

const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

export function FamilyInviteSheet({ mode, onClose, onCreated }: FamilyInviteSheetProps) {
  const createMutation = useCreateFamilyInvitationMutation();

  const [channel, setChannel] = useState<'in-app' | 'code'>('in-app');
  const [familyRole, setFamilyRole] = useState<'SPOUSE' | 'RESPONSIBLE' | 'OTHER'>(
    FamilyMemberRole.SPOUSE,
  );
  const [guardianRelationship, setGuardianRelationship] = useState<GuardianRelationship>(
    GuardianRelationship.GRANDPARENT,
  );
  const [canPickup, setCanPickup] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedInvite, setGeneratedInvite] = useState<FamilyInvitationDto | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!mode) {
      setChannel('in-app');
      setSearchInput('');
      setDebouncedSearch('');
      setSelectedPersonId('');
      setErrorMessage(null);
      setGeneratedInvite(null);
      setCopiedField(null);
    }
  }, [mode]);

  const scope = mode?.kind === FamilyInvitationKind.FAMILY_MEMBER ? 'family' : 'guardian';
  const candidatesQuery = useFamilyInviteCandidatesQuery(
    debouncedSearch,
    scope,
    Boolean(mode && channel === 'in-app' && debouncedSearch.length >= 3),
  );

  if (!mode) {
    return null;
  }

  const isFamilyMode = mode.kind === FamilyInvitationKind.FAMILY_MEMBER;
  const candidates = candidatesQuery.data?.data ?? [];
  const shareUrl = generatedInvite?.code
    ? `${getPublicAppOrigin()}/profile?familyInvite=${generatedInvite.code}`
    : '';
  const whatsappText = generatedInvite?.code
    ? isFamilyMode
      ? `Olá! Te convidei para entrar na minha família no ${APP_BRAND.name}. Use o código ${generatedInvite.code} ou acesse: ${shareUrl}`
      : `Olá! Autorizei você como responsável por ${mode.dependentName} no Ministério Infantil (${APP_BRAND.name}). Use o código ${generatedInvite.code} ou acesse: ${shareUrl}`
    : '';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode) {
      return;
    }
    setErrorMessage(null);

    if (channel === 'in-app' && !selectedPersonId) {
      setErrorMessage('Selecione uma pessoa para enviar o convite.');
      return;
    }

    try {
      const created =
        mode.kind === FamilyInvitationKind.FAMILY_MEMBER
          ? await createMutation.mutateAsync({
              kind: FamilyInvitationKind.FAMILY_MEMBER,
              familyRole,
              ...(channel === 'in-app'
                ? { inviteePersonId: selectedPersonId }
                : { generateCode: true }),
            })
          : await createMutation.mutateAsync({
              kind: FamilyInvitationKind.EXTERNAL_GUARDIAN,
              dependentPersonId: mode.dependentPersonId,
              guardianRelationship,
              canPickup,
              ...(channel === 'in-app'
                ? { inviteePersonId: selectedPersonId }
                : { generateCode: true }),
            });

      if (created.code) {
        setGeneratedInvite(created);
      } else {
        onCreated(
          isFamilyMode
            ? 'Convite enviado para a pessoa selecionada.'
            : 'Convite de responsável externo enviado.',
          created,
        );
      }
    } catch (error) {
      setErrorMessage(
        getPeopleErrorMessage(error, 'Não foi possível criar o convite. Tente novamente.'),
      );
    }
  }

  async function handleCopy(text: string, field: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      setCopiedField(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="family-invite-sheet-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl border border-border bg-surface shadow-lg sm:rounded-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="family-invite-sheet-title" className="text-base font-semibold text-ink">
            {isFamilyMode
              ? 'Convidar para a família'
              : `Autorizar responsável · ${mode.dependentName}`}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Fechar convite"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {generatedInvite?.code ? (
            <div className="space-y-4">
              <Alert variant="success" title="Código gerado (válido por 7 dias)">
                Uso único. Compartilhe apenas com a pessoa que você deseja{' '}
                {isFamilyMode ? 'incluir na sua família.' : `autorizar para ${mode.dependentName}.`}
              </Alert>

              <div className="rounded-lg border border-border bg-surface-muted/40 p-4 text-center">
                <p className="text-xs text-muted">Código de convite</p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-[0.2em] text-ink">
                  {generatedInvite.code}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void handleCopy(generatedInvite.code ?? '', 'code');
                  }}
                >
                  {copiedField === 'code' ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copiedField === 'code' ? 'Código copiado' : 'Copiar código'}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void handleCopy(shareUrl, 'link');
                  }}
                >
                  {copiedField === 'link' ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copiedField === 'link' ? 'Link copiado' : 'Copiar link'}</span>
                </Button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-fg hover:opacity-90"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>Compartilhar no WhatsApp</span>
                </a>
              </div>

              <div className="flex justify-end border-t border-border pt-3">
                <Button
                  type="button"
                  onClick={() => {
                    onCreated('Código de convite gerado com sucesso.', generatedInvite);
                  }}
                >
                  Concluir
                </Button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                void handleSubmit(event);
              }}
              className="space-y-4"
            >
              {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

              <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted/40 p-1">
                <button
                  type="button"
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    channel === 'in-app' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
                  }`}
                  onClick={() => setChannel('in-app')}
                >
                  Buscar na igreja
                </button>
                <button
                  type="button"
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    channel === 'code' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
                  }`}
                  onClick={() => setChannel('code')}
                >
                  Código / WhatsApp
                </button>
              </div>

              {isFamilyMode ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="invite-family-role" className="text-sm font-medium text-ink">
                    Papel na família
                  </label>
                  <select
                    id="invite-family-role"
                    value={familyRole}
                    onChange={(event) =>
                      setFamilyRole(event.target.value as 'SPOUSE' | 'RESPONSIBLE' | 'OTHER')
                    }
                    className={SELECT_CLASS}
                  >
                    <option value={FamilyMemberRole.SPOUSE}>
                      {FAMILY_MEMBER_ROLE_LABELS[FamilyMemberRole.SPOUSE]} (compartilha filhos no
                      Infantil)
                    </option>
                    <option value={FamilyMemberRole.RESPONSIBLE}>
                      {FAMILY_MEMBER_ROLE_LABELS[FamilyMemberRole.RESPONSIBLE]} (compartilha filhos
                      no Infantil)
                    </option>
                    <option value={FamilyMemberRole.OTHER}>
                      {FAMILY_MEMBER_ROLE_LABELS[FamilyMemberRole.OTHER]} (sem retirada automática)
                    </option>
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="invite-guardian-relationship"
                      className="text-sm font-medium text-ink"
                    >
                      Parentesco / vínculo
                    </label>
                    <select
                      id="invite-guardian-relationship"
                      value={guardianRelationship}
                      onChange={(event) =>
                        setGuardianRelationship(event.target.value as GuardianRelationship)
                      }
                      className={SELECT_CLASS}
                    >
                      {Object.entries(GUARDIAN_RELATIONSHIP_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={canPickup}
                      onChange={(event) => setCanPickup(event.target.checked)}
                    />
                    <span>Autorizado a retirar no Ministério Infantil</span>
                  </label>
                </div>
              )}

              {channel === 'in-app' ? (
                <div className="space-y-2">
                  <label htmlFor="invite-person-search" className="text-sm font-medium text-ink">
                    Buscar pessoa (mín. 3 letras)
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                      aria-hidden="true"
                    />
                    <Input
                      id="invite-person-search"
                      className="pl-9"
                      placeholder="Digite o nome..."
                      value={searchInput}
                      onChange={(event) => {
                        setSearchInput(event.target.value);
                        setSelectedPersonId('');
                      }}
                    />
                  </div>
                  {debouncedSearch.length >= 3 ? (
                    <select
                      aria-label="Selecionar pessoa para convidar"
                      value={selectedPersonId}
                      onChange={(event) => setSelectedPersonId(event.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">
                        {candidatesQuery.isPending
                          ? 'Buscando...'
                          : candidates.length === 0
                            ? 'Nenhuma pessoa encontrada'
                            : 'Selecione uma pessoa'}
                      </option>
                      {candidates.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.fullName}
                          {candidate.displayName ? ` (${candidate.displayName})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  Geraremos um código único válido por 7 dias para você enviar pelo WhatsApp. A
                  pessoa verá os detalhes e confirmará antes de entrar.
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {createMutation.isPending
                      ? 'Enviando...'
                      : channel === 'in-app'
                        ? 'Enviar convite'
                        : 'Gerar código'}
                  </span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
