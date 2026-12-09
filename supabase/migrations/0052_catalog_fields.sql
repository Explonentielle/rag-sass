-- ============================================================================
-- Champs du catalogue par corpus (roadmap V2 P3.1 bis) : l'outil est
-- générique, le voyage et le bâtiment sont des réglages. Chaque corpus porte
-- la définition de ses champs filtrables (nom, type, unité, colonnes
-- reconnues), choisie dans un preset ou proposée à l'import d'un fichier.
-- `null` = jamais réglé ; `[]` = réglé, sans champ.
--
-- Import : sans champs réglés, le travailleur analyse le fichier et propose
-- des champs (`detected_fields`) ; un import lancé depuis l'application
-- (`confirm_fields`) attend alors la confirmation (`awaiting_confirmation`),
-- un import par MCP les applique directement. Idempotente.
-- ============================================================================

alter table chatbots add column if not exists catalog_fields jsonb;

alter table import_jobs add column if not exists detected_fields jsonb;
alter table import_jobs add column if not exists confirm_fields boolean not null default false;

alter table import_jobs drop constraint if exists import_jobs_status_check;
alter table import_jobs
  add constraint import_jobs_status_check
  check (status in ('awaiting_upload', 'awaiting_confirmation', 'queued', 'running', 'done', 'error', 'cancelled'));
