-- ============================================================================
-- Réimport d'un catalogue (roadmap V2 P3.3, P3.4, P3.9).
--
-- remove_missing : option de la tâche, les produits du corpus absents du
--   fichier sont retirés à la fin d'un import complet (synchronisation).
-- removed_count  : produits retirés par cette option.
-- skipped_count  : lignes sans nom, ignorées (comptées jusqu'ici en échec).
-- new_fields     : colonnes du fichier qui ne correspondent à aucun champ du
--   corpus, proposées comme champs (au lieu d'être ignorées en silence).
-- Additive et idempotente.
-- ============================================================================

alter table import_jobs add column if not exists remove_missing boolean not null default false;
alter table import_jobs add column if not exists removed_count integer not null default 0;
alter table import_jobs add column if not exists skipped_count integer not null default 0;
alter table import_jobs add column if not exists new_fields jsonb;
