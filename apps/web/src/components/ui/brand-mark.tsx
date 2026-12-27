import { cn } from '@/lib/cn';

export interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-md',
  md: 'h-10 w-10 rounded-lg',
  lg: 'h-12 w-12 rounded-[14px]',
};

export function BrandMark({ size = 'sm', className, label }: BrandMarkProps) {
  const isDecorative = !label;

  return (
    <span
      role={isDecorative ? undefined : 'img'}
      aria-label={label}
      aria-hidden={isDecorative ? true : undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden bg-primary',
        SIZE_CLASSES[size],
        className,
      )}
    >
      <svg viewBox="0 0 64 64" fill="none" className="h-full w-full" aria-hidden="true">
        <path
          d="M 45.01 20.29 A 17.5 17.5 0 1 0 45.01 43.71"
          className="stroke-primary-fg"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M 32 21 V 43 M 24.5 29 H 39.5"
          className="stroke-accent-bright"
          strokeWidth="5.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
