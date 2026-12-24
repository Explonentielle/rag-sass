-- ============================================================================
-- Double authentification (2026-12-24, roadmap V2 P6.27).
--
-- Un compte qui a activé un code à usage unique doit l'avoir saisi (session
-- « aal2 ») pour accéder à ses données, y compris par un appel direct à l'API
-- Supabase avec son seul mot de passe. Toutes les policies passent par
-- is_org_member, is_org_admin et is_org_owner : la règle s'ajoute là. Rien ne
-- change pour un compte sans double authentification, ni pour le service role.
--
-- Additive et idempotente. Le code fonctionne sans elle (contrôle dans proxy.ts).
-- ============================================================================

create or replace function public.session_second_factor_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    );
$$;

revoke all on function public.session_second_factor_ok() from public, anon;
grant execute on function public.session_second_factor_ok() to authenticated, service_role;

create or replace function public.is_org_member(org_id uuid)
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
  ) and session_second_factor_ok();
$$;

create or replace function public.is_org_admin(org_id uuid)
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
      and uo.role in ('owner', 'admin')
  ) and session_second_factor_ok();
$$;

create or replace function public.is_org_owner(org_id uuid)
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
  ) and session_second_factor_ok();
$$;
