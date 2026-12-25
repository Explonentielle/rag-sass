-- ============================================================================
-- Identité de marque de l'organisation (2026-12-25, roadmap V2 P6.22 point 4).
--
-- brand_name, brand_color, brand_logo_path : nom de l'assistant, couleur et
--   logo repris par chaque corpus qui n'a pas les siens (bot_name,
--   widget_color et logo_path à null). Null partout au départ : rien ne change.
--
-- Écriture : règle organizations_update existante (propriétaire ou
-- administrateur). Additive et rejouable ; le code fonctionne sans elle.
-- ============================================================================

alter table public.organizations
  add column if not exists brand_name text
    check (brand_name is null or char_length(brand_name) between 1 and 40),
  add column if not exists brand_color text
    check (brand_color is null or brand_color ~* '^#([0-9a-f]{3}|[0-9a-f]{6})$'),
  add column if not exists brand_logo_path text;

grant update (brand_name, brand_color, brand_logo_path) on public.organizations to authenticated;
