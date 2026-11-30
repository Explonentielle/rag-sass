-- ============================================================================
-- Données lues par les outils de l'assistant (docs/roadmap.md item 86) : les
-- résultats des outils d'un tour (lignes lues dans chaque document, calculs)
-- sont gardés avec la réponse, chiffrés comme le contenu (lib/crypto.ts),
-- pour que les tours suivants puissent s'en servir et que l'utilisateur
-- puisse vérifier le détail. Null pour une réponse sans outil.
-- Écrite par le serveur (client admin) après l'enregistrement du tour.
-- Idempotente.
-- ============================================================================

alter table messages
  add column if not exists working_notes text;
