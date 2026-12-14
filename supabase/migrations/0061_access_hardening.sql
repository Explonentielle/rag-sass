-- ============================================================================
-- Durcissement des accès directs à la base (audit du 2026-12-14). La clé
-- publique et la session d'un utilisateur permettent d'écrire en base sans
-- passer par les routes de l'application : ce que ces routes contrôlent
-- (palier, plafonds, rôles) doit donc aussi l'être ici.
-- Additive et idempotente.
-- ============================================================================

-- 1. Imports de catalogue : le corpus visé appartient à l'organisation de
-- l'import et le fichier est dans son dossier. Sans cela, un inscrit pouvait
-- faire importer (ou retirer) des produits dans le corpus d'une autre
-- entreprise par le travailleur du VPS.
drop policy if exists import_jobs_insert on import_jobs;
create policy import_jobs_insert on import_jobs
  for insert with check (
    is_org_member(organization_id)
    and exists (select 1 from chatbots c where c.id = import_jobs.chatbot_id and c.organization_id = import_jobs.organization_id)
    and split_part(storage_path, '/', 1) = organization_id::text
  );

drop policy if exists import_jobs_update on import_jobs;
create policy import_jobs_update on import_jobs
  for update using (is_org_member(organization_id))
  with check (
    is_org_member(organization_id)
    and exists (select 1 from chatbots c where c.id = import_jobs.chatbot_id and c.organization_id = import_jobs.organization_id)
    and split_part(storage_path, '/', 1) = organization_id::text
  );

-- 2. Organisation : seuls le nom et le mode de dépassement se modifient
-- depuis l'application. Le palier et les colonnes Stripe ne s'écrivent que
-- par le webhook Stripe (client serveur).
revoke update on organizations from authenticated, anon;
grant update (name, overage_mode) on organizations to authenticated;

-- 3. Rôles : seul un propriétaire touche au rôle propriétaire (même règle que
-- app/api/organizations/[id]/members/[userId]/route.ts).
create or replace function is_org_owner(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from users_organizations uo
    where uo.organization_id = org_id
      and uo.user_id = auth.uid()
      and uo.role = 'owner'
  );
$$;

drop policy if exists users_organizations_insert on users_organizations;
create policy users_organizations_insert on users_organizations
  for insert with check (
    is_org_owner(organization_id) or (is_org_admin(organization_id) and role <> 'owner')
  );

drop policy if exists users_organizations_update on users_organizations;
create policy users_organizations_update on users_organizations
  for update using (
    is_org_owner(organization_id) or (is_org_admin(organization_id) and role <> 'owner')
  )
  with check (
    is_org_owner(organization_id) or (is_org_admin(organization_id) and role <> 'owner')
  );

drop policy if exists users_organizations_delete on users_organizations;
create policy users_organizations_delete on users_organizations
  for delete using (
    user_id = auth.uid()
    or is_org_owner(organization_id)
    or (is_org_admin(organization_id) and role <> 'owner')
  );

-- 4. Emails programmés : un membre peut seulement les annuler.
revoke update on scheduled_emails from authenticated, anon;
grant update (status) on scheduled_emails to authenticated;
drop policy if exists scheduled_emails_update on scheduled_emails;
create policy scheduled_emails_update on scheduled_emails
  for update using (is_org_member(organization_id))
  with check (is_org_member(organization_id) and status = 'cancelled');

-- 5. Corpus : créés seulement par app/api/chatbots/route.ts (client serveur),
-- qui applique le plafond du palier.
drop policy if exists chatbots_insert on chatbots;

-- 6. Originaux : déposés seulement par le serveur (client serveur ou adresse
-- signée), après vérification de l'espace du palier.
drop policy if exists documents_bucket_insert on storage.objects;
