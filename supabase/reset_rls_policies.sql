-- Run the schema migrations first, including the audit/immutable-documents and accounting import/export migrations.
-- RLS policy reset for the schema in db_backup/backup_bueroklarnie.sql.
-- Run in the Supabase SQL editor as postgres. This changes policies and grants,
-- but does not delete application data or replace existing application triggers.
-- Storage object policies are intentionally managed separately in Dashboard:
-- the SQL editor role is not the owner of storage.objects on this project.

begin;

-- Delete all existing public-table policies.
do $$
declare
  policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
  end loop;
end;
$$;

-- All public tables present in the backup must be protected after the reset.
alter table public.activity_log enable row level security;
alter table public.admin_notifications enable row level security;
alter table public.auth_events enable row level security;
alter table public.blog_users enable row level security;
alter table public.comments enable row level security;
alter table public.contact_messages enable row level security;
alter table public.faq_entries enable row level security;
alter table public.file_access_log enable row level security;
alter table public.notes enable row level security;
alter table public.notifications enable row level security;
alter table public.posts enable row level security;
alter table public.pricing_plans enable row level security;
alter table public.process_steps enable row level security;
alter table public.profiles enable row level security;
alter table public.request_events enable row level security;
alter table public.request_messages enable row level security;
alter table public.request_document_requests enable row level security;
alter table public.service_requests enable row level security;
alter table public.site_settings enable row level security;
alter table public.tasks enable row level security;
alter table public.trust_items enable row level security;
alter table public.uploaded_files enable row level security;
alter table public.export_runs enable row level security;
alter table public.export_run_events enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_customers enable row level security;
alter table public.training_progress enable row level security;
alter table public.backup_runs enable row level security;
alter table public.audit_logs enable row level security;
alter table public.accounting_entries enable row level security;
alter table public.accounting_import_runs enable row level security;

-- Also protect any additional public tables not listed above.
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

-- The backup already defines this SECURITY DEFINER function. Keep its known
-- implementation, but ensure only authenticated admins can call it directly.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Remove the broad table privileges from the backup. The grants below restore
-- only the operations used by this application; RLS then filters each row.
revoke all on all tables in schema public from anon, authenticated;

-- Admins can manage every application row, including admin-only tables.
create policy activity_log_admin_all
on public.activity_log for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy admin_notifications_admin_all
on public.admin_notifications for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy auth_events_admin_all
on public.auth_events for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy blog_users_admin_all
on public.blog_users for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy comments_admin_all
on public.comments for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy contact_messages_admin_all
on public.contact_messages for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy faq_entries_admin_all
on public.faq_entries for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy file_access_log_admin_all
on public.file_access_log for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy notes_admin_all
on public.notes for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy notifications_admin_all
on public.notifications for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy posts_admin_all
on public.posts for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy pricing_plans_admin_all
on public.pricing_plans for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy process_steps_admin_all
on public.process_steps for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy profiles_admin_all
on public.profiles for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy request_events_admin_all
on public.request_events for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy request_messages_admin_all
on public.request_messages for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy service_requests_admin_all
on public.service_requests for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy request_document_requests_admin_all
on public.request_document_requests for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy site_settings_admin_all
on public.site_settings for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy tasks_admin_all
on public.tasks for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy trust_items_admin_all
on public.trust_items for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy uploaded_files_admin_select
on public.uploaded_files for select to authenticated
using (public.is_admin());

create policy uploaded_files_admin_update
on public.uploaded_files for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy export_runs_admin_all
on public.export_runs for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy export_run_events_admin_all
on public.export_run_events for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy agb_acceptances_admin_read
on public.agb_acceptances for select to authenticated
using (public.is_admin());

create policy customer_deliveries_read_own_or_admin
on public.customer_deliveries for select to authenticated
using (user_id = auth.uid() or public.is_admin());

create policy customer_deliveries_insert_admin
on public.customer_deliveries for insert to authenticated
with check (public.is_admin() and created_by = auth.uid());

create policy workspaces_admin_all
on public.workspaces for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy workspace_members_admin_all
on public.workspace_members for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy workspace_customers_admin_all
on public.workspace_customers for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy training_progress_admin_all
on public.training_progress for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy training_progress_own_all
on public.training_progress for all to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy backup_runs_admin_all
on public.backup_runs for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy accounting_entries_admin_all
on public.accounting_entries for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy accounting_import_runs_admin_all
on public.accounting_import_runs for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy audit_logs_read_related
on public.audit_logs for select to authenticated
using (public.is_admin() or subject_user_id = auth.uid());

-- Customers can access only their own profile and cannot promote themselves.
create policy profiles_own_select
on public.profiles for select to authenticated
using (id = auth.uid());

create policy profiles_own_insert
on public.profiles for insert to authenticated
with check (id = auth.uid() and coalesce(role, 'user') <> 'admin');

create policy profiles_own_update
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- Führt die Datenbankoperation „prevent_profile_role_escalation" aus.
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
    and not public.is_admin()
    and coalesce(auth.role(), '') <> 'service_role'
  then
    raise exception 'Only an admin may change a profile role.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_profile_role_escalation() from public, anon, authenticated;

drop trigger if exists prevent_profile_role_escalation on public.profiles;
create trigger prevent_profile_role_escalation
before update of role on public.profiles
for each row execute function public.prevent_profile_role_escalation();

-- Customers may create and view their own requests. They may edit request
-- details only while the request is still in its initial status.
create policy service_requests_own_select
on public.service_requests for select to authenticated
using (user_id = auth.uid());

create policy service_requests_own_insert
on public.service_requests for insert to authenticated
with check (
  user_id = auth.uid()
  and status = 'Eingegangen'
  and completed_at is null
);

create policy service_requests_own_update_initial
on public.service_requests for update to authenticated
using (user_id = auth.uid() and status = 'Eingegangen')
with check (
  user_id = auth.uid()
  and status = 'Eingegangen'
  and completed_at is null
);

create policy request_document_requests_customer_select
on public.request_document_requests for select to authenticated
using (
  exists (
    select 1 from public.service_requests
    where id = request_document_requests.request_id
      and user_id = auth.uid()
  )
);

create policy request_document_requests_customer_submit
on public.request_document_requests for update to authenticated
using (
  status in ('offen', 'erneut_einreichen')
  and exists (
    select 1 from public.service_requests
    where id = request_document_requests.request_id
      and user_id = auth.uid()
      and status <> 'Abgeschlossen'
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

-- Customers can see their file metadata and create metadata for owned files.
-- A linked request must belong to the same user.
create policy uploaded_files_own_select
on public.uploaded_files for select to authenticated
using (user_id = auth.uid());

create policy uploaded_files_own_insert
on public.uploaded_files for insert to authenticated
with check (
  user_id = auth.uid()
  and (
    request_id is null
    or exists (
      select 1
      from public.service_requests
      where id = uploaded_files.request_id
        and user_id = auth.uid()
    )
  )
  and coalesce(is_verified, false) = false
  and verified_at is null
  and verified_by is null
);

create policy uploaded_files_own_status_update
on public.uploaded_files for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- Customers may see non-internal notes for their own requests.
create policy notes_own_select
on public.notes for select to authenticated
using (
  user_id = auth.uid()
  and coalesce(is_internal, false) = false
  and exists (
    select 1
    from public.service_requests
    where id = notes.request_id
      and user_id = auth.uid()
  )
);

-- Notifications are user-owned; insertion is reserved for admins and trusted
-- database triggers.
create policy notifications_own_select
on public.notifications for select to authenticated
using (user_id = auth.uid());

create policy notifications_own_update
on public.notifications for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- Führt die Datenbankoperation „protect_user_notification_updates" aus.
create or replace function public.protect_user_notification_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin()
    and coalesce(auth.role(), '') <> 'service_role'
    and (
      new.id is distinct from old.id
      or new.user_id is distinct from old.user_id
      or new.title is distinct from old.title
      or new.message is distinct from old.message
      or new.type is distinct from old.type
      or new.link is distinct from old.link
      or new.request_id is distinct from old.request_id
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'Users may only mark their own notifications as read.';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_user_notification_updates() from public, anon, authenticated;

drop trigger if exists protect_user_notification_updates on public.notifications;
create trigger protect_user_notification_updates
before update on public.notifications
for each row execute function public.protect_user_notification_updates();

-- Auth event log: users can record and view only their own events.
create policy auth_events_own_select
on public.auth_events for select to authenticated
using (user_id = auth.uid());

create policy auth_events_own_insert
on public.auth_events for insert to authenticated
with check (user_id = auth.uid());

-- Activity/audit log: users can record and read only their own rows.
create policy activity_log_own_select
on public.activity_log for select to authenticated
using (user_id = auth.uid());

create policy activity_log_own_insert
on public.activity_log for insert to authenticated
with check (user_id = auth.uid());

create policy file_access_log_own_insert
on public.file_access_log for insert to authenticated
with check (user_id = auth.uid());

-- Customers can read public messages and events for their own requests.
create policy request_messages_own_select
on public.request_messages for select to authenticated
using (
  is_internal = false
  and exists (
    select 1
    from public.service_requests
    where id = request_messages.request_id
      and user_id = auth.uid()
  )
);

create policy request_messages_own_insert
on public.request_messages for insert to authenticated
with check (
  sender_user_id = auth.uid()
  and sender_role = 'client'
  and coalesce(is_internal, false) = false
  and exists (
    select 1
    from public.service_requests
    where id = request_messages.request_id
      and user_id = auth.uid()
  )
);

create policy request_events_own_select
on public.request_events for select to authenticated
using (
  visible_to_user = true
  and exists (
    select 1
    from public.service_requests
    where id = request_events.request_id
      and user_id = auth.uid()
  )
);

create policy request_events_own_insert
on public.request_events for insert to authenticated
with check (
  visible_to_user = true
  and exists (
    select 1
    from public.service_requests
    where id = request_events.request_id
      and user_id = auth.uid()
  )
);

-- Contact form submissions are public, but public users cannot read or change
-- messages. The table default supplies status='neu'.
create policy contact_messages_public_insert
on public.contact_messages for insert to anon, authenticated
with check (
  name is not null and name <> ''
  and email is not null and email <> ''
  and subject is not null and subject <> ''
  and message is not null and message <> ''
  and status = 'neu'
);

-- Führt die Datenbankoperation „protect_public_contact_submission" aus.
create or replace function public.protect_public_contact_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin()
    and coalesce(auth.role(), '') <> 'service_role'
    and (
      new.status is distinct from 'neu'
      or new.admin_notes is not null
      or new.admin_reply is not null
      or new.replied_at is not null
    )
  then
    raise exception 'Public contact submissions cannot set admin-only fields.';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_public_contact_submission() from public, anon, authenticated;

drop trigger if exists protect_public_contact_submission on public.contact_messages;
create trigger protect_public_contact_submission
before insert on public.contact_messages
for each row execute function public.protect_public_contact_submission();

-- Public content follows the active flags in the existing schema.
create policy faq_entries_public_select
on public.faq_entries for select to anon, authenticated
using (is_active = true);

create policy process_steps_public_select
on public.process_steps for select to anon, authenticated
using (is_active = true);

create policy trust_items_public_select
on public.trust_items for select to anon, authenticated
using (is_active = true);

create policy pricing_plans_public_select
on public.pricing_plans for select to anon, authenticated
using (is_active = true);

-- This matches the backup's existing public-read policy.
create policy site_settings_public_select
on public.site_settings for select to anon, authenticated
using (true);

-- Keep the unused blog tables private to non-admins.
create policy blog_users_deny_non_admin
on public.blog_users for all to anon, authenticated
using (false)
with check (false);

create policy comments_deny_non_admin
on public.comments for all to anon, authenticated
using (false)
with check (false);

create policy posts_deny_non_admin
on public.posts for all to anon, authenticated
using (false)
with check (false);

-- AGB consent is required for customer access, including direct API calls.
create policy agb_acceptance_required
on public.service_requests as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy request_document_requests_agb_acceptance_required
on public.request_document_requests as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.uploaded_files as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.notes as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.request_messages as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.request_events as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.notifications as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.activity_log as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.audit_logs as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.accounting_import_runs as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.accounting_entries as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.export_runs as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.export_run_events as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy agb_acceptance_required
on public.file_access_log as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

create policy customer_deliveries_agb_acceptance_required
on public.customer_deliveries as restrictive for all to authenticated
using (public.is_admin() or public.has_current_agb_acceptance())
with check (public.is_admin() or public.has_current_agb_acceptance());

-- In Supabase Dashboard > Storage, keep `documents` and `admin-backups`
-- private. Remove all existing policies for these buckets before adding these.
-- `documents`: authenticated SELECT and INSERT only, each with:
--   bucket_id = 'documents' AND (
--     public.is_admin()
--     OR (storage.foldername(name))[1] = auth.uid()::text
--   )
-- `admin-backups`: authenticated SELECT and INSERT only, each with:
--   bucket_id = 'admin-backups' AND public.is_admin()
-- Do not create UPDATE or DELETE policies. App access uses short-lived signed URLs.

-- API grants are deliberately narrower than the backup's blanket grants.
grant usage on schema public to anon, authenticated;

grant select on
  public.faq_entries,
  public.process_steps,
  public.trust_items,
  public.pricing_plans,
  public.site_settings
to anon, authenticated;

grant insert (name, email, subject, message)
on public.contact_messages to anon;

grant select, insert, update, delete on
  public.activity_log,
  public.admin_notifications,
  public.auth_events,
  public.blog_users,
  public.comments,
  public.faq_entries,
  public.file_access_log,
  public.notes,
  public.posts,
  public.pricing_plans,
  public.process_steps,
  public.profiles,
  public.request_events,
  public.request_messages,
  public.service_requests,
  public.site_settings,
  public.tasks,
  public.trust_items,
  public.export_runs,
  public.export_run_events,
  public.workspaces,
  public.workspace_members,
  public.workspace_customers,
  public.training_progress,
  public.backup_runs
to authenticated;

grant select on public.agb_acceptances to authenticated;
grant select, insert on public.customer_deliveries to authenticated;
grant select, insert, update on public.request_document_requests to authenticated;

revoke delete on public.uploaded_files from anon, authenticated;
grant select, insert, update on public.uploaded_files to authenticated;
revoke all on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;

revoke all on public.accounting_entries, public.accounting_import_runs from anon, authenticated;
grant select, insert, update on public.accounting_entries, public.accounting_import_runs to authenticated;
revoke delete on public.accounting_entries, public.accounting_import_runs from anon, authenticated;

grant select, update, delete on public.contact_messages to authenticated;
grant insert, update on public.contact_messages to authenticated;

grant select, insert, update, delete on
  public.notifications
to authenticated;

-- Views in this backup use security_invoker; underlying RLS remains effective.
revoke all on public.contact_messages_summary, public.profile_summary from anon, authenticated;
grant select on public.contact_messages_summary, public.profile_summary to authenticated;

commit;
