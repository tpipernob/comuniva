import { ChurchRole } from '@comuniva/shared';
import { SegmentedNavTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-context';
import { useKidsAccessQuery } from './kids-access-hook';

export function KidsSubNav() {
  const { role } = useAuth();
  const isGlobalKidsManager = role === ChurchRole.ADMIN || role === ChurchRole.LEADER;
  const kidsAccessQuery = useKidsAccessQuery(role === ChurchRole.MEMBER);

  const canOperateKids = isGlobalKidsManager || Boolean(kidsAccessQuery.data?.canOperateKids);
  const canViewAlerts = isGlobalKidsManager || Boolean(kidsAccessQuery.data?.canViewAlerts);
  const hasKidsDependents = Boolean(kidsAccessQuery.data?.hasKidsDependents);
  const canViewKidsHome = canOperateKids || hasKidsDependents;

  if (!canViewKidsHome || !canViewAlerts) {
    return null;
  }

  const items = [
    { to: '/kids', label: canOperateKids ? 'Check-in e salas' : 'Meus filhos', end: true },
    { to: '/kids/alerts', label: 'Central de Avisos' },
  ] as const;

  return (
    <SegmentedNavTabs
      items={items}
      ariaLabel="Seções do Ministério Infantil"
      className="lg:hidden"
    />
  );
}
