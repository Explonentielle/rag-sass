-- ============================================================================
-- Import de catalogue en masse (docs/roadmap.md item 105) : un fichier CSV,
-- JSON ou Excel (une ligne = un produit) déposé dans Storage, traité par le
-- travailleur du VPS (scripts/import-worker.mts) et non par Vercel : aucune
-- limite de taille de requête ni de durée. Chaque produit devient un document
-- `source_provider = 'catalog'`, retrouvé à chaque réimport par sa clé
-- (`external_id`, index unique de la migration 0037) : un produit inchangé
-- n'est pas réindexé. Indexation standard uniquement, jamais l'indexation IA.
-- Idempotente.
-- ============================================================================

create table if not exists import_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  chatbot_id uuid not null references chatbots (id) on delete cascade,
  kind text not null default 'catalog' check (kind in ('catalog')),
  status text not null default 'awaiting_upload'
    check (status in ('awaiting_upload', 'queued', 'running', 'done', 'error', 'cancelled')),
  filename text not null,
  file_format text not null check (file_format in ('csv', 'json', 'xlsx')),
  storage_path text not null,
  total integer not null default 0,
  processed integer not null default 0,
  created_count integer not null default 0,
  updated_count integer not null default 0,
  unchanged_count integer not null default 0,
  failed_count integer not null default 0,
  error_message text,
  created_by uuid references auth.users (id) on delete set null,
  api_key_id uuid references api_keys (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  heartbeat_at timestamptz
);

create index if not exists import_jobs_queue_idx on import_jobs (status, created_at);
create index if not exists import_jobs_chatbot_idx on import_jobs (chatbot_id, created_at desc);

alter table import_jobs enable row level security;

drop policy if exists import_jobs_select on import_jobs;
create policy import_jobs_select on import_jobs
  for select using (is_org_member(organization_id));

drop policy if exists import_jobs_insert on import_jobs;
create policy import_jobs_insert on import_jobs
  for insert with check (is_org_member(organization_id));

drop policy if exists import_jobs_update on import_jobs;
create policy import_jobs_update on import_jobs
  for update using (is_org_member(organization_id));

alter table documents drop constraint if exists documents_source_provider_check;
alter table documents
  add constraint documents_source_provider_check
  check (source_provider is null or source_provider in ('google_drive', 'onedrive', 'dropbox', 'notion', 'generated', 'mcp', 'catalog'));

-- Prise d'une tâche par le travailleur : la plus ancienne en file, ou une tâche
-- « en cours » dont le travailleur ne donne plus signe de vie depuis 10 minutes
-- (redémarrage du VPS). `skip locked` : deux travailleurs ne prennent jamais la
-- même tâche. Réservée au rôle service (le travailleur), jamais aux membres.
create or replace function claim_import_job()
returns setof import_jobs
language sql
security definer
set search_path = public
as $$
  update import_jobs
  set status = 'running', started_at = coalesce(started_at, now()), heartbeat_at = now()
  where id = (
    select id from import_jobs
    where status = 'queued' or (status = 'running' and heartbeat_at < now() - interval '10 minutes')
    order by created_at
    limit 1
    for update skip locked
  )
  returning *;
$$;

revoke execute on function claim_import_job() from public, anon, authenticated;
grant execute on function claim_import_job() to service_role;
