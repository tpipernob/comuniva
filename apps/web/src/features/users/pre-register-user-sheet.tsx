import { ChurchRole, type KidsMinistryRole, type WorshipMinistryRole } from '@comuniva/shared';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { MinistryRoleSelectorFields } from './ministry-membership-sheet';
import { CHURCH_ROLE_OPTIONS, getUsersErrorMessage } from './users-helpers';
import { usePreRegisterChurchUserMutation } from './users-hooks';

export interface PreRegisterUserSheetProps {
  open: boolean;
  initialName?: string;
  initialEmail?: string;
  onClose: () => void;
  onSuccess?: (email: string) => void;
}

export function PreRegisterUserSheet({
  open,
  initialName = '',
  initialEmail = '',
  onClose,
  onSuccess,
}: PreRegisterUserSheetProps) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [role, setRole] = useState<ChurchRole>(ChurchRole.MEMBER);
  const [worshipRole, setWorshipRole] = useState<WorshipMinistryRole | null>(null);
  const [kidsRole, setKidsRole] = useState<KidsMinistryRole | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const preRegisterMutation = usePreRegisterChurchUserMutation();

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(initialName);
    setEmail(initialEmail);
    setRole(ChurchRole.MEMBER);
    setWorshipRole(null);
    setKidsRole(null);
    setFormError(null);
  }, [open, initialName, initialEmail]);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setFormError('Informe o nome completo com pelo menos 2 caracteres.');
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Informe um endereço de e-mail válido.');
      return;
    }

    const hasMinistries = worshipRole !== null || kidsRole !== null;

    try {
      const created = await preRegisterMutation.mutateAsync({
        name: trimmedName,
        email: trimmedEmail,
        role,
        ...(hasMinistries ? { ministries: { worshipRole, kidsRole } } : {}),
      });
      onSuccess?.(created.email);
      onClose();
    } catch (error) {
      setFormError(getUsersErrorMessage(error, 'Não foi possível liberar o acesso.'));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-register-user-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="pre-register-user-title" className="text-lg font-semibold text-ink">
              Liberar acesso
            </h2>
            <p className="mt-1 text-sm text-muted">
              Pré-cadastre o e-mail, o papel global e (opcionalmente) os ministérios. No primeiro
              login via Google, Microsoft ou Magic Link, o acesso será vinculado automaticamente.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Fechar janela de liberar acesso"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          {formError ? (
            <Alert variant="danger" title="Não foi possível concluir">
              {formError}
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="pre-register-name" className="block text-sm font-medium text-ink">
              Nome
            </label>
            <Input
              id="pre-register-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Maria Souza"
              autoComplete="name"
              required
              minLength={2}
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pre-register-email" className="block text-sm font-medium text-ink">
              E-mail de acesso
            </label>
            <Input
              id="pre-register-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="maria@gmail.com"
              autoComplete="email"
              required
              maxLength={255}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">Papel global</legend>
            <div className="space-y-2">
              {CHURCH_ROLE_OPTIONS.map((option) => {
                const isSelected = role === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                      isSelected
                        ? 'border-primary bg-primary-soft/50'
                        : 'border-border bg-surface hover:bg-surface-muted/60',
                    )}
                  >
                    <input
                      type="radio"
                      name="pre-register-role"
                      value={option.value}
                      checked={isSelected}
                      onChange={() => setRole(option.value)}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{option.label}</span>
                      <span className="mt-0.5 block text-xs text-muted">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2 pt-1">
            <p className="text-sm font-medium text-ink">
              Participação em ministérios <span className="font-normal text-muted">(opcional)</span>
            </p>
            <MinistryRoleSelectorFields
              idPrefix="pre-register"
              worshipRole={worshipRole}
              kidsRole={kidsRole}
              onWorshipRoleChange={setWorshipRole}
              onKidsRoleChange={setKidsRole}
              disabled={preRegisterMutation.isPending}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={preRegisterMutation.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={preRegisterMutation.isPending}>
              {preRegisterMutation.isPending ? 'Liberando...' : 'Liberar acesso'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
