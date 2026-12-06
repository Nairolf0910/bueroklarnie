alter table public.uploaded_files
  add column if not exists ocr_text text,
  add column if not exists ocr_status text not null default 'offen'
  check (ocr_status in ('offen', 'laufend', 'fertig', 'fehler')),
  add column if not exists ocr_language text not null default 'deu',
  add column if not exists ocr_processed_at timestamptz;

create table if not exists public.export_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  admin_user_id uuid not null references public.profiles(id),
  request_id uuid references public.service_requests(id),
  export_type text not null default 'pdf',
  status text not null default 'gestartet'
    check (status in ('gestartet', 'laufend', 'fertig', 'fehler', 'abgebrochen')),
  file_name text,
  file_path text,
  file_count integer not null default 0,
  file_ids uuid[] not null default '{}',
  settings jsonb not null default '{}'::jsonb,
  result_summary jsonb not null default '{}'::jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists export_runs_user_id_idx on public.export_runs(user_id);
create index if not exists export_runs_admin_user_id_idx on public.export_runs(admin_user_id);
create index if not exists export_runs_created_at_idx on public.export_runs(created_at desc);

alter table public.export_runs
  add column if not exists output_checksum text,
  add column if not exists retry_count integer not null default 0,
  add column if not exists processing_node text;

create table if not exists public.export_run_events (
  id uuid primary key default gen_random_uuid(),
  export_run_id uuid not null references public.export_runs(id) on delete cascade,
  event_type text not null,
  status text,
  message text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists export_run_events_run_idx
  on public.export_run_events(export_run_id, created_at desc);

alter table public.export_run_events enable row level security;

drop policy if exists export_run_events_admin_all on public.export_run_events;
create policy export_run_events_admin_all
on public.export_run_events for all to authenticated
using (public.is_admin())
with check (public.is_admin());

grant select, insert, update, delete on public.export_run_events to authenticated;

alter table public.export_runs enable row level security;

drop policy if exists export_runs_admin_all on public.export_runs;
create policy export_runs_admin_all
on public.export_runs for all to authenticated
using (public.is_admin())
with check (public.is_admin());

grant select, insert, update, delete on public.export_runs to authenticated;
