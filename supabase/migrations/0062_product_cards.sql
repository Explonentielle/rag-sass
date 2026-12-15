-- ============================================================================
-- Fiches produit dans le widget (2026-12-15) : sous une réponse qui cite des
-- produits du catalogue, le widget affiche des cartes (image, nom, prix,
-- disponibilité, lien). Activées par défaut, coupables dans l'onglet Widget ;
-- réservées aux paliers PME et Métier (PRODUCT_CARDS_ALLOWED_PLANS), vérifié
-- au moment de répondre. Lu à part par le chat : avant cette migration, les
-- cartes sont considérées comme activées.
-- Additive et idempotente.
-- ============================================================================

alter table chatbots add column if not exists show_product_cards boolean not null default true;
