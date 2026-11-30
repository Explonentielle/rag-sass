-- ============================================================================
-- Outils de l'agent d'un corpus privé (docs/roadmap.md item 85) : chaque outil
-- (lecture de tous les documents, calculs, dates, comparaison, tableaux,
-- actions en lot, champs relevés) s'active ou se désactive dans l'onglet
-- Capacités. On mémorise les outils DÉSACTIVÉS : vide par défaut, donc tout
-- est actif, et un outil ajouté plus tard l'est d'office.
-- Idempotente.
-- ============================================================================

alter table chatbots
  add column if not exists agent_tools_disabled text[] not null default '{}';

alter table chatbots
  drop constraint if exists chatbots_agent_tools_disabled_check;

alter table chatbots
  add constraint chatbots_agent_tools_disabled_check
  check (agent_tools_disabled <@ array['lecture', 'calculs', 'dates', 'champs', 'tableaux', 'actions', 'comparaison']::text[]);
