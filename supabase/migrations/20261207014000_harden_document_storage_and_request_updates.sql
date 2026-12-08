begin;

do $$
begin
  update storage.buckets
  set public = false
  where id = 'documents';

  if not found then
    raise exception 'Expected the documents storage bucket to exist.';
  end if;
end;
$$;

drop policy if exists "storage_delete_own_folder" on storage.objects;
drop policy if exists "storage_delete_own" on storage.objects;
drop policy if exists "Users can delete own files" on storage.objects;
drop policy if exists "documents_delete_own_objects" on storage.objects;
drop policy if exists "storage_update_own_folder" on storage.objects;
drop policy if exists "documents_update_own_objects" on storage.objects;

-- Führt die Datenbankoperation „guard_customer_service_request_updates" aus.
create or replace function public.guard_customer_service_request_updates()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if (to_jsonb(new) - array['title', 'description'])
      is distinct from (to_jsonb(old) - array['title', 'description'])
    then
      raise exception 'Customers may only edit the title and description of their own requests.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists service_requests_guard_customer_updates on public.service_requests;
create trigger service_requests_guard_customer_updates
before update on public.service_requests
for each row execute function public.guard_customer_service_request_updates();

commit;
