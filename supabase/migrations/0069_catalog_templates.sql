-- ============================================================================
-- Modèles de catalogue de l'organisation (roadmap V2 P3.21) : les critères de
-- recherche d'un catalogue (champs, avec leurs réglages de lecture), enregistrés
-- sous un nom pour partir du même point sur un autre corpus. Proposés dans le
-- menu « Partir d'un modèle » sous les modèles fournis par l'application, et
-- gérés dans la page Modèles. Lus par tous les membres, écrits par les
-- propriétaires et administrateurs ; le palier (catalogue à partir de Pro) est
-- vérifié par les routes app/api/catalog-templates. Les valeurs connues
-- (examples) ne sont pas gardées : elles viennent du fichier de chaque import.
-- Additive et idempotente.
-- ============================================================================

create table if not exists catalog_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  fields jsonb not null check (
    jsonb_typeof(fields) = 'array'
    and jsonb_array_length(fields) between 1 and 20
    and octet_length(fields::text) <= 100000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists catalog_templates_org_idx on catalog_templates (organization_id, label);

alter table catalog_templates enable row level security;

drop policy if exists catalog_templates_select on catalog_templates;
create policy catalog_templates_select on catalog_templates
  for select using (is_org_member(organization_id));
drop policy if exists catalog_templates_insert on catalog_templates;
create policy catalog_templates_insert on catalog_templates
  for insert with check (is_org_admin(organization_id));
drop policy if exists catalog_templates_update on catalog_templates;
create policy catalog_templates_update on catalog_templates
  for update using (is_org_admin(organization_id)) with check (is_org_admin(organization_id));
drop policy if exists catalog_templates_delete on catalog_templates;
create policy catalog_templates_delete on catalog_templates
  for delete using (is_org_admin(organization_id));

-- Un modèle ne change pas d'organisation : seuls le nom et les champs se modifient.
revoke update on catalog_templates from authenticated, anon;
grant update (label, fields, updated_at) on catalog_templates to authenticated;
