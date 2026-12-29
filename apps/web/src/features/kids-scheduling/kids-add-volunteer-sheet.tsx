import { KidsTeamRole } from '@comuniva/shared';
import { ExternalLink, Search, UserPlus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  useAddKidsTeamMemberMutation,
  useKidsTeamQuery,
  useUpdateKidsTeamMemberMutation,
} from '@/features/kids/kids-hooks';
import { getKidsSchedulingErrorMessage } from './kids-scheduling-helpers';

export interface KidsAddVolunteerSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function KidsAddVolunteerSheet({ isOpen, onClose }: KidsAddVolunteerSheetProps) {
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger';
    message: string;
  } | null>(null);

  const teamQuery = useKidsTeamQuery(isOpen);
  const addMutation = useAddKidsTeamMemberMutation();
  const updateMutation = useUpdateKidsTeamMemberMutation();

  const term = normalizeSearch(search);

  const filteredEligible = useMemo(() => {
    const people = teamQuery.data?.eligiblePeople ?? [];
    if (!term) return people;
    return people.filter((p) => {
      const full = normalizeSearch(p.fullName);
      const display = normalizeSearch(p.displayName ?? '');
      return full.includes(term) || display.includes(term);
    });
  }, [teamQuery.data?.eligiblePeople, term]);

  const filteredInactive = useMemo(() => {
    const members = (teamQuery.data?.members ?? []).filter(
      (m) => !m.isActive && m.role === KidsTeamRole.VOLUNTEER,
    );
    if (!term) return members;
    return members.filter((m) => {
      const full = normalizeSearch(m.fullName);
      const display = normalizeSearch(m.displayName ?? '');
      return full.includes(term) || display.includes(term);
    });
  }, [teamQuery.data?.members, term]);

  if (!isOpen) return null;

  const isBusy = addMutation.isPending || updateMutation.isPending;

  async function handleAdd(personId: string, fullName: string) {
    setFeedback(null);
    try {
      await addMutation.mutateAsync({ personId, role: KidsTeamRole.VOLUNTEER });
      setFeedback({
        variant: 'success',
        message: `${fullName} adicionado(a) como Voluntário(a) do Infantil.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsSchedulingErrorMessage(error, 'Não foi possível adicionar o voluntário.'),
      });
    }
  }

  async function handleReactivate(memberId: string, fullName: string) {
    setFeedback(null);
    try {
      await updateMutation.mutateAsync({ id: memberId, input: { isActive: true } });
      setFeedback({
        variant: 'success',
        message: `${fullName} reativado(a) no Ministério Infantil.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'danger',
        message: getKidsSchedulingErrorMessage(error, 'Não foi possível reativar o voluntário.'),
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Adicionar voluntário ao Infantil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              Adicionar voluntário ao Infantil
            </h2>
            <p className="text-xs text-muted">
              A pessoa entra como Voluntário(a) e já fica disponível para as equipes deste ano.
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {feedback ? <Alert variant={feedback.variant}>{feedback.message}</Alert> : null}

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <Input
            aria-label="Buscar pessoa por nome"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar pessoa da igreja por nome..."
            className="pl-9"
          />
        </div>

        {teamQuery.isLoading ? (
          <p className="py-6 text-center text-sm text-muted">Carregando pessoas da igreja...</p>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredInactive.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted">Voluntários inativos</p>
                <div className="divide-y divide-border rounded-lg border border-border bg-bg">
                  {filteredInactive.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{member.fullName}</p>
                        <Badge variant="warning" className="mt-0.5">
                          Inativo no Infantil
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleReactivate(member.id, member.fullName)}
                      >
                        Reativar
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">
                Pessoas cadastradas na igreja ({filteredEligible.length})
              </p>
              {filteredEligible.length === 0 ? (
                <p className="rounded-lg border border-border bg-bg px-3 py-5 text-center text-xs text-muted">
                  {term
                    ? 'Nenhuma pessoa encontrada com esse nome.'
                    : 'Todas as pessoas ativas da igreja já estão vinculadas ao Infantil.'}
                </p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border bg-bg">
                  {filteredEligible.slice(0, 40).map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{person.fullName}</p>
                        {person.displayName && person.displayName !== person.fullName ? (
                          <p className="truncate text-xs text-muted">{person.displayName}</p>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleAdd(person.id, person.fullName)}
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Adicionar</span>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <Link
            to="/kids/team"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gerenciar voluntários e salas em Equipe e Salas</span>
          </Link>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Concluir
          </Button>
        </div>
      </div>
    </div>
  );
}
