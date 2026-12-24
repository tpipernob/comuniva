import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-4 whitespace-nowrap',
  {
    variants: {
      variant: {
        primary: 'border-transparent bg-primary-soft text-primary',
        secondary: 'border-transparent bg-surface-muted text-ink',
        outline: 'border-border bg-surface text-muted',
        warning: 'border-transparent bg-warning-bg text-warning',
        success: 'border-transparent bg-success-bg text-success',
        danger: 'border-transparent bg-danger-bg text-danger',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

const dotColors: Record<NonNullable<BadgeProps['variant']>, string> = {
  primary: 'bg-primary',
  secondary: 'bg-muted',
  outline: 'bg-muted',
  warning: 'bg-accent-bright',
  success: 'bg-success',
  danger: 'bg-danger',
};

export type BadgeProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants> & {
    dot?: boolean;
  };

export function Badge({
  className,
  variant = 'secondary',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  const resolvedVariant = variant ?? 'secondary';
  return (
    <span className={cn(badgeVariants({ variant: resolvedVariant }), className)} {...props}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotColors[resolvedVariant])}
        />
      ) : null}
      {children}
    </span>
  );
}
