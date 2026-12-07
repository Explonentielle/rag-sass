-- ============================================================================
-- Espace de stockage des originaux (docs/roadmap.md item 100). La taille de
-- chaque fichier est celle que Storage enregistre déjà (`metadata.size`) :
-- aucune colonne à tenir à jour, le total reste juste même pour les fichiers
-- envoyés avant cette migration. Les originaux sont tous rangés sous
-- `{organization_id}/...` dans le bucket `documents`.
-- `security invoker` : la règle de lecture du bucket (migration 0002) limite
-- déjà un membre aux fichiers de son organisation. Idempotente.
-- ============================================================================

create or replace function org_original_sizes(p_organization_id uuid)
returns table (path text, size_bytes bigint)
language sql
stable
security invoker
set search_path = public, storage
as $$
  select o.name, coalesce((o.metadata ->> 'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id = 'documents'
    and (storage.foldername(o.name))[1] = p_organization_id::text;
$$;
