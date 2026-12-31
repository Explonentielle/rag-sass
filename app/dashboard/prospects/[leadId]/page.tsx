import Link from 'next/link';
import { notFound } from 'next/navigation';
import LeadCardForm from '@/components/LeadCardForm';
import { cardFromContact } from '@/lib/agent/leadCard';
import { getLead } from '@/lib/agent/leadRecords';
import { LEVELS, toLeadItem } from '@/lib/agent/leadItems';
import { LEAD_WEBHOOK_ALLOWED_PLANS } from '@/lib/billing/plans';
import { getCurrentOrg } from '@/lib/org';
import { createClient } from '@/lib/supabase/server';

// Fiche d'un prospect (roadmap V2 P6.38) : ce que le visiteur a dit, ce que l'équipe ajoute, l'envoi au CRM.
export default async function LeadPage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const org = await getCurrentOrg();
  if (!org || !/^[0-9a-f-]{36}$/i.test(leadId)) notFound();

  const supabase = await createClient();
  const lead = await getLead(supabase, leadId);
  if (!lead) notFound();
  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, name, lead_webhook_url')
    .eq('id', lead.chatbotId)
    .eq('organization_id', org.id)
    .maybeSingle();
  if (!chatbot) notFound();

  const card = lead.card ?? cardFromContact(lead.contact);
  const level = LEVELS[toLeadItem(lead, chatbot.id).level];

  return (
    <div className="mx-auto max-w-[84rem] space-y-8">
      <header>
        <Link href="/dashboard/prospects" className="text-sm font-medium text-brand-700 hover:text-brand-800">
          ← Prospects
        </Link>
        <h1 className="mt-2 break-words font-display text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.025em] text-slate-900 sm:text-[2.75rem]">
          {card.name || card.company || card.email || card.phone || 'Visiteur sans coordonnées'}
        </h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-slate-600">
          {level && <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${level.className}`}>{level.label}</span>}
          {chatbot.name}, le {new Date(lead.createdAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </p>
      </header>

      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <LeadCardForm
          leadId={lead.id}
          initialCard={card}
          initialStatus={lead.status}
          initialSentAt={lead.crmSentAt}
          editable={lead.editable}
          crm={!LEAD_WEBHOOK_ALLOWED_PLANS.includes(org.plan) ? 'plan' : chatbot.lead_webhook_url ? 'ready' : 'unset'}
          crmSettingsHref={`/dashboard/chatbots/${chatbot.id}?tab=leads`}
        />
        <section aria-labelledby="visiteur-titre" className="rounded-2xl bg-slate-50 p-6 sm:p-8">
          <h2 id="visiteur-titre" className="text-xl font-semibold text-slate-900">
            Ce que le visiteur a dit
          </h2>
          <p className="mt-3 whitespace-pre-line break-words text-slate-700">{lead.summary || 'Demande de rappel, sans précision.'}</p>
          <p className="mt-4 break-words text-sm text-slate-600">
            Coordonnées données : <strong className="font-semibold text-slate-900">{lead.contact || 'aucune'}</strong>
          </p>
          <Link href={`/dashboard/chatbots/${chatbot.id}?tab=conversations`} className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:text-brand-800">
            Voir les conversations de ce corpus
          </Link>
          <p className="mt-6 border-t border-slate-300 pt-4 text-sm text-slate-600">
            Cette fiche est effacée en même temps que sa conversation. Pour la garder plus longtemps, envoyez-la dans votre CRM.
          </p>
        </section>
      </div>
    </div>
  );
}
