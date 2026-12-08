begin;

create table public.request_document_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  instructions text check (instructions is null or length(instructions) <= 2000),
  due_date date,
  status text not null default 'offen'
    check (status in ('offen', 'eingereicht', 'akzeptiert', 'erneut_einreichen')),
  submitted_file_id uuid references public.uploaded_files(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index request_document_requests_request_created_idx
  on public.request_document_requests (request_id, created_at desc);

alter table public.request_document_requests enable row level security;

revoke all on public.request_document_requests from public, anon, authenticated;
grant select, insert, update on public.request_document_requests to authenticated;

create policy request_document_requests_admin_all
  on public.request_document_requests
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy request_document_requests_customer_select
  on public.request_document_requests
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.service_requests r
      where r.id = request_document_requests.request_id
        and r.user_id = auth.uid()
    )
  );

create policy request_document_requests_customer_submit
  on public.request_document_requests
  for update
  to authenticated
  using (
    status in ('offen', 'erneut_einreichen')
    and exists (
      select 1
      from public.service_requests r
      where r.id = request_document_requests.request_id
        and r.user_id = auth.uid()
        and r.status <> 'Abgeschlossen'
    )
  )
  with check (
    status = 'eingereicht'
    and submitted_file_id is not null
    and exists (
      select 1
      from public.service_requests r
      join public.uploaded_files f
        on f.request_id = r.id
       and f.user_id = r.user_id
      where r.id = request_document_requests.request_id
        and r.user_id = auth.uid()
        and r.status <> 'Abgeschlossen'
        and f.id = request_document_requests.submitted_file_id
    )
  );

-- Führt die Datenbankoperation „guard_request_document_request_updates" aus.
create or replace function public.guard_request_document_request_updates()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if (to_jsonb(new) - array['status', 'submitted_file_id'])
      is distinct from (to_jsonb(old) - array['status', 'submitted_file_id'])
    then
      raise exception 'Customers may only submit a file for their own document request.'
        using errcode = '42501';
    end if;

    if new.status <> 'eingereicht'
      or new.submitted_file_id is null
      or not exists (
        select 1
        from public.uploaded_files f
        where f.id = new.submitted_file_id
          and f.request_id = new.request_id
          and f.user_id = auth.uid()
      )
    then
      raise exception 'A submitted file must belong to the customer and request.'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_request_document_request_updates() from public, anon, authenticated;

create trigger request_document_requests_guard_update
before update on public.request_document_requests
for each row execute function public.guard_request_document_request_updates();

-- Führt die Datenbankoperation „notify_request_document_request_change" aus.
create or replace function public.notify_request_document_request_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_owner_id uuid;
begin
  select r.user_id
    into request_owner_id
    from public.service_requests r
   where r.id = new.request_id;

  if tg_op = 'INSERT' then
    if exists (
      select 1
      from public.service_requests r
      where r.id = new.request_id
        and r.status = 'Abgeschlossen'
    ) then
      raise exception 'Cannot request documents for a completed service request.'
        using errcode = '22023';
    end if;

    update public.service_requests
       set status = 'Rückfrage',
           updated_at = now()
     where id = new.request_id
       and status <> 'Abgeschlossen';

    insert into public.notifications (user_id, title, message, type, link, request_id)
    values (
      request_owner_id,
      'Unterlage benötigt',
      'Bitte reichen Sie die angeforderte Unterlage ein: ' || new.title,
      'warning',
      '/requests/' || new.request_id::text,
      new.request_id
    );

    insert into public.request_events (request_id, event_type, event_label, metadata, visible_to_user)
    values (
      new.request_id,
      'document_requested',
      'Unterlage angefordert: ' || new.title,
      jsonb_build_object('document_request_id', new.id, 'due_date', new.due_date),
      true
    );
  elsif new.status is distinct from old.status then
    if new.status = 'eingereicht' then
      insert into public.request_events (request_id, event_type, event_label, metadata, visible_to_user)
      values (
        new.request_id,
        'document_submitted',
        'Unterlage nachgereicht: ' || new.title,
        jsonb_build_object(
          'document_request_id', new.id,
          'file_id', new.submitted_file_id
        ),
        true
      );
    elsif new.status in ('akzeptiert', 'erneut_einreichen') then
      insert into public.notifications (user_id, title, message, type, link, request_id)
      values (
        request_owner_id,
        case when new.status = 'akzeptiert' then 'Unterlage geprüft' else 'Bitte Unterlage erneut einreichen' end,
        case
          when new.status = 'akzeptiert' then 'Die angeforderte Unterlage wurde akzeptiert: ' || new.title
          else 'Bitte prüfen Sie die Rückmeldung und reichen Sie die Unterlage erneut ein: ' || new.title
        end || case when coalesce(new.review_note, '') <> '' then ' – ' || new.review_note else '' end,
        case when new.status = 'akzeptiert' then 'success' else 'warning' end,
        '/requests/' || new.request_id::text,
        new.request_id
      );

      insert into public.request_events (request_id, event_type, event_label, metadata, visible_to_user)
      values (
        new.request_id,
        case when new.status = 'akzeptiert' then 'document_accepted' else 'document_revision_requested' end,
        case
          when new.status = 'akzeptiert' then 'Unterlage akzeptiert: ' || new.title
          else 'Erneute Einreichung angefordert: ' || new.title
        end,
        jsonb_build_object(
          'document_request_id', new.id,
          'review_note', new.review_note
        ),
        true
      );
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_request_document_request_change() from public, anon, authenticated;

create trigger request_document_requests_notify_change
after insert or update of status on public.request_document_requests
for each row execute function public.notify_request_document_request_change();

create policy request_document_requests_agb_acceptance_required
  on public.request_document_requests
  as restrictive
  for all
  to authenticated
  using (public.is_admin() or public.has_current_agb_acceptance())
  with check (public.is_admin() or public.has_current_agb_acceptance());

commit;
