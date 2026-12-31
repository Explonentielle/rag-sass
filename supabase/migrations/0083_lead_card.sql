-- Fiche prospect (roadmap V2 P6.38) : informations saisies par l'équipe (nom, entreprise, email, téléphone, note),
-- chiffrées ensemble comme le résumé et les coordonnées (lib/crypto.ts), suivi, date du dernier envoi au CRM et de la dernière modification (durée de conservation).
-- Ce que le visiteur a dit (summary, contact) n'est jamais modifiable : seules ces colonnes le sont, par les membres.
-- Additive et idempotente.
alter table leads add column if not exists card text;
alter table leads add column if not exists status text not null default 'nouveau';
alter table leads add column if not exists crm_sent_at timestamptz;
alter table leads add column if not exists card_updated_at timestamptz;

alter table leads drop constraint if exists leads_status_check;
alter table leads add constraint leads_status_check check (status in ('nouveau', 'contacte', 'client', 'sans_suite'));

revoke update on leads from anon, authenticated;
grant update (card, status, crm_sent_at, card_updated_at) on leads to authenticated;

drop policy if exists leads_update on leads;
create policy leads_update on leads
  for update using (
    exists (select 1 from chatbots c where c.id = leads.chatbot_id and is_org_member(c.organization_id))
  ) with check (
    exists (select 1 from chatbots c where c.id = leads.chatbot_id and is_org_member(c.organization_id))
  );
