-- Questions sans réponse écartées par l'équipe (roadmap V2 P6.49), par exemple hors sujet ou tentative de détournement.
-- Empreinte de la question seulement (lib/dashboard/openQuestions.ts) : son texte reste chiffré dans la conversation.
-- Additive et idempotente.
create table if not exists ignored_questions (
  chatbot_id uuid not null references chatbots (id) on delete cascade,
  question_key text not null check (question_key ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (chatbot_id, question_key)
);

alter table ignored_questions enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ignored_questions' and policyname = 'ignored_questions_member') then
    create policy ignored_questions_member on ignored_questions
      for all to authenticated
      using (exists (select 1 from chatbots c where c.id = ignored_questions.chatbot_id and is_org_member(c.organization_id)))
      with check (exists (select 1 from chatbots c where c.id = ignored_questions.chatbot_id and is_org_member(c.organization_id)));
  end if;
end
$$;
