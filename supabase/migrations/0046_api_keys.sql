-- ============================================================================
-- Clés d'API du serveur MCP (docs/roadmap.md item 97) : un outil IA du client
-- (Claude Desktop, Cursor, n8n...) interroge ses corpus en lecture seule avec
-- une clé créée dans Paramètres. Seul le hachage SHA-256 de la clé est gardé :
-- la clé n'est montrée qu'une fois, à sa création. `chatbot_ids` limite la clé
-- à certains corpus de l'organisation ; null = tous. Une clé révoquée garde sa
-- ligne (historique), le serveur la refuse.
-- Lue par le serveur MCP avec le client admin (aucune session utilisateur) ;
-- gérée par les propriétaires et administrateurs via l'API. Idempotente.
-- ============================================================================

create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  key_prefix text not null,
  key_hash text not null unique,
  chatbot_ids uuid[],
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists api_keys_org_idx on api_keys (organization_id, created_at desc);

alter table api_keys enable row level security;

drop policy if exists api_keys_select on api_keys;
create policy api_keys_select on api_keys
  for select using (is_org_admin(organization_id));
drop policy if exists api_keys_insert on api_keys;
create policy api_keys_insert on api_keys
  for insert with check (is_org_admin(organization_id));
drop policy if exists api_keys_update on api_keys;
create policy api_keys_update on api_keys
  for update using (is_org_admin(organization_id)) with check (is_org_admin(organization_id));
