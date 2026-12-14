-- ============================================================================
-- Dictée vocale des visiteurs dans le widget public (roadmap V2 P6.10).
-- Désactivée par défaut, activée par assistant depuis l'onglet Widget. L'audio
-- est transcrit par app/api/public-chat/transcribe puis jeté, jamais stocké ;
-- la consommation est décomptée sur les crédits de l'organisation propriétaire
-- (usage_events, kind 'dictation', avec le visitor_id).
-- ============================================================================

alter table chatbots
  add column if not exists allow_visitor_dictation boolean not null default false;

comment on column chatbots.allow_visitor_dictation is
  'When true, the public chat widget shows a microphone button and app/api/public-chat/transcribe accepts short visitor recordings (lib/chat/dictationRules.ts for limits). Audio is never stored; credits are charged to the owning organization.';
