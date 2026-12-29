import { ChurchRole } from '@comuniva/shared';
import { SegmentedNavTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-context';
import { useKidsAccessQuery } from './kids-access-hook';

export function KidsSubNav() {
  const { role, access } = useAuth();
  const isAdmin = role === ChurchRole.ADMIN;
  const kidsAccessQuery = useKidsAccessQuery(role === ChurchRole.MEMBER && !access);

  const canOperateKids =
    isAdmin || Boolean(access?.kids.canOperate ?? kidsAccessQuery.data?.canOperateKids);
  const canManageKids =
    isAdmin || Boolean(access?.kids.canManage ?? kidsAccessQuery.data?.canManageKids);
  const canViewAlerts =
    isAdmin || Boolean(access?.kids.canViewAlerts ?? kidsAccessQuery.data?.canViewAlerts);
  const hasKidsDependents = Boolean(
    access?.kids.hasKidsDependents ?? kidsAccessQuery.data?.hasKidsDependents,
  );
  const canViewKidsHome = canOperateKids || hasKidsDependents;

  const items = [
    ...(canViewKidsHome
      ? [{ to: '/kids', label: canOperateKids ? 'Check-in' : 'Meus filhos', end: true }]
      : []),
    ...(canOperateKids ? [{ to: '/kids/schedules', label: 'Escalas' }] : []),
    ...(canManageKids ? [{ to: '/kids/team', label: 'Equipe e Salas' }] : []),
    ...(canViewAlerts ? [{ to: '/kids/alerts', label: 'Central de Avisos' }] : []),
  ];

  if (items.length <= 1) {
    return null;
  }

  return (
    <SegmentedNavTabs
      items={items}
      ariaLabel="Seções do Ministério Infantil"
      className="lg:hidden"
    />
  );
}
