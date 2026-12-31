import type { KidsMinistryRole, WorshipMinistryRole } from '@comuniva/shared';
import { Baby, Music, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface RoleOption<T extends string> {
  value: T | null;
  label: string;
  tier: 'none' | 'member' | 'leader';
  description: string;
}

const WORSHIP_ROLE_OPTIONS: ReadonlyArray<RoleOption<WorshipMinistryRole>> = [
  {
    value: null,
    label: 'Não participa',
    tier: 'none',
    description: 'O menu de Louvor fica oculto para este membro.',
  },
  {
    value: 'MEMBER',
    label: 'Participante',
    tier: 'member',
    description: 'Vê escalas, informa indisponibilidades, edita instrumentos e lê cifras.',
  },
  {
    value: 'MINISTER',
    label: 'Ministro',
    tier: 'member',
    description: 'Tudo do Participante + monta o repertório nos cultos em que ministra.',
  },
  {
    value: 'LEADER',
    label: 'Líder do Louvor',
    tier: 'leader',
    description: 'Gerencia escalas, repertório, funções e participantes do Louvor.',
  },
];

const KIDS_ROLE_OPTIONS: ReadonlyArray<RoleOption<KidsMinistryRole>> = [
  {
    value: null,
    label: 'Não participa',
    tier: 'none',
    description: 'O menu Infantil só aparece se a pessoa tiver filhos cadastrados.',
  },
  {
    value: 'MEDIA',
    label: 'Mídia / Telão',
    tier: 'member',
    description: 'Acessa apenas a Central de Avisos para projeção no telão.',
  },
  {
    value: 'VOLUNTEER',
    label: 'Voluntário(a)',
    tier: 'member',
    description: 'Faz check-in/check-out nas salas e dispara avisos aos pais.',
  },
  {
    value: 'LEADER',
    label: 'Líder do Infantil',
    tier: 'leader',
    description: 'Gerencia salas, sessões de check-in e voluntários do Infantil.',
  },
];

export interface MinistryRoleSelectorFieldsProps {
  worshipRole: WorshipMinistryRole | null;
  kidsRole: KidsMinistryRole | null;
  onWorshipRoleChange: (role: WorshipMinistryRole | null) => void;
  onKidsRoleChange: (role: KidsMinistryRole | null) => void;
  idPrefix: string;
  disabled?: boolean;
}

function RoleOptionGroup<T extends string>({
  name,
  title,
  icon,
  options,
  value,
  onChange,
  disabled,
}: {
  name: string;
  title: string;
  icon: React.ReactNode;
  options: ReadonlyArray<RoleOption<T>>;
  value: T | null;
  onChange: (next: T | null) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-2 rounded-lg border border-border p-3.5" disabled={disabled}>
      <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold text-ink">
        {icon}
        <span>{title}</span>
      </legend>
      <div className="space-y-2">
        {options.map((option) => {
          const isSelected = value === option.value;
          return (
            <label
              key={option.value ?? 'NONE'}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 transition-colors',
                isSelected
                  ? option.tier === 'leader'
                    ? 'border-warning bg-warning/10'
                    : 'border-primary bg-primary-soft/50'
                  : 'border-border bg-surface hover:bg-surface-muted/60',
                disabled && 'cursor-not-allowed opacity-60',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value ?? ''}
                checked={isSelected}
                onChange={() => onChange(option.value)}
                className="mt-1 h-4 w-4 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-ink">{option.label}</span>
                  {option.tier === 'leader' ? (
                    <Badge variant="warning">Liderança</Badge>
                  ) : option.tier === 'member' ? (
                    <Badge variant="secondary">Participação</Badge>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-xs text-muted">{option.description}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function MinistryRoleSelectorFields({
  worshipRole,
  kidsRole,
  onWorshipRoleChange,
  onKidsRoleChange,
  idPrefix,
  disabled,
}: MinistryRoleSelectorFieldsProps) {
  return (
    <div className="space-y-4">
      <RoleOptionGroup
        name={`${idPrefix}-worship-role`}
        title="Ministério de Louvor"
        icon={<Music className="h-4 w-4 text-primary" aria-hidden="true" />}
        options={WORSHIP_ROLE_OPTIONS}
        value={worshipRole}
        onChange={onWorshipRoleChange}
        disabled={disabled}
      />

      <RoleOptionGroup
        name={`${idPrefix}-kids-role`}
        title="Ministério Infantil"
        icon={<Baby className="h-4 w-4 text-success" aria-hidden="true" />}
        options={KIDS_ROLE_OPTIONS}
        value={kidsRole}
        onChange={onKidsRoleChange}
        disabled={disabled}
      />
    </div>
  );
}

export interface MinistryMembershipSheetProps {
  open: boolean;
  subjectName: string;
  subjectSubtitle?: string | null;
  initialWorshipRole: WorshipMinistryRole | null;
  initialKidsRole: KidsMinistryRole | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (value: {
    worshipRole: WorshipMinistryRole | null;
    kidsRole: KidsMinistryRole | null;
  }) => void;
}

export function MinistryMembershipSheet({
  open,
  subjectName,
  subjectSubtitle,
  initialWorshipRole,
  initialKidsRole,
  isSubmitting,
  errorMessage,
  onClose,
  onSave,
}: MinistryMembershipSheetProps) {
  const [worshipRole, setWorshipRole] = useState<WorshipMinistryRole | null>(initialWorshipRole);
  const [kidsRole, setKidsRole] = useState<KidsMinistryRole | null>(initialKidsRole);

  useEffect(() => {
    if (!open) {
      return;
    }
    setWorshipRole(initialWorshipRole);
    setKidsRole(initialKidsRole);
  }, [open, initialWorshipRole, initialKidsRole]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({ worshipRole, kidsRole });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ministry-membership-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="ministry-membership-title" className="text-lg font-semibold text-ink">
              Gerenciar ministérios
            </h2>
            <p className="mt-0.5 truncate text-sm font-medium text-ink">{subjectName}</p>
            {subjectSubtitle ? (
              <p className="truncate text-xs text-muted">{subjectSubtitle}</p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar janela de ministérios"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          {errorMessage ? (
            <Alert variant="danger" title="Não foi possível salvar">
              {errorMessage}
            </Alert>
          ) : null}

          <MinistryRoleSelectorFields
            idPrefix="edit-ministry"
            worshipRole={worshipRole}
            kidsRole={kidsRole}
            onWorshipRoleChange={setWorshipRole}
            onKidsRoleChange={setKidsRole}
            disabled={isSubmitting}
          />

          <p className="text-xs text-muted">
            O menu e a tela inicial da pessoa são atualizados automaticamente conforme a
            participação nos ministérios.
          </p>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar ministérios'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
