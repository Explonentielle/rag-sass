-- ============================================================================
-- Corbeille des conversations (roadmap V2 P6.7, cas vécu le 2026-12-10 : des
-- conversations réelles supprimées avec des conversations de test, sans retour
-- possible). Une conversation mise à la corbeille depuis le tableau de bord
-- est masquée partout (listes, reprise par le visiteur, statistiques) et
-- reste restaurable 30 jours ; la purge quotidienne la supprime ensuite. La
-- suppression définitive immédiate reste possible (demande RGPD).
-- Additive et idempotente.
-- ============================================================================

alter table conversations add column if not exists deleted_at timestamptz;
alter table conversations add column if not exists deleted_by uuid references auth.users(id) on delete set null;

create index if not exists conversations_trash_idx on conversations (chatbot_id, deleted_at) where deleted_at is not null;

-- Statistiques : les conversations à la corbeille ne comptent plus.
create or replace function chatbot_stats_messages(
  p_chatbot_id uuid,
  p_since timestamptz,
  p_visitors_only boolean,
  p_limit integer default 6000
)
returns table (
  id uuid,
  conversation_id uuid,
  role text,
  content text,
  no_context boolean,
  feedback smallint,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select m.id, m.conversation_id, m.role, m.content, m.no_context, m.feedback, m.created_at
  from messages m
  join conversations c on c.id = m.conversation_id
  where c.chatbot_id = p_chatbot_id
    and c.deleted_at is null
    and m.created_at >= p_since
    and (not p_visitors_only or c.visitor_id is not null)
  order by m.created_at desc
  limit least(greatest(p_limit, 1), 20000)
$$;
