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
  const usesMobileGrid = items.length >= 4;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar w-full max-w-full gap-1 rounded-md bg-surface-muted p-1',
        usesMobileGrid
          ? 'grid grid-cols-2 sm:flex sm:items-center sm:overflow-x-auto'
          : 'flex items-center overflow-x-auto',
        className,
      )}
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
              'flex min-h-9 min-w-0 cursor-pointer items-center justify-center rounded-[9px] px-2.5 text-center text-[13px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 sm:px-3',
              usesMobileGrid ? 'sm:flex-1 sm:shrink-0' : 'shrink-0 flex-1',
              isActive
                ? 'bg-surface font-semibold text-primary shadow-xs'
                : 'font-medium text-muted hover:text-ink',
            )}
          >
            <span
              className={usesMobileGrid ? 'truncate sm:overflow-visible sm:text-clip' : undefined}
            >
              {item.label}
            </span>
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
  const usesMobileGrid = items.length >= 4;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar w-full max-w-full gap-1 rounded-md bg-surface-muted p-1',
        usesMobileGrid
          ? 'grid grid-cols-2 sm:flex sm:items-center sm:overflow-x-auto'
          : 'flex items-center overflow-x-auto',
        className,
      )}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'flex min-h-9 min-w-0 items-center justify-center rounded-[9px] px-2.5 text-center text-[13px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 sm:px-3',
              usesMobileGrid ? 'sm:flex-1 sm:shrink-0' : 'shrink-0 flex-1',
              isActive
                ? 'bg-surface font-semibold text-primary shadow-xs'
                : 'font-medium text-muted hover:text-ink',
            )
          }
        >
          <span
            className={usesMobileGrid ? 'truncate sm:overflow-visible sm:text-clip' : undefined}
          >
            {item.label}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
