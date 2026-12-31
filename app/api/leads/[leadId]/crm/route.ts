import { NextResponse } from 'next/server';
import { cardFromContact } from '@/lib/agent/leadCard';
import { getLead } from '@/lib/agent/leadRecords';
import { deliverWebhook, resolveWebhookTarget } from '@/lib/agent/leadWebhook';
import { LEAD_WEBHOOK_ALLOWED_PLANS } from '@/lib/billing/plans';
import { logInfo, logWarn } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

// Envoi d'une fiche prospect au CRM réglé dans son corpus, à la demande d'un membre (roadmap V2 P6.38).
export async function POST(_request: Request, { params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  // RLS : seulement les prospects et corpus des organisations du membre.
  const lead = await getLead(supabase, leadId);
  if (!lead) return NextResponse.json({ error: 'Prospect introuvable.' }, { status: 404 });
  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, name, organization_id, lead_webhook_url, lead_webhook_secret')
    .eq('id', lead.chatbotId)
    .single();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
  const { data: org } = await supabase.from('organizations').select('plan').eq('id', chatbot.organization_id).single();
  if (!org || !LEAD_WEBHOOK_ALLOWED_PLANS.includes(org.plan)) {
    return NextResponse.json({ error: 'L’envoi des prospects vers un CRM nécessite le palier PME ou Métier.' }, { status: 403 });
  }
  const target = resolveWebhookTarget(chatbot.lead_webhook_url, chatbot.lead_webhook_secret);
  if (!target) return NextResponse.json({ error: 'Aucun CRM n’est branché sur ce corpus.' }, { status: 400 });

  const result = await deliverWebhook(target, 'lead.transferred', {
    chatbot: { id: chatbot.id, name: chatbot.name },
    lead_id: lead.id,
    ...(lead.score ? { score: lead.score } : {}),
    summary: lead.summary,
    contact: lead.contact,
    ...(lead.card ?? cardFromContact(lead.contact)),
    status: lead.status,
  });
  if (!result.ok) {
    logWarn('lead_transfer.failed', { leadId, chatbotId: chatbot.id, status: result.status, error: result.error });
    return NextResponse.json({ error: `Le CRM n’a pas reçu la fiche. ${result.error ?? ''}`.trim() }, { status: 502 });
  }
  const sentAt = new Date().toISOString();
  const { error } = await supabase.from('leads').update({ crm_sent_at: sentAt }).eq('id', leadId);
  if (error) logWarn('lead_transfer.mark_failed', { leadId, error: error.message });
  logInfo('lead_transfer.delivered', { leadId, chatbotId: chatbot.id, userId: user.id });
  return NextResponse.json({ sentAt });
}
