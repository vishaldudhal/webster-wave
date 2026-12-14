create table if not exists public.integration_vaults (
  vault_id text primary key,
  encrypted_payload text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.integration_vaults enable row level security;

revoke all on table public.integration_vaults from anon, authenticated;
grant select, insert, update, delete on table public.integration_vaults to service_role;

comment on table public.integration_vaults is
  'Server-only encrypted WAVE integration credentials. No browser role has access.';
