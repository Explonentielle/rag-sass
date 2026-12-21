-- ============================================================================
-- Flux produits XML (roadmap V2 P3.18) : l'import de catalogue lit aussi les
-- flux Google Merchant (RSS ou Atom) que Shopify, WooCommerce et PrestaShop
-- exposent, envoyés en fichier ou récupérés depuis leur adresse. Seule la
-- liste des formats acceptés change.
-- Idempotente.
-- ============================================================================

alter table import_jobs drop constraint if exists import_jobs_file_format_check;
alter table import_jobs
  add constraint import_jobs_file_format_check check (file_format in ('csv', 'json', 'xlsx', 'xml'));
