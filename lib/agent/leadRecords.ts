import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { decryptText, encryptText } from '@/lib/crypto';
import type { LeadWebhookNotifier } from '@/lib/agent/leadWebhook';
import { readCard, type LeadCard, type LeadStatus } from '@/lib/agent/leadCard';
import { contactDetailsIn, hasContactDetails } from '@/lib/agent/toolGuards';
import { sendEmail } from '@/lib/email';
import { leadEmail } from '@/lib/agent/agenticTools';
import { logInfo, logWarn } from '@/lib/logger';

// Prospects reçus par le widget (migration 0058), listés dans l'onglet « Leads et intégrations ».

type LeadRow = Database['public']['Tables']['leads']['Row'];
type LeadScore = NonNullable<LeadRow['score']>;

export interface Lead {
  id: string;
  kind: LeadRow['kind'];
  score: LeadScore | null;
  summary: string;
  contact: string;
  createdAt: string;
  conversationId: string | null;
  /** Fiche remplie par l'équipe ; null si elle ne l'a jamais été. */
  card: LeadCard | null;
  status: LeadStatus;
  crmSentAt: string | null;
  /** Faux tant que la migration 0083 n'est pas appliquée. */
  editable: boolean;
}

function toLead(row: LeadRow): Lead {
  return {
    id: row.id,
    kind: row.kind,
    score: row.score,
    summary: decryptText(row.summary),
    contact: decryptText(row.contact),
    createdAt: row.created_at,
    conversationId: row.conversation_id,
    card: row.card ? readCard(decryptText(row.card)) : null,
    status: row.status ?? 'nouveau',
    crmSentAt: row.crm_sent_at ?? null,
    editable: row.card !== undefined,
  };
}

/** Un prospect avec sa fiche (RLS du client) ; null s'il est introuvable ou illisible. */
export async function getLead(supabase: SupabaseClient<Database>, id: string): Promise<(Lead & { chatbotId: string }) | null> {
  const { data, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (error) logWarn('leads.get_failed', { leadId: id, error: error.message });
  return data ? { ...toLead(data), chatbotId: data.chatbot_id } : null;
}

const SCORES: LeadScore[] = ['chaud', 'tiede', 'froid'];

/**
 * Enregistre chaque prospect avant de le passer au webhook (s'il y en a un) :
 * la liste reste complète même quand l'email ou le webhook échoue. Meilleur
 * effort : un échec d'écriture est journalisé (sans contenu) et ne bloque rien.
 */
export function withLeadRecording(
  admin: SupabaseClient<Database>,
  base: { chatbotId: string; conversationId: string },
  notifyWebhook: LeadWebhookNotifier | undefined,
  logCtx: Record<string, unknown>
): LeadWebhookNotifier {
  return async (event, fields) => {
    const score = SCORES.find((s) => s === fields.score) ?? null;
    const { error } = await admin.from('leads').insert({
      chatbot_id: base.chatbotId,
      conversation_id: base.conversationId,
      kind: event === 'lead.qualified' ? 'qualified' : 'callback',
      score,
      summary: encryptText(fields.summary ?? ''),
      contact: encryptText(fields.contact ?? ''),
    });
    if (error) logWarn('leads.record_failed', { ...logCtx, event, error: error.message });
    await notifyWebhook?.(event, fields);
  };
}

/** Derniers prospects d'un corpus, déchiffrés ; null si la lecture échoue. */
export async function listLeads(supabase: SupabaseClient<Database>, chatbotId: string, limit = 200): Promise<Lead[] | null> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('chatbot_id', chatbotId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    logWarn('leads.list_failed', { chatbotId, error: error.message });
    return null;
  }
  return (data ?? []).map(toLead);
}

/** Derniers prospects de plusieurs corpus et leur nombre depuis une date (accueil du tableau de bord) ; null si la lecture échoue. */
export async function listRecentLeads(
  supabase: SupabaseClient<Database>,
  chatbotIds: string[],
  since: string,
  limit: number
): Promise<{ leads: (Lead & { chatbotId: string })[]; countSince: number } | null> {
  if (chatbotIds.length === 0) return { leads: [], countSince: 0 };
  const [latest, recent] = await Promise.all([
    supabase
      .from('leads')
      .select('*')
      .in('chatbot_id', chatbotIds)
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase.from('leads').select('id', { count: 'exact', head: true }).in('chatbot_id', chatbotIds).gte('created_at', since),
  ]);
  const error = latest.error ?? recent.error;
  if (error) {
    logWarn('leads.recent_failed', { error: error.message });
    return null;
  }
  return {
    countSince: recent.count ?? 0,
    leads: (latest.data ?? []).map((row) => ({ ...toLead(row), chatbotId: row.chatbot_id })),
  };
}

/** Vrai si la conversation a déjà un prospect qualifié : la qualification n'est proposée qu'une fois (deux mails pour une conversation, 2026-12-15). */
export async function hasQualifiedLead(admin: SupabaseClient<Database>, chatbotId: string, conversationId: string): Promise<boolean> {
  const { count, error } = await admin
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('chatbot_id', chatbotId)
    .eq('conversation_id', conversationId)
    .eq('kind', 'qualified');
  if (error) {
    logWarn('leads.check_failed', { chatbotId, error: error.message });
    return false;
  }
  return (count ?? 0) > 0;
}

/** Prospect sans email ni téléphone : enregistré sans mail ni webhook (H26, étendu à tous les scores par P6.33). */
export async function recordPendingLead(
  admin: SupabaseClient<Database>,
  base: { chatbotId: string; conversationId: string },
  lead: { summary: string; score: string },
  logCtx: Record<string, unknown>
): Promise<void> {
  const { error } = await admin.from('leads').insert({
    chatbot_id: base.chatbotId,
    conversation_id: base.conversationId,
    kind: 'qualified',
    score: SCORES.find((s) => s === lead.score) ?? null,
    summary: encryptText(lead.summary),
    contact: encryptText(''),
  });
  if (error) logWarn('leads.pending_record_failed', { ...logCtx, error: error.message });
}

/**
 * Coordonnées écrites par le visiteur pour un prospect en attente : le serveur complète la fiche et envoie le mail
 * du lead (et son webhook), sans dépendre du modèle. Vrai si le lead a été transmis.
 */
export async function completePendingLeadContact(
  admin: SupabaseClient<Database>,
  params: {
    chatbotId: string;
    conversationId: string;
    visitorMessage: string;
    /** null : pas d'adresse de notification, la fiche est complétée sans mail (P6.35). */
    ownerEmail: string | null;
    notifyWebhook?: LeadWebhookNotifier;
    logCtx: Record<string, unknown>;
  }
): Promise<boolean> {
  const given = contactDetailsIn(params.visitorMessage);
  if (!given.length) return false;

  const { data: lead, error } = await admin
    .from('leads')
    .select('id, score, summary, contact')
    .eq('chatbot_id', params.chatbotId)
    .eq('conversation_id', params.conversationId)
    .eq('kind', 'qualified')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logWarn('leads.pending_check_failed', { ...params.logCtx, error: error.message });
    return false;
  }
  if (!lead || hasContactDetails(decryptText(lead.contact))) return false;

  const contact = given.join(', ');
  const summary = decryptText(lead.summary);
  const score = lead.score ?? 'tiede';
  const { error: updateError } = await admin.from('leads').update({ contact: encryptText(contact) }).eq('id', lead.id);
  if (updateError) logWarn('leads.pending_update_failed', { ...params.logCtx, error: updateError.message });

  await params.notifyWebhook?.('lead.qualified', { score, summary, contact });
  if (!params.ownerEmail) return !updateError;
  try {
    await sendEmail({ to: params.ownerEmail, ...leadEmail(score, summary, contact) });
    logInfo('leads.pending_sent', params.logCtx);
    return true;
  } catch (err) {
    logWarn('leads.pending_email_failed', { ...params.logCtx, error: err instanceof Error ? err.message : String(err) });
    return false;
  }
}
