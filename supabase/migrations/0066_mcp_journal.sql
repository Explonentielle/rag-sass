-- ============================================================================
-- Dette du serveur MCP (2026-12-22, roadmap V2 « Dette connue ») :
-- 1. Journal des écritures faites par MCP : quelle clé a changé quoi, quand ;
--    pour le comportement, les réglages et les champs du catalogue, l'ancienne
--    valeur, restaurable depuis Connecteurs. Lu par les propriétaires et
--    administrateurs seulement ; écrit par le serveur (client admin), pas de
--    règle d'insertion. Titres et noms de réglages seulement, jamais de contenu
--    de visiteur. Purgé après 90 jours (tâche planifiée quotidienne).
-- 2. Limite de débit exacte par clé : compteur partagé par toutes les instances
--    du serveur (avant : compteur en mémoire, par instance). Appelée par le
--    serveur seulement (droits retirés aux rôles du navigateur).
-- Additive et idempotente.
-- ============================================================================

create table if not exists mcp_writes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  api_key_id uuid references api_keys (id) on delete set null,
  chatbot_id uuid references chatbots (id) on delete set null,
  tool text not null,
  target_id text,
  summary text not null,
  previous jsonb,
  restored_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_writes_org_idx on mcp_writes (organization_id, created_at desc);

alter table mcp_writes enable row level security;

drop policy if exists mcp_writes_select on mcp_writes;
create policy mcp_writes_select on mcp_writes
  for select using (is_org_admin(organization_id));

-- Restauration depuis Connecteurs : seule la date de restauration se modifie.
drop policy if exists mcp_writes_update on mcp_writes;
create policy mcp_writes_update on mcp_writes
  for update using (is_org_admin(organization_id)) with check (is_org_admin(organization_id));
revoke update on mcp_writes from authenticated;
grant update (restored_at) on mcp_writes to authenticated;

create table if not exists mcp_rate_counters (
  api_key_id uuid not null,
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (api_key_id, bucket, window_start)
);

alter table mcp_rate_counters enable row level security;

-- Compte un appel et dit s'il reste dans la limite de la fenêtre en cours.
create or replace function mcp_rate_hit(p_key_id uuid, p_bucket text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into mcp_rate_counters (api_key_id, bucket, window_start, hits)
  values (p_key_id, p_bucket, v_window, 1)
  on conflict (api_key_id, bucket, window_start) do update set hits = mcp_rate_counters.hits + 1
  returning hits into v_hits;
  return query
    select v_hits <= p_limit,
           greatest(1, ceil(extract(epoch from (v_window + make_interval(secs => p_window_seconds) - now())))::integer);
end;
$$;

revoke all on function mcp_rate_hit(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function mcp_rate_hit(uuid, text, integer, integer) to service_role;
