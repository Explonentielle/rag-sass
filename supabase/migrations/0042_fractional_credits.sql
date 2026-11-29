-- ============================================================================
-- Crédits fractionnaires (docs/roadmap.md item 81, révisé le 2026-11-29) :
-- 1 crédit vaut désormais environ 2,5 questions courantes, une question en
-- consomme donc une fraction (au centième). Les quotas des paliers ne
-- changent pas : ils couvrent environ 2,5 fois plus de questions.
-- ============================================================================

alter table usage_events
  alter column credits type numeric(12, 2) using credits::numeric(12, 2);

-- Le type de retour change : la fonction doit être recréée.
drop function if exists org_usage_totals(uuid, timestamptz);

create function org_usage_totals(p_organization_id uuid, p_since timestamptz)
returns table (credits double precision, transcription_seconds bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select
    coalesce(sum(credits), 0)::double precision,
    coalesce(sum(audio_seconds) filter (where kind = 'transcription'), 0)::bigint
  from usage_events
  where organization_id = p_organization_id and created_at >= p_since;
$$;
