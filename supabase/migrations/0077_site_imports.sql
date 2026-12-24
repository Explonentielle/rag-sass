-- ============================================================================
-- Import de pages web tenu par le travailleur, et plafond de suppressions MCP
-- (2026-12-24, roadmap V2 P5.8).
--
-- site_imports : une file séparée d'import_jobs, dont le travailleur traite
--   toute ligne autre que « facets » comme un catalogue. Un seul import actif
--   par corpus. Lecture par les membres, écriture par le serveur seulement.
-- mcp_rate_add : comme mcp_rate_hit, mais compte plusieurs unités d'un coup,
--   et refuse sans rien compter si la limite serait dépassée.
--
-- Additive et idempotente.
-- ============================================================================

create table if not exists site_imports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  chatbot_id uuid not null references chatbots (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'error', 'cancelled')),
  site_url text not null,
  urls jsonb not null check (jsonb_typeof(urls) = 'array'),
  total integer not null,
  processed integer not null default 0,
  added_count integer not null default 0,
  failed_count integer not null default 0,
  error_message text,
  created_by uuid references auth.users (id) on delete set null,
  api_key_id uuid references api_keys (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  heartbeat_at timestamptz
);

create unique index if not exists site_imports_active_idx on site_imports (chatbot_id) where status in ('queued', 'running');
create index if not exists site_imports_chatbot_idx on site_imports (chatbot_id, created_at desc);
create index if not exists site_imports_org_idx on site_imports (organization_id);

alter table site_imports enable row level security;

drop policy if exists site_imports_select on site_imports;
create policy site_imports_select on site_imports
  for select using (is_org_member(organization_id));
revoke all on table site_imports from anon;
revoke insert, update, delete on table site_imports from authenticated;

create or replace function claim_site_import()
returns setof site_imports
language sql
security definer
set search_path = public
as $$
  update site_imports
  set status = 'running', started_at = coalesce(started_at, now()), heartbeat_at = now()
  where id = (
    select id from site_imports
    where status = 'queued' or (status = 'running' and heartbeat_at < now() - interval '10 minutes')
    order by created_at
    limit 1
    for update skip locked
  )
  returning *;
$$;

revoke all on function claim_site_import() from public, anon, authenticated;
grant execute on function claim_site_import() to service_role;

create or replace function mcp_rate_add(p_key_id uuid, p_bucket text, p_amount integer, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  if p_amount <= p_limit then
    insert into mcp_rate_counters (api_key_id, bucket, window_start, hits)
    values (p_key_id, p_bucket, v_window, p_amount)
    on conflict (api_key_id, bucket, window_start) do update set hits = mcp_rate_counters.hits + p_amount
      where mcp_rate_counters.hits + p_amount <= p_limit
    returning hits into v_hits;
  end if;
  return query
    select v_hits is not null,
           greatest(1, ceil(extract(epoch from (v_window + make_interval(secs => p_window_seconds) - now())))::integer);
end;
$$;

revoke all on function mcp_rate_add(uuid, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function mcp_rate_add(uuid, text, integer, integer, integer) to service_role;
