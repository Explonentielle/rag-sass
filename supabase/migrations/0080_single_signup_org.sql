-- Deux onglets ouverts au même instant à la première connexion créaient deux organisations (roadmap V2 P6.30).
-- Les créations d'un même utilisateur passent une par une ; le même nom redemandé dans la minute rend l'organisation déjà créée.
-- Même signature et mêmes droits que la migration 0068 ; aucune donnée modifiée. Idempotente.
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

  perform pg_advisory_xact_lock(hashtextextended('create_organization:' || auth.uid()::text, 0));

  select o.* into new_org
  from organizations o
  join users_organizations uo on uo.organization_id = o.id
  where uo.user_id = auth.uid()
    and uo.role = 'owner'
    and o.name = org_name
    and o.created_at > clock_timestamp() - interval '1 minute'
  order by o.created_at
  limit 1;
  if found then
    return new_org;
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
