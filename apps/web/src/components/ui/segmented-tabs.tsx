import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';

export interface SegmentedTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface SegmentedTabsProps<T extends string = string> {
  items: ReadonlyArray<SegmentedTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('flex w-full items-center gap-1 rounded-md bg-surface-muted p-1', className)}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              'min-h-9 flex-1 cursor-pointer rounded-[9px] px-3 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
              isActive
                ? 'bg-surface font-semibold text-primary shadow-xs'
                : 'font-medium text-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export interface SegmentedNavTabItem {
  to: string;
  label: string;
  end?: boolean;
}

export interface SegmentedNavTabsProps {
  items: ReadonlyArray<SegmentedNavTabItem>;
  ariaLabel: string;
  className?: string;
}

export function SegmentedNavTabs({ items, ariaLabel, className }: SegmentedNavTabsProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className={cn('flex w-full items-center gap-1 rounded-md bg-surface-muted p-1', className)}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'flex min-h-9 flex-1 items-center justify-center rounded-[9px] px-3 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
              isActive
                ? 'bg-surface font-semibold text-primary shadow-xs'
                : 'font-medium text-muted hover:text-ink',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
