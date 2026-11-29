-- ============================================================================
-- Capacités d'un corpus (docs/roadmap.md item 76, phase 2) : la création de
-- tâches devient un réglage de chaque corpus plutôt qu'une conséquence de
-- son type, avec une adresse de rappel propre.
--
--   - allow_task_creation : les actions décidées dans un enregistrement de
--     réunion deviennent des tâches. Activé pour les assistants d'équipe
--     existants, qui le faisaient déjà automatiquement (une seule fois, à la
--     création de la colonne : relancer la migration ne réactive rien).
--   - task_reminder_email : adresse qui reçoit les rappels des tâches issues
--     de ce corpus. Vide : le créateur de la tâche.
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chatbots' and column_name = 'allow_task_creation'
  ) then
    alter table chatbots add column allow_task_creation boolean not null default false;
    update chatbots set allow_task_creation = true where use_case = 'second_cerveau';
  end if;
end $$;

alter table chatbots add column if not exists task_reminder_email text;
