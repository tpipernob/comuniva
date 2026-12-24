import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-fg hover:bg-primary-hover',
        secondary: 'bg-primary-soft text-primary hover:bg-border/70',
        outline: 'border border-border bg-surface text-ink hover:bg-surface-muted',
        ghost: 'text-ink hover:bg-surface-muted',
        destructive: 'bg-danger text-primary-fg hover:opacity-90',
        dangerSoft:
          'border border-danger-border bg-danger-bg text-danger hover:bg-danger-border/40',
        onDark: 'bg-surface text-primary hover:bg-primary-soft focus-visible:ring-white',
        onDarkGhost: 'bg-white/14 text-white hover:bg-white/22 focus-visible:ring-white',
      },
      size: {
        sm: 'min-h-9 px-3 text-[13px]',
        md: 'min-h-11 px-4 py-2',
        lg: 'min-h-12 px-5 text-base',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
