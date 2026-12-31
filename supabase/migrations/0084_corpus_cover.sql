-- Photo d'un corpus sur ses cartes du tableau de bord (roadmap V2 P6.49), visible par l'équipe seulement.
-- « galerie:<nom> » : photo fournie (lib/dashboard/corpusCover.ts) ; sinon chemin d'une image envoyée, dans le bucket `chatbot-logos`.
-- Additive et idempotente.
alter table chatbots add column if not exists cover text;
