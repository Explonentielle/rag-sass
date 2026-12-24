-- ============================================================================
-- Accès du support Corpus.ai aux questions sans réponse (2026-12-24, roadmap
-- V2 P6.25).
--
-- organizations.support_access : le client (propriétaire ou administrateur de
--   l'organisation, règle organizations_update existante) autorise le support
--   à lire le texte des questions restées sans réponse de ses corpus, depuis
--   la page d'administration de la plateforme. Faux par défaut : sans cette
--   case, l'administration ne voit que des chiffres.
-- organizations.support_access_changed_at : date du dernier changement, pour
--   prouver le consentement.
--
-- admin_access_log : une ligne par consultation de ce texte par un
--   administrateur de la plateforme. Client admin (service role) seulement :
--   RLS activée sans règle, droits retirés à anon et authenticated.
--
-- Additive et idempotente. Le code fonctionne sans elle : la page
-- d'administration n'affiche alors aucun texte.
-- ============================================================================

alter table public.organizations
  add column if not exists support_access boolean not null default false,
  add column if not exists support_access_changed_at timestamptz;

-- La migration 0061 limite les colonnes modifiables par un membre ; on ajoute celle-ci.
grant update (support_access, support_access_changed_at) on public.organizations to authenticated;

create table if not exists public.admin_access_log (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_access_log_org_idx on public.admin_access_log (organization_id, created_at desc);

alter table public.admin_access_log enable row level security;
revoke all on public.admin_access_log from anon, authenticated;
