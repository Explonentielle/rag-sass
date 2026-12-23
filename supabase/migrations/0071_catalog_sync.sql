-- ============================================================================
-- Mise à jour automatique d'un catalogue importé par son adresse (2026-12-23,
-- roadmap V2 P3.26). Un flux produits (XML Google Merchant, CSV, JSON, Excel
-- servi à une adresse) n'était lu qu'une fois, à l'import. Désormais :
--
-- catalog_sources : une source par corpus, enregistrée à chaque import lancé
--   depuis une adresse (route app/api/imports/from-url, client serveur) :
--   l'adresse, le nom de fichier déduit, les options du dernier import (retrait
--   des absents, lecture des pages produits) et le réglage de synchronisation,
--   désactivé par défaut. Chaque jour, le cron refresh-sources crée une tâche
--   d'import (import_jobs.auto_sync) pour chaque source active dont
--   l'organisation a toujours le palier catalogue et qui n'a pas d'import en
--   cours ; le travailleur du VPS télécharge l'adresse (mêmes protections que
--   l'import manuel) et réimporte par différence avec les champs déjà
--   confirmés. Après 3 échecs consécutifs, la source se met en pause
--   (paused_at) et les propriétaires et administrateurs reçoivent un email au
--   passage suivant du cron (pause_notified_at).
--   Lecture : membres. Modification : membres (comme les imports et les
--   réglages du corpus), limitée au réglage et à la reprise après une pause ;
--   l'adresse, les options et l'organisation ne s'écrivent que côté serveur.
--
-- import_jobs.source_url : adresse lue par un import depuis une adresse
--   (manuel ou automatique) ; null pour un fichier envoyé. Sert à savoir si
--   le catalogue vient d'une adresse ou d'un fichier.
-- import_jobs.auto_sync : tâche créée par la mise à jour automatique : le
--   travailleur télécharge lui-même source_url, rien n'est déposé dans Storage.
--
-- À appliquer avant de reconstruire le travailleur ; le code fonctionne sans
-- elle (réglage masqué, aucune synchronisation). Additive et idempotente.
-- ============================================================================

alter table import_jobs add column if not exists source_url text;
alter table import_jobs add column if not exists auto_sync boolean not null default false;

comment on column import_jobs.source_url is
  'Adresse lue par un import depuis une adresse (roadmap V2 P3.26) ; null pour un fichier envoyé.';
comment on column import_jobs.auto_sync is
  'Import créé par la mise à jour automatique du catalogue : le travailleur télécharge source_url lui-même.';

create table if not exists catalog_sources (
  chatbot_id uuid primary key references chatbots (id) on delete cascade,
  organization_id uuid not null references organizations (id) on delete cascade,
  url text not null check (char_length(url) between 1 and 2048),
  filename text not null check (char_length(filename) between 1 and 200),
  sync_frequency text not null default 'off' check (sync_frequency in ('off', 'daily')),
  remove_missing boolean not null default false,
  read_product_pages boolean not null default false,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  paused_at timestamptz,
  pause_notified_at timestamptz,
  last_sync_at timestamptz,
  last_sync_job_id uuid references import_jobs (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists catalog_sources_org_idx on catalog_sources (organization_id);
create index if not exists catalog_sources_due_idx on catalog_sources (last_sync_at)
  where sync_frequency = 'daily' and paused_at is null;

alter table catalog_sources enable row level security;

drop policy if exists catalog_sources_select on catalog_sources;
create policy catalog_sources_select on catalog_sources
  for select using (is_org_member(organization_id));
drop policy if exists catalog_sources_update on catalog_sources;
create policy catalog_sources_update on catalog_sources
  for update using (is_org_member(organization_id)) with check (is_org_member(organization_id));

-- Pas de policy d'insertion ni de suppression : la source s'écrit à l'import (client serveur), et part avec le corpus.
revoke insert, delete on catalog_sources from authenticated, anon;
revoke update on catalog_sources from authenticated, anon;
grant update (sync_frequency, consecutive_failures, paused_at, pause_notified_at, updated_at) on catalog_sources to authenticated;

comment on table catalog_sources is
  'Adresse du catalogue d''un corpus et sa mise à jour automatique quotidienne (roadmap V2 P3.26).';
