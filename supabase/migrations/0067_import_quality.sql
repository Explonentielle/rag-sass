-- ============================================================================
-- Compte rendu de qualité du fichier d'un import de catalogue (2026-12-22,
-- roadmap V2 P3.20) : prix manquants, doublons, critères presque vides ou
-- inutilisables, liens et images mal formés, et quelques problèmes repérés par
-- un petit modèle sur un échantillon ; chaque point avec des lignes du fichier
-- en exemple et la correction conseillée. Écrit par le travailleur à la fin de
-- l'import, affiché sous l'import et renvoyé par get_import_status (MCP).
-- À appliquer avant de reconstruire le travailleur. Additive et idempotente.
-- ============================================================================

alter table import_jobs add column if not exists quality jsonb;

comment on column import_jobs.quality is
  'Compte rendu de qualité du fichier : { rows, rowLabel, issues: [{ kind, severity, title, count, examples: [{ row, name, value? }], fix }], sampled } ; null avant la fin de l''import.';
