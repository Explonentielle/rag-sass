-- ============================================================================
-- Prospects reçus par le widget (2026-12-14) : demandes de rappel
-- (notify_bot_owner) et prospects qualifiés (score_and_route_lead), jusqu'ici
-- seulement envoyés par email et webhook, listés désormais dans l'onglet
-- « Leads et intégrations ». Résumé et coordonnées chiffrés comme les messages
-- (lib/crypto.ts). Rattachés à leur conversation : purgés avec elle (même
-- durée de conservation, même suppression RGPD). Écrits par le serveur
-- seulement (client admin) : pas de règle d'insertion.
-- Additive et idempotente.
-- ============================================================================

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  chatbot_id uuid not null references chatbots (id) on delete cascade,
  conversation_id uuid references conversations (id) on delete cascade,
  kind text not null check (kind in ('qualified', 'callback')),
  score text check (score in ('chaud', 'tiede', 'froid')),
  summary text not null,
  contact text not null,
  created_at timestamptz not null default now()
);

create index if not exists leads_chatbot_idx on leads (chatbot_id, created_at desc);

alter table leads enable row level security;

drop policy if exists leads_select on leads;
create policy leads_select on leads
  for select using (
    exists (select 1 from chatbots c where c.id = leads.chatbot_id and is_org_member(c.organization_id))
  );

drop policy if exists leads_delete on leads;
create policy leads_delete on leads
  for delete using (
    exists (select 1 from chatbots c where c.id = leads.chatbot_id and is_org_member(c.organization_id))
  );
