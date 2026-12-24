import { SegmentedNavTabs } from '@/components/ui/segmented-tabs';

const WORSHIP_NAV_ITEMS = [
  { to: '/worship/schedules', label: 'Escalas' },
  { to: '/worship/repertoire', label: 'Repertório' },
  { to: '/worship/team', label: 'Equipe' },
] as const;

export function WorshipSubNav() {
  return (
    <SegmentedNavTabs
      items={WORSHIP_NAV_ITEMS}
      ariaLabel="Seções do Ministério de Louvor"
      className="lg:hidden"
    />
  );
}
