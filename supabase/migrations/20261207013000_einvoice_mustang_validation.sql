begin;

alter table public.uploaded_files
  add column if not exists e_invoice_status text not null default 'offen',
  add column if not exists e_invoice_profile text,
  add column if not exists e_invoice_report jsonb not null default '{}'::jsonb,
  add column if not exists e_invoice_processed_at timestamptz;

alter table public.uploaded_files
  drop constraint if exists uploaded_files_e_invoice_status_check,
  add constraint uploaded_files_e_invoice_status_check
    check (e_invoice_status in ('offen', 'laufend', 'gueltig', 'ungueltig', 'kein_xml', 'fehler'));

-- Führt die Datenbankoperation „audit_uploaded_file_einvoice_change" aus.
create or replace function public.audit_uploaded_file_einvoice_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if row(
    old.e_invoice_status,
    old.e_invoice_profile,
    old.e_invoice_report,
    old.e_invoice_processed_at
  ) is distinct from row(
    new.e_invoice_status,
    new.e_invoice_profile,
    new.e_invoice_report,
    new.e_invoice_processed_at
  ) then
    insert into public.audit_logs (
      actor_user_id, subject_user_id, action, entity_type, entity_id, details
    )
    values (
      coalesce(auth.uid(), new.user_id),
      new.user_id,
      'einvoice_validation_changed',
      'uploaded_file',
      new.id,
      jsonb_build_object(
        'status', new.e_invoice_status,
        'profile', new.e_invoice_profile,
        'report', new.e_invoice_report,
        'processed_at', new.e_invoice_processed_at
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists uploaded_files_audit_einvoice_change on public.uploaded_files;
create trigger uploaded_files_audit_einvoice_change
after update on public.uploaded_files
for each row execute function public.audit_uploaded_file_einvoice_change();

revoke all on function public.audit_uploaded_file_einvoice_change() from public, anon, authenticated;

commit;
