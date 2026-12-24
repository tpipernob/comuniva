import { SegmentedNavTabs } from '@/components/ui/segmented-tabs';

const KIDS_NAV_ITEMS = [
  { to: '/kids', label: 'Check-in e salas', end: true },
  { to: '/kids/alerts', label: 'Central de Avisos' },
] as const;

export function KidsSubNav() {
  return (
    <SegmentedNavTabs
      items={KIDS_NAV_ITEMS}
      ariaLabel="Seções do Ministério Infantil"
      className="lg:hidden"
    />
  );
}
