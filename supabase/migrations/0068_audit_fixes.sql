-- ============================================================================
-- Corrections de l'audit du 2026-12-22 (voir docs/roadmap-v2.md).
-- 1. Espace de stockage calculé en base : la liste des fichiers d'une
--    organisation (org_original_sizes) était tronquée à 1 000 lignes par
--    l'API ; au-delà, l'espace était sous-estimé et un import pouvait ne pas
--    trouver son propre fichier.
-- 2. Fichier d'un import de catalogue supprimé une fois l'import fini
--    (il comptait dans l'espace du client, une copie par réimport).
-- 3. Compteur de débit partagé par clé texte (widget public, par adresse IP
--    hachée), comme celui de MCP (migration 0066).
-- 4. Création d'organisation : réservée à un utilisateur connecté, cinq
--    organisations possédées au plus (cumul des quotas gratuits).
-- 5. Recalcul des critères d'un gros catalogue confié au travailleur
--    (import_jobs.kind = 'facets') au lieu d'une requête limitée à 5 minutes.
-- Additive et idempotente.
-- ============================================================================

-- 1. Espace de stockage
create or replace function org_storage_bytes(p_organization_id uuid)
returns bigint
language sql
stable
security invoker
set search_path = public, storage
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  where o.bucket_id = 'documents'
    and (storage.foldername(o.name))[1] = p_organization_id::text;
$$;

create or replace function storage_object_sizes(p_paths text[])
returns table (path text, size_bytes bigint)
language sql
stable
security invoker
set search_path = public, storage
as $$
  select o.name, coalesce((o.metadata ->> 'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id = 'documents' and o.name = any (p_paths);
$$;

-- 2. Fichier d'import supprimé après l'import
alter table import_jobs add column if not exists file_removed_at timestamptz;

-- 3. Compteur de débit partagé
create table if not exists rate_counters (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

alter table rate_counters enable row level security;

create or replace function rate_hit(p_key text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into rate_counters (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = rate_counters.hits + 1
  returning hits into v_hits;
  return query
    select v_hits <= p_limit,
           greatest(1, ceil(extract(epoch from (v_window + make_interval(secs => p_window_seconds) - now())))::integer);
end;
$$;

revoke all on function rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function rate_hit(text, integer, integer) to service_role;

-- 4. Création d'organisation
create or replace function create_organization(org_name text)
returns organizations
language plpgsql
security definer
set search_path = public
as $$
declare
  new_org organizations;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise pour créer une organisation.';
  end if;
  if (select count(*) from users_organizations where user_id = auth.uid() and role = 'owner') >= 5 then
    raise exception 'Vous possédez déjà 5 organisations : supprimez-en une avant d''en créer une autre.';
  end if;

  insert into organizations (name) values (org_name) returning * into new_org;

  insert into users_organizations (user_id, organization_id, role)
  values (auth.uid(), new_org.id, 'owner');

  return new_org;
end;
$$;

revoke execute on function create_organization(text) from public, anon;
grant execute on function create_organization(text) to authenticated;

-- 5. Recalcul des critères par le travailleur
alter table import_jobs drop constraint if exists import_jobs_kind_check;
alter table import_jobs add constraint import_jobs_kind_check check (kind in ('catalog', 'facets'));
