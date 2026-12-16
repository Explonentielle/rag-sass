import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { decryptText, encryptText } from '@/lib/crypto';
import type { LeadWebhookNotifier } from '@/lib/agent/leadWebhook';
import { logWarn } from '@/lib/logger';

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
    .select('id, kind, score, summary, contact, created_at')
    .eq('chatbot_id', chatbotId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    logWarn('leads.list_failed', { chatbotId, error: error.message });
    return null;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    score: row.score,
    summary: decryptText(row.summary),
    contact: decryptText(row.contact),
    createdAt: row.created_at,
  }));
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
