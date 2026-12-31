-- Étapes d'IA d'une réponse, réglables par corpus (roadmap V2 P3.36, lib/chat/answerSteps.ts) : { "sort": ..., "think": ... }.
-- null : profil Équilibré, le fonctionnement d'avant ce réglage. Additive et idempotente.
alter table chatbots add column if not exists answer_steps jsonb;
