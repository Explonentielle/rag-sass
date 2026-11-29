-- ============================================================================
-- Todolist complète : une tâche peut maintenant être créée à la main (écrite
-- ou dictée), sans lien obligatoire avec un assistant, avec une description,
-- une heure, une priorité et un rappel par email envoyé à son créateur.
--
-- Pour une tâche déjà en base :
--   - organization_id est déduit de son assistant ;
--   - created_by reste vide (créateur inconnu) : les rappels de ces tâches
--     partent aux owners/admins de l'organisation, comme avant ;
--   - les tâches datées reçoivent un rappel « à l'échéance », et le rappel
--     des tâches déjà en retard est considéré comme passé (elles restent
--     couvertes par le résumé quotidien des retards).
-- ============================================================================

alter table tasks
  add column if not exists organization_id uuid references organizations (id) on delete cascade,
  add column if not exists created_by uuid references auth.users (id) on delete set null,
  add column if not exists description text,
  add column if not exists due_time time,
  add column if not exists priority text not null default 'normal',
  add column if not exists remind_before_minutes integer,
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists overdue_notified_on date;

update tasks t
set organization_id = c.organization_id
from chatbots c
where c.id = t.chatbot_id and t.organization_id is null;

alter table tasks alter column organization_id set not null;
alter table tasks alter column chatbot_id drop not null;

-- Supprimer un assistant ne doit plus supprimer les tâches de l'utilisateur.
alter table tasks drop constraint if exists tasks_chatbot_id_fkey;
alter table tasks
  add constraint tasks_chatbot_id_fkey
  foreign key (chatbot_id) references chatbots (id) on delete set null;

alter table tasks drop constraint if exists tasks_priority_check;
alter table tasks add constraint tasks_priority_check check (priority in ('normal', 'high'));

alter table tasks drop constraint if exists tasks_remind_before_minutes_check;
alter table tasks
  add constraint tasks_remind_before_minutes_check
  check (remind_before_minutes is null or remind_before_minutes in (0, 60, 1440));

-- Une heure ou un rappel n'ont de sens qu'avec une date.
alter table tasks drop constraint if exists tasks_time_needs_date_check;
alter table tasks
  add constraint tasks_time_needs_date_check
  check ((due_time is null and remind_before_minutes is null) or due_date is not null);

update tasks
set remind_before_minutes = 0
where due_date is not null and remind_before_minutes is null;

update tasks
set reminder_sent_at = now()
where due_date is not null and due_date < current_date and reminder_sent_at is null;

create index if not exists tasks_org_idx on tasks (organization_id);
create index if not exists tasks_reminder_idx
  on tasks (due_date)
  where status = 'pending' and remind_before_minutes is not null;

-- Les droits passent de « via l'assistant » à « via l'organisation » : une
-- tâche sans assistant doit rester visible et modifiable par ses membres.
drop policy if exists tasks_select on tasks;
drop policy if exists tasks_insert on tasks;
drop policy if exists tasks_update on tasks;
drop policy if exists tasks_delete on tasks;

create policy tasks_select on tasks
  for select using (is_org_member(organization_id));

create policy tasks_insert on tasks
  for insert with check (
    is_org_member(organization_id)
    and (created_by is null or created_by = auth.uid())
    and (
      chatbot_id is null
      or exists (
        select 1 from chatbots c
        where c.id = tasks.chatbot_id and c.organization_id = tasks.organization_id
      )
    )
  );

create policy tasks_update on tasks
  for update using (is_org_member(organization_id))
  with check (
    is_org_member(organization_id)
    and (
      chatbot_id is null
      or exists (
        select 1 from chatbots c
        where c.id = tasks.chatbot_id and c.organization_id = tasks.organization_id
      )
    )
  );

create policy tasks_delete on tasks
  for delete using (is_org_member(organization_id));
