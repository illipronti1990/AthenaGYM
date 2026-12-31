-- Reception can soft-delete students (list + profile actions)

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.slug = 'reception'
  and r.deleted_at is null
  and p.code = 'students.delete'
  and p.deleted_at is null
on conflict do nothing;
