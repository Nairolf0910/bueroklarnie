create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

insert into public.workspaces (name, slug)
values ('BüroKlarNie', 'bueroklarnie')
on conflict (slug) do nothing;

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'admin' check (role in ('owner', 'admin')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.workspace_customers (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

insert into public.workspace_members (workspace_id, user_id, role)
select w.id, p.id, case when ranked.position = 1 then 'owner' else 'admin' end
from public.workspaces w
cross join (
  select id, row_number() over (order by created_at, id) as position
  from public.profiles
  where role = 'admin'
) ranked
join public.profiles p on p.id = ranked.id
where w.slug = 'bueroklarnie'
on conflict (workspace_id, user_id) do nothing;

insert into public.workspace_customers (workspace_id, user_id)
select w.id, p.id
from public.workspaces w
cross join public.profiles p
where w.slug = 'bueroklarnie'
  and coalesce(p.role, 'user') <> 'admin'
on conflict (workspace_id, user_id) do nothing;

-- Führt die Datenbankoperation „sync_bueroklarnie_workspace_profile" aus.
create or replace function public.sync_bueroklarnie_workspace_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_workspace uuid;
begin
  select id into target_workspace
  from public.workspaces
  where slug = 'bueroklarnie'
  limit 1;

  if target_workspace is null then
    return new;
  end if;

  if new.role = 'admin' then
    insert into public.workspace_members (workspace_id, user_id, role)
    values (target_workspace, new.id, 'admin')
    on conflict (workspace_id, user_id) do nothing;

    delete from public.workspace_customers
    where workspace_id = target_workspace and user_id = new.id;
  else
    insert into public.workspace_customers (workspace_id, user_id)
    values (target_workspace, new.id)
    on conflict (workspace_id, user_id) do nothing;

    delete from public.workspace_members
    where workspace_id = target_workspace and user_id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists sync_bueroklarnie_workspace_profile on public.profiles;
create trigger sync_bueroklarnie_workspace_profile
after insert or update of role on public.profiles
for each row execute function public.sync_bueroklarnie_workspace_profile();

create table if not exists public.training_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  audience text not null check (audience in ('admin', 'client')),
  completed_steps text[] not null default '{}',
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, audience)
);

create table if not exists public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  created_by uuid not null references public.profiles(id),
  status text not null default 'started'
    check (status in ('started', 'completed', 'failed', 'cancelled')),
  backup_name text not null,
  storage_path text,
  checksum text,
  encrypted_size bigint,
  table_counts jsonb not null default '{}'::jsonb,
  file_count integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists backup_runs_created_at_idx
  on public.backup_runs(created_at desc);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_customers enable row level security;
alter table public.training_progress enable row level security;
alter table public.backup_runs enable row level security;

drop policy if exists workspaces_admin_all on public.workspaces;
create policy workspaces_admin_all on public.workspaces
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists workspace_members_admin_all on public.workspace_members;
create policy workspace_members_admin_all on public.workspace_members
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists workspace_customers_admin_all on public.workspace_customers;
create policy workspace_customers_admin_all on public.workspace_customers
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists training_progress_admin_all on public.training_progress;
create policy training_progress_admin_all on public.training_progress
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists training_progress_own_all on public.training_progress;
create policy training_progress_own_all on public.training_progress
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists backup_runs_admin_all on public.backup_runs;
create policy backup_runs_admin_all on public.backup_runs
for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on
  public.workspaces,
  public.workspace_members,
  public.workspace_customers,
  public.training_progress,
  public.backup_runs
to authenticated;
