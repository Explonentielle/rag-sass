-- Suivi des produits du widget (roadmap V2 P6.34) : par corpus, par jour (heure de Paris) et par produit,
-- combien de fois il a été proposé et combien de clics vers sa fiche. Compteurs seulement : ni visiteur, ni
-- conversation, ni adresse (RGPD). Écrits par le serveur (service_role), lus par les membres. Idempotente.
create table if not exists product_stats (
  chatbot_id uuid not null references chatbots (id) on delete cascade,
  day date not null,
  product text not null,
  shown integer not null default 0,
  clicks integer not null default 0,
  primary key (chatbot_id, day, product)
);

alter table product_stats enable row level security;

drop policy if exists product_stats_select on product_stats;
create policy product_stats_select on product_stats
  for select using (
    exists (select 1 from chatbots c where c.id = product_stats.chatbot_id and is_org_member(c.organization_id))
  );

create or replace function product_stats_hit(p_chatbot_id uuid, p_products text[], p_kind text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into product_stats (chatbot_id, day, product, shown, clicks)
  select p_chatbot_id, (now() at time zone 'Europe/Paris')::date, p,
         case when p_kind = 'shown' then 1 else 0 end,
         case when p_kind = 'click' then 1 else 0 end
  from (select distinct unnest(p_products) as p) products
  where p_kind in ('shown', 'click')
  on conflict (chatbot_id, day, product) do update
    set shown = product_stats.shown + excluded.shown,
        clicks = product_stats.clicks + excluded.clicks;
$$;

revoke all on function product_stats_hit(uuid, text[], text) from public, anon, authenticated;
grant execute on function product_stats_hit(uuid, text[], text) to service_role;
