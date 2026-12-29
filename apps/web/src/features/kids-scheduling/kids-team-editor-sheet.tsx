import {
  KIDS_ROTATION_COLOR_PALETTE,
  type KidsRotationTeamDto,
  type KidsSchedulingEligibleMemberDto,
  type KidsSchedulingEligibleRoomDto,
} from '@comuniva/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { getKidsSchedulingErrorMessage } from './kids-scheduling-helpers';
import {
  useCreateKidsRotationTeamMutation,
  useDeleteKidsRotationTeamMutation,
  useReplaceKidsRotationTeamMembersMutation,
  useUpdateKidsRotationTeamMutation,
} from './kids-scheduling-hooks';

export interface KidsTeamEditorSheetProps {
  isOpen: boolean;
  yearId: string;
  team: KidsRotationTeamDto | null;
  eligibleRooms: KidsSchedulingEligibleRoomDto[];
  eligibleMembers: KidsSchedulingEligibleMemberDto[];
  defaultRotationOrder: number;
  onClose: () => void;
}

export function KidsTeamEditorSheet({
  isOpen,
  yearId,
  team,
  eligibleRooms,
  eligibleMembers,
  defaultRotationOrder,
  onClose,
}: KidsTeamEditorSheetProps) {
  const [name, setName] = useState(team?.name ?? '');
  const [colorHex, setColorHex] = useState(team?.colorHex ?? KIDS_ROTATION_COLOR_PALETTE[0]!.hex);
  const [rotationOrder, setRotationOrder] = useState(
    String(team?.rotationOrder ?? defaultRotationOrder),
  );
  const [isActive, setIsActive] = useState(team?.isActive ?? true);
  const [selectedPairs, setSelectedPairs] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const member of team?.members ?? []) {
      initial.add(`${member.roomId}|${member.kidsTeamMemberId}`);
    }
    return initial;
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createMutation = useCreateKidsRotationTeamMutation(yearId);
  const updateMutation = useUpdateKidsRotationTeamMutation(yearId);
  const deleteMutation = useDeleteKidsRotationTeamMutation(yearId);
  const replaceMembersMutation = useReplaceKidsRotationTeamMembersMutation(yearId);

  if (!isOpen) return null;

  const isBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending ||
    replaceMembersMutation.isPending;

  function toggleMember(roomId: string, kidsTeamMemberId: string) {
    const key = `${roomId}|${kidsTeamMemberId}`;
    setSelectedPairs((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    const parsedOrder = Number(rotationOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 99) {
      setErrorMessage('A ordem do rodízio deve estar entre 0 e 99.');
      return;
    }

    try {
      let targetTeamId = team?.id;
      if (team) {
        await updateMutation.mutateAsync({
          teamId: team.id,
          input: {
            name: name.trim(),
            colorHex,
            rotationOrder: parsedOrder,
            isActive,
          },
        });
      } else {
        const created = await createMutation.mutateAsync({
          name: name.trim(),
          colorHex,
          rotationOrder: parsedOrder,
          isActive,
        });
        targetTeamId = created.id;
      }

      if (targetTeamId) {
        const members = [...selectedPairs].map((pair, idx) => {
          const [roomId, kidsTeamMemberId] = pair.split('|');
          return { roomId: roomId!, kidsTeamMemberId: kidsTeamMemberId!, displayOrder: idx };
        });
        await replaceMembersMutation.mutateAsync({
          teamId: targetTeamId,
          input: { members },
        });
      }

      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível salvar a equipe.'));
    }
  }

  async function handleDelete() {
    if (!team) return;
    setErrorMessage(null);
    try {
      await deleteMutation.mutateAsync(team.id);
      onClose();
    } catch (error) {
      setErrorMessage(getKidsSchedulingErrorMessage(error, 'Não foi possível excluir a equipe.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={team ? 'Editar equipe' : 'Nova equipe'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">
            {team ? `Editar ${team.name}` : 'Nova equipe'}
          </h2>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="team-name" className="text-xs font-semibold text-muted">
              Nome
            </label>
            <Input
              id="team-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Equipe Azul"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="team-order" className="text-xs font-semibold text-muted">
              Ordem
            </label>
            <Input
              id="team-order"
              type="number"
              min={0}
              max={99}
              value={rotationOrder}
              onChange={(e) => setRotationOrder(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-muted">Cor da equipe</span>
          <div className="flex flex-wrap items-center gap-2">
            {KIDS_ROTATION_COLOR_PALETTE.map((option) => (
              <button
                key={option.hex}
                type="button"
                aria-label={option.label}
                onClick={() => setColorHex(option.hex)}
                className={cn(
                  'h-8 w-8 rounded-full border-2 transition-transform',
                  colorHex.toUpperCase() === option.hex.toUpperCase()
                    ? 'scale-110 border-ink'
                    : 'border-transparent',
                )}
                style={{ backgroundColor: option.hex }}
              />
            ))}
            <Input
              aria-label="Cor hexadecimal"
              value={colorHex}
              onChange={(e) => setColorHex(e.target.value)}
              className="h-8 w-24 text-xs uppercase"
              maxLength={7}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          <span>Equipe ativa no rodízio</span>
        </label>

        <div className="flex flex-col gap-3 border-t border-border pt-3">
          <p className="text-xs font-semibold text-muted">
            Voluntários por sala (permite exceção em mais de uma equipe/sala)
          </p>
          {eligibleRooms.filter((r) => r.isActive).length === 0 ? (
            <p className="text-xs text-muted">Cadastre salas em /kids primeiro.</p>
          ) : (
            eligibleRooms
              .filter((r) => r.isActive)
              .map((room) => (
                <div key={room.id} className="rounded-lg border border-border bg-bg p-3">
                  <p className="mb-2 text-xs font-semibold text-ink">{room.name}</p>
                  {eligibleMembers.length === 0 ? (
                    <p className="text-xs text-muted">
                      Nenhum voluntário ou líder ativo no Infantil.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {eligibleMembers.map((member) => {
                        const checked = selectedPairs.has(`${room.id}|${member.kidsTeamMemberId}`);
                        const label = member.displayName?.trim() || member.fullName.split(' ')[0];
                        return (
                          <button
                            key={member.kidsTeamMemberId}
                            type="button"
                            onClick={() => toggleMember(room.id, member.kidsTeamMemberId)}
                            className={cn(
                              'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                              checked
                                ? 'border-primary bg-primary text-primary-fg'
                                : 'border-border bg-surface text-ink hover:bg-surface-muted',
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          {team ? (
            <Button
              type="button"
              variant="dangerSoft"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleDelete()}
            >
              Excluir
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={isBusy}>
              {isBusy ? 'Salvando...' : 'Salvar equipe'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
