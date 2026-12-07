-- ============================================================================
-- Écriture par le serveur MCP (docs/roadmap.md item 99) : une clé d'API peut
-- aussi ajouter des documents (texte ou page web) à un corpus Assistant.
-- `can_write` : faux par défaut, donc toutes les clés existantes restent en
-- lecture seule. Les documents ajoutés ainsi portent `source_provider = 'mcp'`
-- et la clé utilisée (`api_key_id`), pour les retrouver et les retirer.
-- Idempotente.
-- ============================================================================

alter table api_keys
  add column if not exists can_write boolean not null default false;

alter table documents
  add column if not exists api_key_id uuid references api_keys (id) on delete set null;

create index if not exists documents_api_key_idx on documents (api_key_id) where api_key_id is not null;

alter table documents drop constraint if exists documents_source_provider_check;
alter table documents
  add constraint documents_source_provider_check
  check (source_provider is null or source_provider in ('google_drive', 'onedrive', 'dropbox', 'notion', 'generated', 'mcp'));
