-- ============================================================================
-- Documents générés (docs/roadmap.md item 74) et connecteurs Microsoft,
-- Notion, Dropbox et agendas (item 80), décidés le 2026-11-29.
--
--   - generated_documents : documents rédigés par l'assistant (depuis le chat,
--     depuis un prompt ou depuis la liste de tâches), en Markdown, exportés en
--     PDF ou Word à la demande. Ajout à la mémoire d'un corpus : facultatif,
--     via memory_document_id.
--   - scheduled_emails : envois d'un document par email, immédiats (journal)
--     ou planifiés.
--   - chatbots : ajout automatique à la mémoire et envoi automatique des
--     documents générés (désactivés par défaut), agenda utilisé pour les
--     demandes de rendez-vous.
--   - connections / documents : nouveaux fournisseurs et nouvelles sources.
-- ============================================================================

create table if not exists generated_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  chatbot_id uuid references chatbots (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  title text not null,
  content text not null,
  origin text not null default 'manual' check (origin in ('manual', 'chat', 'tasks')),
  memory_document_id uuid references documents (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists generated_documents_org_idx on generated_documents (organization_id, created_at desc);

alter table generated_documents enable row level security;

drop policy if exists generated_documents_select on generated_documents;
create policy generated_documents_select on generated_documents
  for select using (is_org_member(organization_id));
drop policy if exists generated_documents_insert on generated_documents;
create policy generated_documents_insert on generated_documents
  for insert with check (
    is_org_member(organization_id)
    and (chatbot_id is null or exists (
      select 1 from chatbots c where c.id = generated_documents.chatbot_id and c.organization_id = generated_documents.organization_id
    ))
  );
drop policy if exists generated_documents_update on generated_documents;
create policy generated_documents_update on generated_documents
  for update using (is_org_member(organization_id)) with check (is_org_member(organization_id));
drop policy if exists generated_documents_delete on generated_documents;
create policy generated_documents_delete on generated_documents
  for delete using (is_org_member(organization_id));

create table if not exists scheduled_emails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  generated_document_id uuid not null references generated_documents (id) on delete cascade,
  recipients text[] not null,
  subject text not null,
  message text,
  format text not null default 'pdf' check (format in ('pdf', 'docx')),
  send_at timestamptz not null default now(),
  status text not null default 'scheduled' check (status in ('scheduled', 'sending', 'sent', 'failed', 'cancelled')),
  error text,
  sent_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists scheduled_emails_due_idx on scheduled_emails (send_at) where status = 'scheduled';
create index if not exists scheduled_emails_org_idx on scheduled_emails (organization_id, created_at desc);

alter table scheduled_emails enable row level security;

drop policy if exists scheduled_emails_select on scheduled_emails;
create policy scheduled_emails_select on scheduled_emails
  for select using (is_org_member(organization_id));
drop policy if exists scheduled_emails_update on scheduled_emails;
create policy scheduled_emails_update on scheduled_emails
  for update using (is_org_member(organization_id)) with check (is_org_member(organization_id));
-- Les insertions passent par le serveur (contrôle des destinataires et des quotas).

alter table chatbots
  add column if not exists generated_auto_memory boolean not null default false,
  add column if not exists generated_auto_email text,
  add column if not exists calendar_provider text,
  add column if not exists calendar_suggest_slots boolean not null default false,
  add column if not exists meeting_duration_minutes integer not null default 30;

alter table chatbots drop constraint if exists chatbots_calendar_provider_check;
alter table chatbots
  add constraint chatbots_calendar_provider_check
  check (calendar_provider is null or calendar_provider in ('google', 'microsoft'));

alter table chatbots drop constraint if exists chatbots_meeting_duration_check;
alter table chatbots
  add constraint chatbots_meeting_duration_check
  check (meeting_duration_minutes between 15 and 240);

alter table connections drop constraint if exists connections_provider_check;
alter table connections
  add constraint connections_provider_check
  check (provider in ('google', 'microsoft', 'notion', 'dropbox'));

alter table documents drop constraint if exists documents_source_provider_check;
alter table documents
  add constraint documents_source_provider_check
  check (source_provider is null or source_provider in ('google_drive', 'onedrive', 'dropbox', 'notion', 'generated'));
