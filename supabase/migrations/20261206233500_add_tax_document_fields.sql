alter table public.uploaded_files
  add column if not exists invoice_number text,
  add column if not exists document_date date,
  add column if not exists gross_amount numeric(12,2),
  add column if not exists net_amount numeric(12,2),
  add column if not exists tax_amount numeric(12,2),
  add column if not exists tax_rate numeric(5,2),
  add column if not exists vendor_name text,
  add column if not exists payment_date date,
  add column if not exists payment_method text,
  add column if not exists purpose text,
  add column if not exists account_number text,
  add column if not exists contra_account text,
  add column if not exists business_share numeric(5,2) default 100,
  add column if not exists vat_deductible boolean default true,
  add column if not exists private_share numeric(5,2) default 0,
  add column if not exists document_status text not null default 'offen',
  add column if not exists reviewed_by uuid references public.profiles(id),
  add column if not exists review_notes text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.uploaded_files
  drop constraint if exists uploaded_files_document_status_check,
  add constraint uploaded_files_document_status_check
  check (document_status in ('offen', 'geprueft', 'beanstandet', 'uebernommen', 'archiviert'));

alter table public.uploaded_files
  drop constraint if exists uploaded_files_business_share_check,
  add constraint uploaded_files_business_share_check
  check (business_share between 0 and 100);

alter table public.uploaded_files
  drop constraint if exists uploaded_files_private_share_check,
  add constraint uploaded_files_private_share_check
  check (private_share between 0 and 100);

alter table public.uploaded_files
  drop constraint if exists uploaded_files_tax_rate_check,
  add constraint uploaded_files_tax_rate_check
  check (tax_rate is null or tax_rate between 0 and 100);

create index if not exists uploaded_files_document_date_idx
  on public.uploaded_files(document_date);

create index if not exists uploaded_files_document_status_idx
  on public.uploaded_files(document_status);

create index if not exists uploaded_files_vendor_name_idx
  on public.uploaded_files(vendor_name);

create index if not exists uploaded_files_invoice_number_idx
  on public.uploaded_files(invoice_number);

-- Führt die Datenbankoperation „set_uploaded_files_updated_at" aus.
create or replace function public.set_uploaded_files_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists uploaded_files_set_updated_at on public.uploaded_files;
create trigger uploaded_files_set_updated_at
before update on public.uploaded_files
for each row execute function public.set_uploaded_files_updated_at();
