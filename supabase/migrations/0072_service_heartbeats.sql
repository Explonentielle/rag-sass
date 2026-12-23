-- ============================================================================
-- Battements de cœur des services du VPS (2026-12-23, roadmap V2 P6.16).
--
-- service_heartbeats : une ligne par service, dont l'horodatage est réécrit
--   toutes les minutes environ par le service lui-même (aujourd'hui le
--   travailleur d'import, name = 'import-worker'). La route publique
--   /api/health le lit pour savoir si le travailleur tourne : un battement de
--   plus de 5 minutes signale une panne au moniteur externe.
--
-- Accès : client admin (service role) seulement. RLS activée sans aucune
-- règle, et droits retirés aux rôles anon et authenticated : aucun membre ni
-- visiteur ne lit ni n'écrit cette table.
--
-- Le code fonctionne sans elle : le travailleur journalise l'échec une fois et
-- continue, la route ne signale pas de fausse panne. Additive et idempotente.
-- ============================================================================

create table if not exists service_heartbeats (
  name text primary key,
  seen_at timestamptz not null default now()
);

alter table service_heartbeats enable row level security;

revoke all on table service_heartbeats from anon, authenticated;
