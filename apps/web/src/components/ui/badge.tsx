import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium leading-tight',
  {
    variants: {
      variant: {
        primary: 'border-success-border bg-success-bg text-success',
        secondary: 'border-border bg-surface-muted text-ink',
        outline: 'border-border bg-surface text-muted',
        warning: 'border-warning-border bg-warning-bg text-warning',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
