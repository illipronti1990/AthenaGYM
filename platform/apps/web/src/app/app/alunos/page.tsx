import Link from 'next/link';
import { Page, PageHeader, PageContent } from '@movvo/ui';
import { requireAccessToken } from '@/lib/auth/token';
import { apiGetMe, apiListTrainers } from '@/services/api';
import { AlunosListPanel } from '@/modules/alunos/components/AlunosListPanel';
import { salesApi } from '@/modules/sales/services/salesApi';

export default async function StudentsPage() {
  const accessToken = await requireAccessToken();

  let units: Array<{ id: string; name: string }> = [];
  let planOptions: string[] = [];
  let trainerOptions: string[] = [];

  try {
    const me = await apiGetMe(accessToken);
    units = me.units.map((u) => ({ id: u.id, name: u.name }));
    const [plans, users] = await Promise.all([
      salesApi.plans(accessToken).catch(() => []),
      apiListTrainers(accessToken).catch(() => []),
    ]);
    planOptions = plans.map((p) => p.name).filter(Boolean);
    trainerOptions = users
      .map((u) => u.fullName || u.email || '')
      .filter(Boolean);
  } catch {
    units = [];
  }

  return (
    <Page>
      <PageHeader
        title="Alunos"
        description="CRM da academia — visão completa de cada aluno em um só lugar."
        actions={
          <Link href="/app/alunos/novo" className="movvo-btn movvo-btn-primary">
            Novo aluno
          </Link>
        }
      />
      <PageContent>
        <AlunosListPanel
          accessToken={accessToken}
          units={units}
          planOptions={planOptions}
          trainerOptions={trainerOptions}
        />
      </PageContent>
    </Page>
  );
}
