-- Access codes for first login / password setup (Resend). Expires in 15 minutes.

alter table public.profiles
  add column if not exists must_set_password boolean not null default false;

create table if not exists public.access_codes (
  id uuid primary key default gen_random_uuid(),
  email varchar(160) not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid references public.companies(id),
  purpose varchar(20) not null default 'invite'
    check (purpose in ('invite', 'resend')),
  code_hash varchar(64) not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_access_codes_email_open
  on public.access_codes (email, created_at desc)
  where used_at is null;

create index if not exists idx_access_codes_expires
  on public.access_codes (expires_at)
  where used_at is null;

create index if not exists idx_access_codes_user
  on public.access_codes (user_id, created_at desc);

alter table public.access_codes enable row level security;

-- No client policies: only service role (API) reads/writes these rows.
drop policy if exists access_codes_deny_all on public.access_codes;
create policy access_codes_deny_all on public.access_codes
  for all using (false) with check (false);

revoke all on table public.access_codes from anon, authenticated;
