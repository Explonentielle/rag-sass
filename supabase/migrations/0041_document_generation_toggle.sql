-- ============================================================================
-- Documents générés (docs/roadmap.md item 74) : interrupteur par corpus.
-- Activé par défaut, pour ne rien changer aux corpus existants. Désactivé,
-- le corpus ne propose plus de rédiger de document depuis le chat et ne
-- peut plus servir de source à la rédaction.
-- ============================================================================

alter table chatbots
  add column if not exists allow_document_generation boolean not null default true;
