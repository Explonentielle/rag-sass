-- ============================================================================
-- Couleur du widget réglable à l'écran (2026-12-23, roadmap V2 P6.22).
--
-- chatbots.widget_color : couleur principale du widget (#rgb ou #rrggbb),
--   choisie dans l'onglet Personnaliser. Null = couleur par défaut. L'attribut
--   data-primary-color du code d'intégration reste prioritaire, pour les sites
--   qui l'utilisent déjà.
--
-- Le code fonctionne sans elle : la page /embed lit la colonne seulement si
-- elle existe, et seul l'enregistrement d'une couleur échoue. Additive et
-- idempotente.
-- ============================================================================

alter table public.chatbots
  add column if not exists widget_color text
  check (widget_color is null or widget_color ~* '^#([0-9a-f]{3}|[0-9a-f]{6})$');
