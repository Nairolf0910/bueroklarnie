begin;

create sequence if not exists public.accounting_receipt_number_seq;

alter table public.uploaded_files
  add column if not exists receipt_number text,
  add column if not exists accounting_type text;

alter table public.uploaded_files
  disable trigger uploaded_files_guard_original;

update public.uploaded_files
set receipt_number = 'BK-' || to_char(coalesce(created_at, now()), 'YYYY') || '-'
  || lpad(nextval('public.accounting_receipt_number_seq')::text, 6, '0')
where receipt_number is null;

alter table public.uploaded_files
  enable trigger uploaded_files_guard_original;

alter table public.uploaded_files
  alter column receipt_number set not null,
  drop constraint if exists uploaded_files_accounting_type_check,
  add constraint uploaded_files_accounting_type_check
    check (accounting_type is null or accounting_type in ('einnahme', 'ausgabe'));
alter table public.uploaded_files alter column vat_deductible drop default;

create unique index if not exists uploaded_files_user_receipt_number_idx
  on public.uploaded_files(user_id, receipt_number);

create table if not exists public.accounting_import_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  admin_user_id uuid not null references public.profiles(id),
  source_file_name text not null,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'gestartet'
    check (status in ('gestartet', 'fertig', 'teilweise', 'fehler')),
  rows_total integer not null default 0 check (rows_total >= 0),
  rows_created integer not null default 0 check (rows_created >= 0),
  rows_updated integer not null default 0 check (rows_updated >= 0),
  rows_rejected integer not null default 0 check (rows_rejected >= 0),
  result_summary jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists accounting_import_runs_user_created_idx
  on public.accounting_import_runs(user_id, created_at desc);
create unique index if not exists accounting_import_runs_id_user_idx
  on public.accounting_import_runs(id, user_id);

create table if not exists public.accounting_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  created_by uuid not null references public.profiles(id),
  import_run_id uuid not null,
  receipt_number text not null,
  source_reference text,
  entry_type text not null check (entry_type in ('einnahme', 'ausgabe')),
  invoice_number text,
  document_date date not null,
  payment_date date,
  vendor_name text,
  purpose text,
  category text,
  gross_amount numeric(12,2),
  net_amount numeric(12,2),
  tax_amount numeric(12,2),
  tax_rate numeric(5,2),
  account_number text,
  contra_account text,
  payment_method text,
  business_share numeric(5,2) not null default 100
    check (business_share between 0 and 100),
  vat_deductible boolean,
  source_file_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounting_entries_amount_check
    check (gross_amount is not null or net_amount is not null),
  constraint accounting_entries_tax_rate_check
    check (tax_rate is null or tax_rate between 0 and 100),
  constraint accounting_entries_import_user_fk
    foreign key (import_run_id, user_id)
    references public.accounting_import_runs(id, user_id)
);

create index if not exists accounting_entries_user_date_idx
  on public.accounting_entries(user_id, document_date);
create unique index if not exists accounting_entries_user_receipt_number_idx
  on public.accounting_entries(user_id, receipt_number);
alter table public.accounting_entries
  alter column vat_deductible drop not null,
  alter column vat_deductible drop default;

alter table public.audit_logs
  drop constraint if exists audit_logs_entity_type_check,
  add constraint audit_logs_entity_type_check
    check (entity_type in ('uploaded_file', 'export_run', 'accounting_entry', 'accounting_import'));

-- Führt die Datenbankoperation „assign_accounting_receipt_number" aus.
create or replace function public.assign_accounting_receipt_number()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.receipt_number is null or btrim(new.receipt_number) = '' then
    new.receipt_number := 'BK-' || to_char(now(), 'YYYY') || '-'
      || lpad(nextval('public.accounting_receipt_number_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists uploaded_files_assign_receipt_number on public.uploaded_files;
create trigger uploaded_files_assign_receipt_number
before insert on public.uploaded_files
for each row execute function public.assign_accounting_receipt_number();

drop trigger if exists accounting_entries_assign_receipt_number on public.accounting_entries;
create trigger accounting_entries_assign_receipt_number
before insert on public.accounting_entries
for each row execute function public.assign_accounting_receipt_number();

-- Führt die Datenbankoperation „prevent_accounting_receipt_number_change" aus.
create or replace function public.prevent_accounting_receipt_number_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.receipt_number is distinct from old.receipt_number then
    raise exception 'Receipt numbers are immutable.';
  end if;
  return new;
end;
$$;

drop trigger if exists uploaded_files_receipt_number_immutable on public.uploaded_files;
create trigger uploaded_files_receipt_number_immutable
before update of receipt_number on public.uploaded_files
for each row execute function public.prevent_accounting_receipt_number_change();

drop trigger if exists accounting_entries_receipt_number_immutable on public.accounting_entries;
create trigger accounting_entries_receipt_number_immutable
before update of receipt_number on public.accounting_entries
for each row execute function public.prevent_accounting_receipt_number_change();

-- Führt die Datenbankoperation „set_accounting_entry_updated_at" aus.
create or replace function public.set_accounting_entry_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists accounting_entries_set_updated_at on public.accounting_entries;
create trigger accounting_entries_set_updated_at
before update on public.accounting_entries
for each row execute function public.set_accounting_entry_updated_at();

-- Führt die Datenbankoperation „audit_accounting_entry_change" aus.
create or replace function public.audit_accounting_entry_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_id uuid;
begin
  actor_id := coalesce(auth.uid(), new.created_by);

  insert into public.audit_logs (
    actor_user_id, subject_user_id, action, entity_type, entity_id, details
  )
  values (
    actor_id,
    new.user_id,
    case when tg_op = 'INSERT' then 'accounting_entry_imported' else 'accounting_entry_updated' end,
    'accounting_entry',
    new.id,
    jsonb_build_object(
      'receipt_number', new.receipt_number,
      'import_run_id', new.import_run_id,
      'entry_type', new.entry_type,
      'document_date', new.document_date,
      'gross_amount', new.gross_amount,
      'net_amount', new.net_amount,
      'tax_amount', new.tax_amount,
      'source_file_name', new.source_file_name,
      'operation', tg_op
    )
  );
  return new;
end;
$$;

drop trigger if exists accounting_entries_audit_change on public.accounting_entries;
create trigger accounting_entries_audit_change
after insert or update on public.accounting_entries
for each row execute function public.audit_accounting_entry_change();

-- Führt die Datenbankoperation „audit_uploaded_file_accounting_change" aus.
create or replace function public.audit_uploaded_file_accounting_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if row(
    old.accounting_type, old.invoice_number, old.document_date, old.payment_date,
    old.vendor_name, old.purpose, old.category, old.gross_amount, old.net_amount,
    old.tax_amount, old.tax_rate, old.business_share, old.vat_deductible,
    old.account_number, old.contra_account, old.payment_method
  ) is distinct from row(
    new.accounting_type, new.invoice_number, new.document_date, new.payment_date,
    new.vendor_name, new.purpose, new.category, new.gross_amount, new.net_amount,
    new.tax_amount, new.tax_rate, new.business_share, new.vat_deductible,
    new.account_number, new.contra_account, new.payment_method
  ) then
    insert into public.audit_logs (
      actor_user_id, subject_user_id, action, entity_type, entity_id, details
    )
    values (
      coalesce(auth.uid(), new.user_id),
      new.user_id,
      'accounting_metadata_changed',
      'uploaded_file',
      new.id,
      jsonb_build_object(
        'old', jsonb_build_object(
          'accounting_type', old.accounting_type,
          'invoice_number', old.invoice_number,
          'document_date', old.document_date,
          'gross_amount', old.gross_amount,
          'net_amount', old.net_amount,
          'tax_amount', old.tax_amount,
          'tax_rate', old.tax_rate,
          'vendor_name', old.vendor_name,
          'purpose', old.purpose,
          'category', old.category,
          'business_share', old.business_share,
          'vat_deductible', old.vat_deductible
        ),
        'new', jsonb_build_object(
          'accounting_type', new.accounting_type,
          'invoice_number', new.invoice_number,
          'document_date', new.document_date,
          'gross_amount', new.gross_amount,
          'net_amount', new.net_amount,
          'tax_amount', new.tax_amount,
          'tax_rate', new.tax_rate,
          'vendor_name', new.vendor_name,
          'purpose', new.purpose,
          'category', new.category,
          'business_share', new.business_share,
          'vat_deductible', new.vat_deductible
        )
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists uploaded_files_audit_accounting_change on public.uploaded_files;
create trigger uploaded_files_audit_accounting_change
after update on public.uploaded_files
for each row execute function public.audit_uploaded_file_accounting_change();

-- Führt die Datenbankoperation „audit_accounting_import_run_change" aus.
create or replace function public.audit_accounting_import_run_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.audit_logs (
    actor_user_id, subject_user_id, action, entity_type, entity_id, details
  )
  values (
    coalesce(auth.uid(), new.admin_user_id),
    new.user_id,
    case when tg_op = 'INSERT' then 'accounting_import_started' else 'accounting_import_status_changed' end,
    'accounting_import',
    new.id,
    jsonb_build_object(
      'source_file_name', new.source_file_name,
      'source_sha256', new.source_sha256,
      'status', new.status,
      'rows_total', new.rows_total,
      'rows_created', new.rows_created,
      'rows_updated', new.rows_updated,
      'rows_rejected', new.rows_rejected
    )
  );
  return new;
end;
$$;

drop trigger if exists accounting_import_runs_audit_change on public.accounting_import_runs;
create trigger accounting_import_runs_audit_change
after insert or update on public.accounting_import_runs
for each row execute function public.audit_accounting_import_run_change();

alter table public.accounting_import_runs enable row level security;
drop policy if exists accounting_import_runs_admin_all on public.accounting_import_runs;
create policy accounting_import_runs_admin_all
on public.accounting_import_runs for all to authenticated
using (public.is_admin())
with check (public.is_admin());

alter table public.accounting_entries enable row level security;
drop policy if exists accounting_entries_admin_all on public.accounting_entries;
create policy accounting_entries_admin_all
on public.accounting_entries for all to authenticated
using (public.is_admin())
with check (public.is_admin());

revoke all on public.accounting_import_runs from anon, authenticated;
grant select, insert, update on public.accounting_import_runs to authenticated;
revoke delete on public.accounting_import_runs from anon, authenticated;
revoke all on public.accounting_entries from anon, authenticated;
grant select, insert, update on public.accounting_entries to authenticated;
revoke delete on public.accounting_entries from anon, authenticated;

revoke all on function public.assign_accounting_receipt_number() from public, anon, authenticated;
revoke all on function public.prevent_accounting_receipt_number_change() from public, anon, authenticated;
revoke all on function public.set_accounting_entry_updated_at() from public, anon, authenticated;
revoke all on function public.audit_accounting_entry_change() from public, anon, authenticated;
revoke all on function public.audit_uploaded_file_accounting_change() from public, anon, authenticated;
revoke all on function public.audit_accounting_import_run_change() from public, anon, authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    for table_name in
      select name
      from (values ('accounting_entries'), ('accounting_import_runs')) as tables(name)
      where not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = name
      )
    loop
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end loop;
  end if;
end;
$$;

commit;
