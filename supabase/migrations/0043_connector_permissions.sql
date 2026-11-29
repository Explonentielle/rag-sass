-- ============================================================================
-- Droits par connecteur et écriture (docs/roadmap.md item 83) :
--   - connections.permissions : ce que l'administrateur a autorisé pour ce
--     compte (importer, enregistrer, lire l'agenda, créer des rendez-vous),
--     recoupé avec les droits réellement accordés par le fournisseur ;
--   - chatbots.calendar_booking : le chatbot de site transmet une demande
--     (par défaut) ou réserve directement dans l'agenda ;
--   - tasks : lien vers l'événement créé dans l'agenda à partir d'une action ;
--   - generated_documents.exports : où le document a été enregistré (Drive,
--     OneDrive, Dropbox, Notion).
-- ============================================================================

alter table connections
  add column if not exists permissions text[] not null default '{}';

-- Comptes déjà connectés : les droits de lecture qu'ils avaient jusqu'ici.
update connections
set permissions = array_remove(
  array[
    case
      when provider in ('notion', 'dropbox')
        or exists (select 1 from unnest(scopes) s where s ilike '%drive.file%' or s ilike '%files.read%')
      then 'files_read'
    end,
    case
      when exists (select 1 from unnest(scopes) s where s ilike '%calendar%')
      then 'calendar_read'
    end
  ],
  null
)
where permissions = '{}';

alter table connections drop constraint if exists connections_permissions_check;
alter table connections
  add constraint connections_permissions_check
  check (permissions <@ array['files_read', 'files_write', 'calendar_read', 'calendar_write']::text[]);

-- Lecture par les membres, comme les autres colonnes affichées (le jeton reste masqué).
grant select (permissions) on connections to authenticated;

alter table chatbots
  add column if not exists calendar_booking text not null default 'request';

alter table chatbots drop constraint if exists chatbots_calendar_booking_check;
alter table chatbots
  add constraint chatbots_calendar_booking_check
  check (calendar_booking in ('request', 'book'));

alter table tasks
  add column if not exists calendar_event_id text,
  add column if not exists calendar_event_url text;

alter table generated_documents
  add column if not exists exports jsonb not null default '[]'::jsonb;
