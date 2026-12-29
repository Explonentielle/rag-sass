import LeadsList from '@/components/LeadsList';
import EmailToolToggle from '@/components/EmailToolToggle';
import LeadQualificationToggle from '@/components/LeadQualificationToggle';
import LeadWebhookForm from '@/components/LeadWebhookForm';
import { resolveWebhookTarget } from '@/lib/agent/leadWebhook';
import { LEAD_WEBHOOK_ALLOWED_PLANS } from '@/lib/billing/plans';
import { hasContactDetails } from '@/lib/agent/toolGuards';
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
        intéressé est qualifié (réglages ci-dessous).
      </Card>
    );
  }
  return (
    <LeadsList
      chatbotId={chatbotId}
      leads={leads.map((lead) => ({
        id: lead.id,
        level: lead.kind === 'callback' ? 'callback' : (lead.score ?? 'froid'),
        reachable: isReachable(lead),
        summary: lead.summary,
        contact: lead.contact,
        createdAt: lead.createdAt,
      }))}
    />
  );
}

/** Quelqu'un à rappeler : coordonnées laissées, ou rappel demandé (roadmap V2 P6.33). */
function isReachable(lead: Lead): boolean {
  return lead.kind === 'callback' || hasContactDetails(lead.contact);
}

export default async function LeadsTab({ chatbot, plan }: TabProps) {
  const leads = await listLeads(await createClient(), chatbot.id, 1000);
  return (
    <div className="space-y-10">
      <TabSection
        title={`Prospects à recontacter${leads ? ` (${leads.filter(isReachable).length.toLocaleString('fr-FR')})` : ''}`}
        description="Les visiteurs qui ont demandé à être recontactés ou laissé leurs coordonnées, du plus récent au plus ancien. Vous recevez un email pour chacun si une adresse est enregistrée ci-dessous. Ils sont supprimés avec leur conversation."
      >
        <LeadList chatbotId={chatbot.id} leads={leads} />
      </TabSection>

      <TabSection
        title="Notifications par email"
        description="Où vous recevez les demandes de rappel, les prospects repérés et les fichiers envoyés par vos visiteurs."
      >
        <EmailToolToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.allow_email_tool}
          initialEmail={chatbot.notification_email}
        />
      </TabSection>

      <TabSection
        title="Visiteurs intéressés"
        description="Pour savoir qui rappeler en premier."
      >
        <LeadQualificationToggle
          chatbotId={chatbot.id}
          initialValue={chatbot.allow_lead_qualification}
          initialCriteria={chatbot.lead_qualification_criteria}
          initialMeetingLink={chatbot.meeting_link}
          notificationEmailSet={!!chatbot.notification_email}
        />
      </TabSection>

      <TabSection
        title="Envoi vers vos outils"
        description="Pour retrouver vos prospects dans vos outils habituels."
      >
        <LeadWebhookForm
          chatbotId={chatbot.id}
          initialUrl={chatbot.lead_webhook_url}
          initialSecret={resolveWebhookTarget(chatbot.lead_webhook_url, chatbot.lead_webhook_secret)?.secret ?? null}
          allowed={!!plan && LEAD_WEBHOOK_ALLOWED_PLANS.includes(plan)}
        />
      </TabSection>
    </div>
  );
}
