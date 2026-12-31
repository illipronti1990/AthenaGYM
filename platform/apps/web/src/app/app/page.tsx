import { redirect } from 'next/navigation';
import { requireAccessToken } from '@/lib/auth/token';
import { apiGetMe } from '@/services/api';
import { ExecutiveDashboard } from '@/modules/dashboard/components/ExecutiveDashboard';
import { homePathForAuth } from '@/config/navAccess';

export default async function AppHomePage() {
  const accessToken = await requireAccessToken();
  const me = await apiGetMe(accessToken).catch(() => null);

  if (me) {
    const roles = me.auth?.roles || me.roles?.map((r) => r.slug) || [];
    const permissions = me.permissions || me.auth?.permissions || [];
    const isSuperAdmin = Boolean(me.auth?.isSuperAdmin);
    const home = homePathForAuth({ roles, permissions, isSuperAdmin });
    if (home !== '/app') {
      redirect(home);
    }

    const userName = me.profile.fullName || me.profile.email;
    const unitId = me.auth.defaultUnitId || me.profile.defaultUnitId || me.units[0]?.id;
    const unitName =
      me.units.find((u) => u.id === unitId)?.name || me.units[0]?.name || null;

    return (
      <ExecutiveDashboard accessToken={accessToken} userName={userName} unitName={unitName} />
    );
  }

  return <ExecutiveDashboard accessToken={accessToken} userName={null} unitName={null} />;
}
