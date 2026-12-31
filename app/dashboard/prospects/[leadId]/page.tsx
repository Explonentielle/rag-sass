import Link from 'next/link';
import { notFound } from 'next/navigation';
import ConversationDetail from '@/components/ConversationDetail';
import LeadCardForm from '@/components/LeadCardForm';
import { cardFromContact } from '@/lib/agent/leadCard';
import { getLead } from '@/lib/agent/leadRecords';
import { LEVELS, toLeadItem } from '@/lib/agent/leadItems';
import { LEAD_WEBHOOK_ALLOWED_PLANS } from '@/lib/billing/plans';
import { getCurrentOrg } from '@/lib/org';
import { createClient } from '@/lib/supabase/server';

// Fiche d'un prospect (roadmap V2 P6.38) : ce que le visiteur a dit, ce que l'équipe ajoute, l'envoi au CRM.
export default async function LeadPage({ params, searchParams }: { params: Promise<{ leadId: string }>; searchParams: Promise<{ de?: string | string[] }> }) {
  const { leadId } = await params;
  const fromCorpus = (await searchParams).de === 'corpus';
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
        <Link href={fromCorpus ? `/dashboard/chatbots/${chatbot.id}?tab=prospects` : '/dashboard/prospects'} className="text-sm font-medium text-brand-700 hover:text-brand-800">
          {fromCorpus ? `← Prospects de ${chatbot.name}` : '← Prospects'}
        </Link>
        <h1 className="mt-2 break-words font-display text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.025em] text-slate-900 sm:text-[2.75rem]">
          {card.name || card.company || card.email || card.phone || 'Visiteur sans coordonnées'}
        </h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-slate-600">
          {level && <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${level.className}`}>{level.label}</span>}
          <span>
            <Link href={`/dashboard/chatbots/${chatbot.id}`} className="font-semibold text-brand-700 hover:text-brand-800">
              {chatbot.name}
            </Link>
            , le {new Date(lead.createdAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </span>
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
          {lead.conversationId && (
            <a href="#conversation" className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:text-brand-800">
              Lire la conversation
            </a>
          )}
          <p className="mt-6 border-t border-slate-300 pt-4 text-sm text-slate-600">
            {lead.conversationId
              ? 'La conversation est effacée 90 jours après sa dernière activité, et la fiche avec elle, sauf si vous la passez en « Contacté » ou « Client ». Supprimer la conversation vous-même efface toujours la fiche.'
              : 'La conversation a été effacée au bout de 90 jours. La fiche est gardée 3 ans après sa dernière modification.'}
          </p>
        </section>
      </div>

      {lead.conversationId && (
        <section id="conversation" aria-labelledby="conversation-titre" className="scroll-mt-8 pt-6">
          <h2 id="conversation-titre" className="font-display text-[1.625rem] font-semibold leading-[1.15] tracking-[-0.02em] text-slate-900 sm:text-[2rem]">
            La conversation
          </h2>
          <div className="mt-5 overflow-hidden rounded-2xl bg-slate-50 py-3">
            <ConversationDetail chatbotId={chatbot.id} conversationId={lead.conversationId} />
          </div>
        </section>
      )}
    </div>
  );
}
