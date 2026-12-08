-- ============================================================================
-- Modification et suppression par le serveur MCP (docs/roadmap.md item 104) :
-- deux droits de plus sur une clé d'API, à côté de l'ajout (`can_write`,
-- migration 0047). Faux par défaut : les clés existantes gardent exactement
-- leurs droits actuels. Comme l'ajout, ils ne s'exercent que sur les corpus
-- Assistant ouverts à la clé, jamais sur un corpus Site web. Idempotente.
-- ============================================================================

alter table api_keys
  add column if not exists can_update boolean not null default false;

alter table api_keys
  add column if not exists can_delete boolean not null default false;
