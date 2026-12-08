begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'customer-exports',
  'customer-exports',
  false,
  104857600,
  array['application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.customer_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  export_run_id uuid references public.export_runs(id) on delete set null,
  file_name text not null,
  storage_path text not null unique,
  file_size bigint not null check (file_size > 0),
  checksum_sha256 text not null,
  file_count integer not null check (file_count > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists customer_deliveries_user_created_idx
  on public.customer_deliveries (user_id, created_at desc);

alter table public.customer_deliveries enable row level security;

drop policy if exists customer_deliveries_read_own_or_admin on public.customer_deliveries;
create policy customer_deliveries_read_own_or_admin
  on public.customer_deliveries
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists customer_deliveries_insert_admin on public.customer_deliveries;
create policy customer_deliveries_insert_admin
  on public.customer_deliveries
  for insert
  to authenticated
  with check (public.is_admin() and created_by = auth.uid());

grant select, insert on public.customer_deliveries to authenticated;

drop policy if exists customer_exports_upload_admin on storage.objects;
create policy customer_exports_upload_admin
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'customer-exports' and public.is_admin());

drop policy if exists customer_exports_read_own_or_admin on storage.objects;
create policy customer_exports_read_own_or_admin
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'customer-exports'
    and (
      public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists customer_exports_delete_admin on storage.objects;
create policy customer_exports_delete_admin
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'customer-exports' and public.is_admin());

drop policy if exists customer_exports_agb_acceptance_required on storage.objects;
create policy customer_exports_agb_acceptance_required
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (
    bucket_id <> 'customer-exports'
    or public.is_admin()
    or public.has_current_agb_acceptance()
  )
  with check (
    bucket_id <> 'customer-exports'
    or public.is_admin()
    or public.has_current_agb_acceptance()
  );

drop policy if exists customer_deliveries_agb_acceptance_required on public.customer_deliveries;
create policy customer_deliveries_agb_acceptance_required
  on public.customer_deliveries
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

commit;
