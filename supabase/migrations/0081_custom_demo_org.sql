-- Organisation réservée aux démos « Décrivez votre métier » (roadmap V2 P2.5) : aucun membre,
-- palier Pro sans dépassement (ses 1 000 crédits par mois plafonnent la dépense). Une ligne ajoutée. Idempotente.
insert into organizations (id, name, plan, overage_mode)
values ('d3e00000-0000-4000-8000-000000000081', 'Démos sur mesure (automatique)', 'pro', 'block')
on conflict (id) do nothing;
