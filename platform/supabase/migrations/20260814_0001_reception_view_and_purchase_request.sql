-- Reception: Comercial/Planos view-only; hide workouts; allow purchase requests

insert into public.permissions (module, action, code, description) values
  ('purchases', 'request', 'purchases.request', 'Solicitar compra (aguardando aprovação)')
on conflict (code) do update set description = excluded.description, deleted_at = null;

-- Admins/managers/finance/stock can also request (manage already covers full flow)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.company_id is null
  and r.slug in ('super_admin', 'admin', 'manager', 'finance', 'stockkeeper')
  and p.code = 'purchases.request'
on conflict do nothing;

-- Harden reception: remove write commercial + workouts; keep sales.read
delete from public.role_permissions rp
using public.permissions p
where rp.permission_id = p.id
  and rp.role_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4'
  and p.code in (
    'sales.create',
    'sales.update',
    'sales.pipeline',
    'sales.delete',
    'sales.plans',
    'sales.contracts',
    'crm.manage',
    'notifications.send',
    'workouts.read',
    'workouts.update',
    'workouts.create',
    'assessments.read',
    'assessments.create',
    'assessments.update',
    'progress.read',
    'progress.create',
    'exercises.read',
    'exercises.manage'
  );

-- Reception: list purchases + request only (admin approves/receives)
insert into public.role_permissions (role_id, permission_id)
select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', p.id
from public.permissions p
where p.code in ('purchases.read', 'purchases.request')
on conflict do nothing;

update public.roles
set
  name = 'Recepcionista',
  description = 'Atendimento, alunos, check-in, visualização comercial e solicitação de compras — sem treinos, financeiro nem aprovação de compra'
where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4'
  and company_id is null;
