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

const LEAD_BADGES: Record<string, { label: string; className: string }> = {
  callback: { label: 'Rappel demandé', className: 'border-brand-200 bg-brand-50 text-brand-700' },
  chaud: { label: 'Prospect chaud', className: 'border-success-200 bg-success-50 text-success-700' },
  tiede: { label: 'Prospect tiède', className: 'border-brass-200 bg-brass-50 text-brass-700' },
  froid: { label: 'Prospect froid', className: 'border-slate-200 bg-white text-slate-500' },
};

function formatLeadDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function LeadList({ leads }: { leads: Lead[] | null }) {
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
  const reachable = leads.filter(isReachable);
  const anonymous = leads.filter((lead) => !isReachable(lead));
  return (
    <div className="space-y-4">
      {reachable.length > 0 ? (
        <LeadCards leads={reachable} />
      ) : (
        <Card className="px-5 py-6 text-center text-sm text-slate-500">Personne à recontacter pour l’instant.</Card>
      )}
      {anonymous.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-slate-700">
            Sans coordonnées ({anonymous.length.toLocaleString('fr-FR')}) : ce que cherchaient ces visiteurs
          </summary>
          <div className="mt-3">
            <LeadCards leads={anonymous} />
          </div>
        </details>
      )}
    </div>
  );
}

/** Quelqu'un à rappeler : coordonnées laissées, ou rappel demandé (roadmap V2 P6.33). */
function isReachable(lead: Lead): boolean {
  return lead.kind === 'callback' || hasContactDetails(lead.contact);
}

function LeadCards({ leads }: { leads: Lead[] }) {
  return (
    <Card className="divide-y divide-slate-100">
      {leads.map((lead) => {
        const badge = LEAD_BADGES[lead.kind === 'callback' ? 'callback' : (lead.score ?? 'froid')];
        return (
          <div key={lead.id} className="px-5 py-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
              <span className="font-medium text-slate-900">{lead.contact || 'Coordonnées non données'}</span>
              <span className="ml-auto text-xs text-slate-500">{formatLeadDate(lead.createdAt)}</span>
            </div>
            {lead.summary && <p className="mt-1.5 whitespace-pre-line text-slate-600">{lead.summary}</p>}
          </div>
        );
      })}
    </Card>
  );
}

export default async function LeadsTab({ chatbot, plan }: TabProps) {
  const leads = await listLeads(await createClient(), chatbot.id);
  return (
    <div className="space-y-10">
      <TabSection
        title={`Prospects à recontacter${leads ? ` (${leads.filter(isReachable).length.toLocaleString('fr-FR')})` : ''}`}
        description="Les visiteurs qui ont demandé à être recontactés ou laissé leurs coordonnées, du plus récent au plus ancien. Vous recevez un email pour chacun si une adresse est enregistrée ci-dessous. Ils sont supprimés avec leur conversation."
      >
        <LeadList leads={leads} />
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
