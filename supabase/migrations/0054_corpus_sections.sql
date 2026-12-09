-- ============================================================================
-- Sections affichées d'un corpus (roadmap V2 P6.3) : la liste complète des
-- sections de l'onglet Connaissances, choisie à la création (à la main ou par
-- la création assistée par l'IA) ou dans Réglages. `null` = celles du type.
-- Remplace `extra_sections` (migration 0053, jamais renseignée), laissée en
-- place et plus lue. Idempotente.
-- ============================================================================

alter table chatbots add column if not exists sections text[];
