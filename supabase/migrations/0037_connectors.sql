-- ============================================================================
-- Connecteurs (docs/roadmap.md item 80).
--
--   - connector_interests : « Je suis intéressé » sur la page Connecteurs,
--     une ligne par organisation et par connecteur, pour prioriser.
--   - connections : un compte externe branché à une organisation (Google pour
--     commencer). Le jeton de renouvellement est chiffré par l'application
--     (lib/crypto.ts) avant d'être stocké ; il n'est jamais renvoyé au
--     navigateur.
--   - documents : un document peut venir d'un connecteur (Google Drive), avec
--     l'identifiant du fichier d'origine et sa date de modification, pour le
--     garder à jour.
-- ============================================================================

create table if not exists connector_interests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  connector text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, connector)
);

alter table connector_interests enable row level security;

drop policy if exists connector_interests_select on connector_interests;
create policy connector_interests_select on connector_interests
  for select using (is_org_member(organization_id));

drop policy if exists connector_interests_insert on connector_interests;
create policy connector_interests_insert on connector_interests
  for insert with check (is_org_member(organization_id) and user_id = auth.uid());

drop policy if exists connector_interests_delete on connector_interests;
create policy connector_interests_delete on connector_interests
  for delete using (is_org_member(organization_id));

create table if not exists connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  provider text not null check (provider in ('google')),
  account_email text,
  scopes text[] not null default '{}',
  refresh_token text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, provider)
);

alter table connections enable row level security;

-- Lecture par les membres (pour afficher « connecté en tant que ») ; les
-- écritures passent par le serveur avec la clé de service, après contrôle.
drop policy if exists connections_select on connections;
create policy connections_select on connections
  for select using (is_org_member(organization_id));

-- Le jeton, même chiffré, n'est lisible que par le serveur (clé de service).
revoke select on connections from anon, authenticated;
grant select (id, organization_id, provider, account_email, scopes, created_by, created_at)
  on connections to authenticated;

alter table documents
  add column if not exists source_provider text,
  add column if not exists external_id text,
  add column if not exists external_modified_at timestamptz;

alter table documents drop constraint if exists documents_source_provider_check;
alter table documents
  add constraint documents_source_provider_check
  check (source_provider is null or source_provider in ('google_drive'));

create unique index if not exists documents_external_unique
  on documents (chatbot_id, source_provider, external_id)
  where external_id is not null;
