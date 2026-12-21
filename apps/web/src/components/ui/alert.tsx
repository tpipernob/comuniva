import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const alertVariants = cva('rounded-md border px-3.5 py-3 text-sm', {
  variants: {
    variant: {
      danger: 'border-danger-border bg-danger-bg text-danger',
      warning: 'border-warning-border bg-warning-bg text-warning',
      success: 'border-success-border bg-success-bg text-success',
      neutral: 'border-border bg-surface-muted text-ink',
    },
  },
  defaultVariants: {
    variant: 'neutral',
  },
});

export type AlertProps = HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof alertVariants> & {
    title?: string;
  };

export function Alert({
  className,
  variant = 'neutral',
  title,
  children,
  role,
  ...props
}: AlertProps) {
  const computedRole = role ?? (variant === 'danger' || variant === 'warning' ? 'alert' : 'status');

  return (
    <div role={computedRole} className={cn(alertVariants({ variant }), className)} {...props}>
      {title ? <p className="font-semibold">{title}</p> : null}
      {children ? (
        <div className={title ? 'mt-1 text-sm/relaxed' : 'text-sm/relaxed'}>{children}</div>
      ) : null}
    </div>
  );
}
