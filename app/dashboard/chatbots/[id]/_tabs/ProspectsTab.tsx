import Link from 'next/link';
import LeadsList from '@/components/LeadsList';
import { isToContact, toLeadItem } from '@/lib/agent/leadItems';
import { listLeads, type Lead } from '@/lib/agent/leadRecords';
import { createClient } from '@/lib/supabase/server';
import { Card } from '@/components/ui/Card';
import { TabSection, type TabProps } from './shared';

function LeadList({ chatbotId, leads }: { chatbotId: string; leads: Lead[] | null }) {
  if (leads === null) {
    return <p className="text-sm text-slate-500">La liste des prospects est indisponible pour le moment. Les notifications par email continuent.</p>;
  }
  if (leads.length === 0) {
    return (
      <Card className="px-5 py-10 text-center text-sm text-slate-500">
        Aucun prospect pour l’instant. Ils apparaissent ici dès qu’un visiteur demande à être recontacté ou qu’un visiteur
        intéressé est qualifié (Réglages, puis Prospects et intégrations).
      </Card>
    );
  }
  return (
    <LeadsList
      leads={leads.map((lead) => toLeadItem(lead, chatbotId))}
    />
  );
}

/** Prospects de ce corpus, dans Suivi ; les emails d'alerte et l'envoi au CRM se règlent dans LeadsTab. */
export default async function ProspectsTab({ chatbot }: TabProps) {
  const leads = await listLeads(await createClient(), chatbot.id, 1000);
  const toContact = leads?.filter((l) => isToContact(toLeadItem(l, chatbot.id))).length;
  return (
    <TabSection
      title={`Prospects à recontacter${toContact === undefined ? '' : ` (${toContact.toLocaleString('fr-FR')})`}`}
      description={
        <>
          Les visiteurs qui ont demandé à être recontactés ou laissé leurs coordonnées, du plus récent au plus ancien. Ils sont supprimés avec
          leur conversation, sauf ceux passés en « Contacté » ou « Client » dans leur fiche.{' '}
          <Link href={`/dashboard/chatbots/${chatbot.id}?tab=leads`} className="font-semibold text-brand-700 hover:text-brand-800">
            Régler les emails d’alerte et l’envoi au CRM
          </Link>
        </>
      }
    >
      <LeadList chatbotId={chatbot.id} leads={leads} />
    </TabSection>
  );
}
