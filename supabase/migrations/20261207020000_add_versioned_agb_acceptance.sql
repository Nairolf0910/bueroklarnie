begin;

-- Keep this version in sync with src/lib/legal.ts and the public AGB pages.
alter table public.profiles
  add column if not exists customer_type text;

alter table public.profiles
  drop constraint if exists profiles_customer_type_check;

alter table public.profiles
  add constraint profiles_customer_type_check
  check (customer_type is null or customer_type in ('b2b', 'b2c'));

-- Führt die Datenbankoperation „guard_customer_type_update" aus.
create or replace function public.guard_customer_type_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null
    and new.customer_type is distinct from old.customer_type
    and not public.is_admin()
  then
    raise exception 'Only an administrator may assign a customer type.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_customer_type_update on public.profiles;
create trigger profiles_guard_customer_type_update
before update on public.profiles
for each row execute function public.guard_customer_type_update();

create table if not exists public.agb_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_type text not null check (customer_type in ('b2b', 'b2c')),
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, customer_type, terms_version)
);

create index if not exists agb_acceptances_user_accepted_at_idx
  on public.agb_acceptances (user_id, accepted_at desc);

alter table public.agb_acceptances enable row level security;

drop policy if exists agb_acceptances_admin_read on public.agb_acceptances;
create policy agb_acceptances_admin_read
  on public.agb_acceptances
  for select
  to authenticated
  using (public.is_admin());

revoke all on table public.agb_acceptances from public, anon, authenticated;
grant select on table public.agb_acceptances to authenticated;

-- Führt die Datenbankoperation „has_current_agb_acceptance" aus.
create or replace function public.has_current_agb_acceptance()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.agb_acceptances a
      on a.user_id = p.id
     and a.customer_type = p.customer_type
     and a.terms_version = '2026-12-07-v1'
    where p.id = auth.uid()
  );
$$;

revoke all on function public.has_current_agb_acceptance() from public, anon;
grant execute on function public.has_current_agb_acceptance() to authenticated;

-- Führt die Datenbankoperation „accept_current_agb" aus.
create or replace function public.accept_current_agb()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_customer_type text;
  v_accepted_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.'
      using errcode = '42501';
  end if;

  select p.customer_type
    into v_customer_type
    from public.profiles p
   where p.id = v_user_id;

  if v_customer_type is null then
    raise exception 'A customer type must be assigned before accepting the terms.'
      using errcode = '22023';
  end if;

  insert into public.agb_acceptances (user_id, customer_type, terms_version)
  values (v_user_id, v_customer_type, '2026-12-07-v1')
  on conflict (user_id, customer_type, terms_version) do nothing;

  select a.accepted_at
    into v_accepted_at
    from public.agb_acceptances a
   where a.user_id = v_user_id
     and a.customer_type = v_customer_type
     and a.terms_version = '2026-12-07-v1';

  return v_accepted_at;
end;
$$;

revoke all on function public.accept_current_agb() from public, anon;
grant execute on function public.accept_current_agb() to authenticated;

-- Ermittelt die Kennzahlen für das Admin-Dashboard.
create or replace function public.get_dashboard_stats(p_user_id uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  result json;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.'
      using errcode = '42501';
  end if;

  if auth.uid() <> p_user_id and not public.is_admin() then
    raise exception 'Access denied.'
      using errcode = '42501';
  end if;

  if not public.is_admin() and not public.has_current_agb_acceptance() then
    raise exception 'Current AGB acceptance is required.'
      using errcode = '42501';
  end if;

  select json_build_object(
    'total_requests', (select count(*) from public.service_requests where user_id = p_user_id),
    'completed_requests', (select count(*) from public.service_requests where user_id = p_user_id and status = 'Abgeschlossen'),
    'pending_requests', (select count(*) from public.service_requests where user_id = p_user_id and status in ('Eingegangen', 'In Prüfung', 'Rückfrage')),
    'total_files', (select count(*) from public.uploaded_files where user_id = p_user_id)
  )
  into result;

  return result;
end;
$$;

revoke all on function public.get_dashboard_stats(uuid) from public, anon;
grant execute on function public.get_dashboard_stats(uuid) to authenticated;

drop policy if exists agb_acceptance_required on public.service_requests;
create policy agb_acceptance_required
  on public.service_requests
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.uploaded_files;
create policy agb_acceptance_required
  on public.uploaded_files
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.notes;
create policy agb_acceptance_required
  on public.notes
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.request_messages;
create policy agb_acceptance_required
  on public.request_messages
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.request_events;
create policy agb_acceptance_required
  on public.request_events
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.notifications;
create policy agb_acceptance_required
  on public.notifications
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.activity_log;
create policy agb_acceptance_required
  on public.activity_log
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.audit_logs;
create policy agb_acceptance_required
  on public.audit_logs
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.accounting_import_runs;
create policy agb_acceptance_required
  on public.accounting_import_runs
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.accounting_entries;
create policy agb_acceptance_required
  on public.accounting_entries
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.export_runs;
create policy agb_acceptance_required
  on public.export_runs
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.export_run_events;
create policy agb_acceptance_required
  on public.export_run_events
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists agb_acceptance_required on public.file_access_log;
create policy agb_acceptance_required
  on public.file_access_log
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

drop policy if exists documents_agb_acceptance_required on storage.objects;
create policy documents_agb_acceptance_required
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (
    bucket_id <> 'documents'
    or public.is_admin()
    or public.has_current_agb_acceptance()
  )
  with check (
    bucket_id <> 'documents'
    or public.is_admin()
    or public.has_current_agb_acceptance()
  );

commit;
