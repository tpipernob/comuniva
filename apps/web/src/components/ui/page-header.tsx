import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, badge, action, className }: PageHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-3 sm:items-center', className)}>
      <div className="min-w-0 flex-1">
        {subtitle ? (
          <p className="truncate text-xs font-medium text-muted sm:text-sm">{subtitle}</p>
        ) : null}
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-balance text-ink sm:text-3xl">
            {title}
          </h1>
          {badge}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}
