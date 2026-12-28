import { ArrowRight, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/cn';

export interface HomeFamilyPendingCardProps {
  pendingInvitesCount: number;
  pendingLinkRequestsCount: number;
}

export function HomeFamilyPendingCard({
  pendingInvitesCount,
  pendingLinkRequestsCount,
}: HomeFamilyPendingCardProps) {
  const total = pendingInvitesCount + pendingLinkRequestsCount;
  if (total === 0) {
    return null;
  }

  const parts: string[] = [];
  if (pendingInvitesCount > 0) {
    parts.push(
      pendingInvitesCount === 1
        ? '1 convite de família/responsável'
        : `${pendingInvitesCount} convites de família/responsável`,
    );
  }
  if (pendingLinkRequestsCount > 0) {
    parts.push(
      pendingLinkRequestsCount === 1
        ? '1 solicitação de vínculo de filho'
        : `${pendingLinkRequestsCount} solicitações de vínculo de filho`,
    );
  }

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Mail className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">
              Você tem {total === 1 ? '1 pendência' : `${total} pendências`} na sua família
            </p>
            <p className="text-xs text-muted">{parts.join(' · ')}</p>
          </div>
        </div>
        <Link
          to="/profile"
          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'shrink-0')}
        >
          <span>Revisar em Minha Família</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </CardContent>
    </Card>
  );
}
