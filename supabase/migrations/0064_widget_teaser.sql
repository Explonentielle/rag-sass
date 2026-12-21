-- ============================================================================
-- Bulle d'invitation du widget (2026-12-21) : sur le site du client, quelques
-- secondes après l'arrivée du visiteur, une petite bulle à côté du bouton du
-- widget (« Une question ? Je vous réponds tout de suite. ») pour l'inviter à
-- écrire. Activée par défaut, y compris pour les widgets déjà installés
-- (décision du fondateur), désactivable et personnalisable dans l'onglet
-- Widget. Texte vide : texte par défaut de l'application.
-- Additive et idempotente.
-- ============================================================================

alter table chatbots add column if not exists widget_teaser_enabled boolean not null default true;
alter table chatbots add column if not exists widget_teaser_text text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chatbots_widget_teaser_text_length') then
    alter table chatbots
      add constraint chatbots_widget_teaser_text_length check (widget_teaser_text is null or char_length(widget_teaser_text) <= 120);
  end if;
end $$;
