-- G-reception: recepção sem dashboard executivo nem financeiro / BI
-- Role reception = aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4

delete from public.role_permissions rp
using public.permissions p
where rp.permission_id = p.id
  and rp.role_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4'
  and (
    p.code = 'dashboard.read'
    or p.code like 'finance.%'
    or p.code in (
      'analytics.read',
      'analytics.manage',
      'reports.read',
      'reports.create',
      'reports.export',
      'reports.schedule',
      'executive.read',
      'predictions.read',
      'predictions.run',
      'ai.insights'
    )
  );

update public.roles
set
  name = 'Recepcionista',
  description = 'Atendimento, alunos, check-in e CRM — sem dashboard executivo nem financeiro'
where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4'
  and company_id is null;
