-- ============================================================================
-- Capacités de la plateforme pour la page d'administration (2026-12-24, roadmap
-- V2 P6.25).
--
-- platform_capacity() : taille de la base (pg_database_size) et des fichiers
--   stockés (somme de storage.objects), pour les comparer aux plafonds du palier
--   Supabase. Security definer pour lire storage.objects ; exécutable par le
--   service role seulement (la page d'administration), jamais par un membre ni
--   un visiteur.
--
-- Additive et idempotente. Le code fonctionne sans elle : la page affiche alors
-- « indisponible » pour ces deux jauges.
-- ============================================================================

create or replace function public.platform_capacity()
returns table (database_bytes bigint, storage_bytes bigint, storage_files bigint)
language sql
security definer
set search_path = public, storage
as $$
  select
    pg_database_size(current_database())::bigint,
    coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0)::bigint,
    (select count(*) from storage.objects)::bigint;
$$;

revoke all on function public.platform_capacity() from public, anon, authenticated;
grant execute on function public.platform_capacity() to service_role;
