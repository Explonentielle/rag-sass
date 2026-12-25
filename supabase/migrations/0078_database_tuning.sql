-- ============================================================================
-- Optimisations de la base (2026-12-25, roadmap V2 P6.29).
--
-- 1. conversations : listes par corpus, par visiteur et par membre, triées par
--    dernière activité, et purge quotidienne sur cette date.
-- 2. Clés étrangères sans index : supprimer un document, un corpus, une clé MCP
--    ou un compte relisait toute la table qui y fait référence.
-- 3. Trois règles d'accès : auth.uid() calculé une fois par requête et non une
--    fois par ligne. Mêmes droits qu'avant.
--
-- Aucune donnée modifiée. Additive et rejouable ; le code ne dépend pas d'elle.
-- ============================================================================

create index if not exists conversations_chatbot_activity_idx on conversations (chatbot_id, updated_at desc);
create index if not exists conversations_visitor_idx on conversations (chatbot_id, visitor_id, updated_at desc) where visitor_id is not null;
create index if not exists conversations_user_idx on conversations (user_id, chatbot_id, updated_at desc);
create index if not exists conversations_activity_idx on conversations (updated_at);
create index if not exists conversations_deleted_by_idx on conversations (deleted_by);

create index if not exists api_keys_created_by_idx on api_keys (created_by);
create index if not exists catalog_sources_last_sync_job_idx on catalog_sources (last_sync_job_id);
create index if not exists connections_created_by_idx on connections (created_by);
create index if not exists connector_interests_user_idx on connector_interests (user_id);
create index if not exists conversation_files_message_idx on conversation_files (message_id);
create index if not exists document_trash_deleted_by_idx on document_trash (deleted_by);
create index if not exists documents_api_key_idx on documents (api_key_id);
create index if not exists generated_documents_created_by_idx on generated_documents (created_by);
create index if not exists generated_documents_memory_document_idx on generated_documents (memory_document_id);
create index if not exists generated_documents_chatbot_idx on generated_documents (chatbot_id);
create index if not exists import_jobs_organization_idx on import_jobs (organization_id);
create index if not exists import_jobs_api_key_idx on import_jobs (api_key_id);
create index if not exists import_jobs_created_by_idx on import_jobs (created_by);
create index if not exists leads_conversation_idx on leads (conversation_id);
create index if not exists mcp_writes_chatbot_idx on mcp_writes (chatbot_id);
create index if not exists mcp_writes_api_key_idx on mcp_writes (api_key_id);
create index if not exists scheduled_emails_created_by_idx on scheduled_emails (created_by);
create index if not exists scheduled_emails_generated_document_idx on scheduled_emails (generated_document_id);
create index if not exists site_imports_created_by_idx on site_imports (created_by);
create index if not exists site_imports_api_key_idx on site_imports (api_key_id);
create index if not exists tasks_created_by_idx on tasks (created_by);
create index if not exists tasks_document_idx on tasks (document_id);
create index if not exists usage_events_chatbot_idx on usage_events (chatbot_id);

alter policy tasks_insert on tasks
  with check (
    is_org_member(organization_id)
    and (created_by is null or created_by = (select auth.uid()))
    and (
      chatbot_id is null
      or exists (
        select 1 from chatbots c
        where c.id = tasks.chatbot_id and c.organization_id = tasks.organization_id
      )
    )
  );

alter policy connector_interests_insert on connector_interests
  with check (is_org_member(organization_id) and user_id = (select auth.uid()));

alter policy users_organizations_delete on users_organizations
  using (
    user_id = (select auth.uid())
    or is_org_owner(organization_id)
    or (is_org_admin(organization_id) and role <> 'owner')
  );
