-- ============================================================================
-- Crédits (docs/roadmap.md item 81) : le quota mensuel ne compte plus des
-- messages mais des crédits, calculés à partir des tokens réellement
-- consommés par chaque action (question, analyse ou indexation d'un
-- document, tâches...). La transcription de réunions a son propre quota en
-- minutes. Ajoute aussi le palier Pro.
--
--   - usage_events : une ligne par action facturable, écrite par le serveur
--     (clé de service) ; lisible par les membres de l'organisation.
--   - usage_alerts : emails « 80 % » et « 100 % » déjà envoyés pour un mois.
--   - org_usage_totals : crédits et minutes consommés depuis une date.
-- ============================================================================

alter table organizations drop constraint if exists organizations_plan_check;
alter table organizations
  add constraint organizations_plan_check
  check (plan in ('free', 'solo', 'pro', 'pme', 'metier'));

create table if not exists usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  chatbot_id uuid references chatbots (id) on delete set null,
  kind text not null check (kind in ('question', 'document', 'tasks', 'transcription', 'dictation')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  audio_seconds integer not null default 0,
  credits integer not null default 0,
  -- Questions posées depuis le widget public : base de la limite par visiteur.
  visitor_id text,
  created_at timestamptz not null default now()
);

create index if not exists usage_events_org_created_idx on usage_events (organization_id, created_at);
create index if not exists usage_events_visitor_idx
  on usage_events (chatbot_id, visitor_id, created_at)
  where visitor_id is not null;

alter table usage_events enable row level security;

drop policy if exists usage_events_select on usage_events;
create policy usage_events_select on usage_events
  for select using (is_org_member(organization_id));

create table if not exists usage_alerts (
  organization_id uuid not null references organizations (id) on delete cascade,
  period_start date not null,
  threshold integer not null check (threshold in (80, 100)),
  sent_at timestamptz not null default now(),
  primary key (organization_id, period_start, threshold)
);

-- Écrit et lu par le serveur uniquement : aucune politique.
alter table usage_alerts enable row level security;

create or replace function org_usage_totals(p_organization_id uuid, p_since timestamptz)
returns table (credits bigint, transcription_seconds bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select
    coalesce(sum(credits), 0)::bigint,
    coalesce(sum(audio_seconds) filter (where kind = 'transcription'), 0)::bigint
  from usage_events
  where organization_id = p_organization_id and created_at >= p_since;
$$;
