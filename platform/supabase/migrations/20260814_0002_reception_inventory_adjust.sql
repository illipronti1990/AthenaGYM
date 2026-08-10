-- Reception may run physical inventory counts (start + close/adjust)

insert into public.role_permissions (role_id, permission_id)
select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4', p.id
from public.permissions p
where p.code = 'inventory.adjust'
on conflict do nothing;

update public.roles
set description = 'Atendimento, alunos, check-in, inventário físico, visualização comercial e solicitação de compras — sem financeiro nem aprovação de compra'
where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4'
  and company_id is null;
