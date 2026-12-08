-- ============================================================================
-- Réglage d'un corpus par le serveur MCP (docs/roadmap.md item 107) : un droit
-- de plus sur une clé d'API, « configuration », qui permet de lire et de
-- modifier le comportement (pré-prompt) des corpus ouverts à la clé. Faux par
-- défaut : les clés existantes ne changent pas. La réponse d'essai
-- (`ask_corpus`) n'en a pas besoin : elle ne modifie rien. Idempotente.
-- ============================================================================

alter table api_keys
  add column if not exists can_configure boolean not null default false;
