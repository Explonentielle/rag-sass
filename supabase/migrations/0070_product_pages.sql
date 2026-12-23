-- ============================================================================
-- Lecture de la page de chaque produit pendant un import de catalogue
-- (2026-12-23, roadmap V2 P3.23). Option de l'import, désactivée par défaut :
-- le travailleur du VPS lit la page indiquée par le lien de chaque produit et
-- en ajoute le texte principal à la fiche indexée, après les données du
-- catalogue, sans modèle ni crédit. Les critères restent ceux du catalogue.
--
-- import_jobs.read_product_pages : l'option, choisie à l'import (application
--   ou MCP). Le palier (celui du catalogue) est revérifié par le travailleur.
-- import_jobs.page_stats : avancement de la lecture, { toRead, done, enriched,
--   failed, boilerplate } ; boilerplate ne contient que des empreintes des
--   blocs répétés du site (menu, bandeaux), jamais leur texte.
-- documents.page_hash : empreinte du texte retenu de la page d'un produit ;
--   null si la page n'a jamais été lue ou si sa dernière lecture a échoué pour
--   une raison passagère. Écrite par le travailleur seulement (rôle service).
--
-- Aucune nouvelle table ni policy : les lignes restent couvertes par les
-- policies existantes (import_jobs_* sur is_org_member, documents par corpus).
-- À appliquer avant de reconstruire le travailleur ; le code fonctionne sans
-- elle (option ignorée). Additive et idempotente.
-- ============================================================================

alter table import_jobs add column if not exists read_product_pages boolean not null default false;
alter table import_jobs add column if not exists page_stats jsonb;
alter table documents add column if not exists page_hash text;

comment on column import_jobs.read_product_pages is
  'Lire aussi la page de chaque produit (roadmap V2 P3.23) ; désactivée par défaut.';
comment on column import_jobs.page_stats is
  'Lecture des pages produits : { toRead, done, enriched, failed, boilerplate: [empreintes] } ; null sans l''option.';
comment on column documents.page_hash is
  'Empreinte du texte retenu de la page produit (roadmap V2 P3.23) ; null si jamais lue ou échec passager.';
