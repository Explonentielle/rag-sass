-- ============================================================================
-- Analyse d'un catalogue à l'import (roadmap V2 P3.19 bis) : quand une colonne
-- semble regrouper plusieurs informations que le découpage sans modèle n'a pas
-- séparées, un petit modèle propose une règle d'extraction sur un échantillon.
-- `analysis` garde ce qui en sort : les messages montrés au client (colonne
-- découpée, ou impossible à découper de façon fiable) et la règle, réappliquée
-- sans modèle aux réimports du même corpus.
-- Additive et idempotente.
-- ============================================================================

alter table import_jobs add column if not exists analysis jsonb;

comment on column import_jobs.analysis is
  'Analyse des colonnes du fichier : { notes: string[], rules: [{ column, fields: [{ label, before, after }] }] } ; null si rien à signaler.';
