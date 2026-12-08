begin;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id),
  subject_user_id uuid not null references auth.users(id),
  action text not null,
  entity_type text not null check (entity_type in ('uploaded_file', 'export_run')),
  entity_id uuid not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_subject_created_idx
  on public.audit_logs(subject_user_id, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs(entity_type, entity_id, created_at desc);

alter table public.uploaded_files
  add column if not exists original_sha256 text;

alter table public.uploaded_files
  drop constraint if exists uploaded_files_original_sha256_check,
  add constraint uploaded_files_original_sha256_check
    check (original_sha256 is null or original_sha256 ~ '^[0-9a-f]{64}$');

alter table public.uploaded_files
  drop constraint if exists uploaded_files_document_status_check,
  add constraint uploaded_files_document_status_check
    check (document_status in ('offen', 'geprueft', 'beanstandet', 'uebernommen', 'archiviert', 'storniert'));

-- Führt die Datenbankoperation „guard_uploaded_file_original" aus.
create or replace function public.guard_uploaded_file_original()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.original_sha256 is null or new.original_sha256 !~ '^[0-9a-f]{64}$' then
      raise exception 'A valid SHA-256 hash is required for every uploaded file.';
    end if;
    if split_part(coalesce(new.file_path, ''), '/', 1) <> new.user_id::text then
      raise exception 'The storage path must be inside the owning user folder.';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.user_id is distinct from old.user_id
    or new.request_id is distinct from old.request_id
    or new.file_name is distinct from old.file_name
    or new.file_path is distinct from old.file_path
    or new.file_type is distinct from old.file_type
    or new.file_size is distinct from old.file_size
    or new.original_sha256 is distinct from old.original_sha256
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Original file identity and SHA-256 hash are immutable.';
  end if;

  if not public.is_admin()
    and coalesce(auth.role(), '') <> 'service_role'
  then
    if old.user_id <> auth.uid()
      or (to_jsonb(new) - array['document_status', 'updated_at'])
        is distinct from (to_jsonb(old) - array['document_status', 'updated_at'])
    then
      raise exception 'Customers may only change the status of their own files.';
    end if;
    if new.document_status not in ('archiviert', 'storniert') then
      raise exception 'Customers may only archive or cancel their own files.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists uploaded_files_guard_original on public.uploaded_files;
create trigger uploaded_files_guard_original
before insert or update on public.uploaded_files
for each row execute function public.guard_uploaded_file_original();

-- Führt die Datenbankoperation „audit_uploaded_file_change" aus.
create or replace function public.audit_uploaded_file_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_id uuid;
begin
  actor_id := coalesce(auth.uid(), new.user_id);

  if tg_op = 'INSERT' then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, entity_type, entity_id, details)
    values (
      actor_id, new.user_id, 'upload_created', 'uploaded_file', new.id,
      jsonb_build_object(
        'file_name', new.file_name,
        'file_size', new.file_size,
        'request_id', new.request_id,
        'sha256', new.original_sha256
      )
    );
    return new;
  end if;

  if old.category is distinct from new.category then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, entity_type, entity_id, details)
    values (
      actor_id, new.user_id, 'category_changed', 'uploaded_file', new.id,
      jsonb_build_object('old_category', old.category, 'new_category', new.category)
    );
  end if;

  if old.document_status is distinct from new.document_status then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, entity_type, entity_id, details)
    values (
      actor_id, new.user_id, 'document_status_changed', 'uploaded_file', new.id,
      jsonb_build_object('old_status', old.document_status, 'new_status', new.document_status)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists uploaded_files_audit_change on public.uploaded_files;
create trigger uploaded_files_audit_change
after insert or update on public.uploaded_files
for each row execute function public.audit_uploaded_file_change();

-- Führt die Datenbankoperation „audit_export_run_change" aus.
create or replace function public.audit_export_run_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_id uuid;
begin
  actor_id := coalesce(auth.uid(), new.admin_user_id);

  if tg_op = 'INSERT' then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, entity_type, entity_id, details)
    values (
      actor_id, new.user_id, 'export_started', 'export_run', new.id,
      jsonb_build_object(
        'status', new.status,
        'file_name', new.file_name,
        'file_count', new.file_count,
        'request_id', new.request_id
      )
    );
  elsif old.status is distinct from new.status then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, entity_type, entity_id, details)
    values (
      actor_id, new.user_id, 'export_status_changed', 'export_run', new.id,
      jsonb_build_object(
        'old_status', old.status,
        'new_status', new.status,
        'file_name', new.file_name,
        'file_count', new.file_count,
        'output_checksum', new.output_checksum
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists export_runs_audit_change on public.export_runs;
create trigger export_runs_audit_change
after insert or update on public.export_runs
for each row execute function public.audit_export_run_change();

alter table public.audit_logs enable row level security;
drop policy if exists audit_logs_read_related on public.audit_logs;
create policy audit_logs_read_related
on public.audit_logs for select to authenticated
using (public.is_admin() or subject_user_id = auth.uid());

revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;
revoke all on function public.audit_uploaded_file_change() from public, anon, authenticated;
revoke all on function public.audit_export_run_change() from public, anon, authenticated;
revoke all on function public.guard_uploaded_file_original() from public, anon, authenticated;

drop policy if exists uploaded_files_own_delete on public.uploaded_files;
drop policy if exists uploaded_files_own_status_update on public.uploaded_files;
create policy uploaded_files_own_status_update
on public.uploaded_files for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists uploaded_files_admin_all on public.uploaded_files;
drop policy if exists uploaded_files_admin_select on public.uploaded_files;
drop policy if exists uploaded_files_admin_update on public.uploaded_files;
create policy uploaded_files_admin_select
on public.uploaded_files for select to authenticated
using (public.is_admin());
create policy uploaded_files_admin_update
on public.uploaded_files for update to authenticated
using (public.is_admin())
with check (public.is_admin());

revoke delete on public.uploaded_files from anon, authenticated;
grant select, insert, update on public.uploaded_files to authenticated;

do $$
declare
  table_name text;
begin
  for table_name in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end;
$$;

commit;
