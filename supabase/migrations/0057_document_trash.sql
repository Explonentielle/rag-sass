-- ============================================================================
-- Corbeille des documents (roadmap V2 P6.7, suite de 0056). Un document mis à
-- la corbeille depuis le tableau de bord quitte la table documents (et
-- l'index de recherche) : recherche, plafonds, synchronisations et MCP n'ont
-- rien à filtrer. Sa ligne est gardée telle quelle ici, son original reste
-- dans Storage ; « Restaurer » la recrée et la réindexe. La purge quotidienne
-- supprime après 30 jours la ligne et l'original.
-- Additive et idempotente.
-- ============================================================================

create table if not exists document_trash (
  id uuid primary key,
  chatbot_id uuid not null references chatbots (id) on delete cascade,
  document jsonb not null,
  deleted_at timestamptz not null default now(),
  deleted_by uuid references auth.users (id) on delete set null
);

create index if not exists document_trash_chatbot_idx on document_trash (chatbot_id, deleted_at desc);
create index if not exists document_trash_deleted_at_idx on document_trash (deleted_at);

alter table document_trash enable row level security;

drop policy if exists document_trash_select on document_trash;
create policy document_trash_select on document_trash
  for select using (
    exists (select 1 from chatbots c where c.id = document_trash.chatbot_id and is_org_member(c.organization_id))
  );

drop policy if exists document_trash_insert on document_trash;
create policy document_trash_insert on document_trash
  for insert with check (
    exists (select 1 from chatbots c where c.id = document_trash.chatbot_id and is_org_member(c.organization_id))
  );

-- Mise à la corbeille par upsert : la voie « mise à jour » doit être permise aussi.
drop policy if exists document_trash_update on document_trash;
create policy document_trash_update on document_trash
  for update using (
    exists (select 1 from chatbots c where c.id = document_trash.chatbot_id and is_org_member(c.organization_id))
  );

drop policy if exists document_trash_delete on document_trash;
create policy document_trash_delete on document_trash
  for delete using (
    exists (select 1 from chatbots c where c.id = document_trash.chatbot_id and is_org_member(c.organization_id))
  );
