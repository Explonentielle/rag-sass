import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, McpWritePrevious } from '@/types/database';
import { checkRateLimit } from '@/lib/chat/rateLimit';
import { purgeDocumentVersions } from '@/lib/mcp/documentVersions';
import { logWarn } from '@/lib/logger';
import type { MCP_TOOL_LABELS } from '@/lib/mcp/toolLabels';

// Dette du serveur MCP (migration 0066) : journal des écritures faites par une
// clé, et limite de débit partagée par toutes les instances du serveur.

export interface McpWriteEntry {
  tool: keyof typeof MCP_TOOL_LABELS;
  chatbotId?: string | null;
  targetId?: string | null;
  /** Titres, noms de réglages, nombres : jamais de contenu de visiteur. */
  summary: string;
  previous?: McpWritePrevious | null;
}

/** Enregistre une écriture ; au mieux : un échec est journalisé, l'écriture elle-même n'est jamais bloquée. */
export async function recordMcpWrite(
  admin: SupabaseClient<Database>,
  key: { organizationId: string; keyId: string },
  entry: McpWriteEntry
): Promise<void> {
  try {
    const { error } = await admin.from('mcp_writes').insert({
      organization_id: key.organizationId,
      api_key_id: key.keyId,
      chatbot_id: entry.chatbotId ?? null,
      tool: entry.tool,
      target_id: entry.targetId ?? null,
      summary: entry.summary.slice(0, 500),
      previous: entry.previous ?? null,
    });
    if (error) logWarn('mcp.journal_failed', { organizationId: key.organizationId, tool: entry.tool, error: error.message });
  } catch (err) {
    logWarn('mcp.journal_failed', { organizationId: key.organizationId, tool: entry.tool, error: err instanceof Error ? err.message : String(err) });
  }
}

/**
 * Un appel de plus sur le débit d'une clé, compté en base pour toutes les
 * instances du serveur. Base injoignable : repli sur le compteur en mémoire
 * de l'instance, plutôt que de bloquer l'outil du client.
 */
export async function hitMcpRate(
  admin: SupabaseClient<Database>,
  keyId: string,
  bucket: 'write' | 'search',
  limit: number
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  try {
    const { data, error } = await admin.rpc('mcp_rate_hit', { p_key_id: keyId, p_bucket: bucket, p_limit: limit, p_window_seconds: 60 });
    const row = Array.isArray(data) ? data[0] : null;
    if (!error && row) return row.allowed ? { allowed: true } : { allowed: false, retryAfterSeconds: row.retry_after };
    if (error) logWarn('mcp.rate_shared_failed', { keyId, error: error.message });
  } catch (err) {
    logWarn('mcp.rate_shared_failed', { keyId, error: err instanceof Error ? err.message : String(err) });
  }
  return checkRateLimit(`mcp-${bucket}:${keyId}`, limit);
}

/** Documents qu'une clé peut mettre à la corbeille par jour (UTC) : arrête un outil qui s'emballe (roadmap V2 P5.8). */
export const MCP_DELETIONS_PER_DAY = 500;

/** Suppressions du jour d'après le journal : un document par delete_document, le nombre en tête du résumé pour un lot. */
export function countJournaledDeletions(rows: { tool: string; summary: string }[]): number {
  return rows.reduce((sum, r) => sum + (r.tool === 'delete_documents' ? Number.parseInt(r.summary, 10) || 0 : 1), 0);
}

/**
 * Compte `amount` suppressions sur le plafond quotidien d'une clé, ou refuse sans rien compter. Avant la migration
 * 0077 (fonction mcp_rate_add absente), le compte vient du journal. Base injoignable : on laisse passer, la corbeille
 * garde tout 30 jours.
 */
export async function takeMcpDeletions(admin: SupabaseClient<Database>, keyId: string, amount: number, now: Date = new Date()): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc('mcp_rate_add', {
      p_key_id: keyId,
      p_bucket: 'delete',
      p_amount: amount,
      p_limit: MCP_DELETIONS_PER_DAY,
      p_window_seconds: 24 * 60 * 60,
    });
    const row = Array.isArray(data) ? data[0] : null;
    if (!error && row) return row.allowed;

    const dayStart = `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;
    const journal = await admin
      .from('mcp_writes')
      .select('tool, summary')
      .eq('api_key_id', keyId)
      .in('tool', ['delete_document', 'delete_documents'])
      .gte('created_at', dayStart);
    if (journal.error) throw new Error(journal.error.message);
    return countJournaledDeletions(journal.data ?? []) + amount <= MCP_DELETIONS_PER_DAY;
  } catch (err) {
    logWarn('mcp.delete_cap_failed', { keyId, error: err instanceof Error ? err.message : String(err) });
    return true;
  }
}

/** Durée de conservation du journal des écritures MCP. */
export const MCP_JOURNAL_RETENTION_DAYS = 90;

/** Purge quotidienne : journal au-delà de 90 jours, compteurs de débit de la veille. */
export async function purgeMcpJournal(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<void> {
  const journalLimit = new Date(now.getTime() - MCP_JOURNAL_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const counterLimit = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  // Fichiers des anciennes versions d'abord : leur chemin disparaît avec l'entrée du journal.
  await purgeDocumentVersions(admin, journalLimit);
  const [journal, counters] = await Promise.all([
    admin.from('mcp_writes').delete().lt('created_at', journalLimit),
    admin.from('mcp_rate_counters').delete().lt('window_start', counterLimit),
  ]);
  // Compteurs du widget public (migration 0068) : la fenêtre la plus longue est d'un jour.
  const sharedLimit = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const shared = await admin.from('rate_counters').delete().lt('window_start', sharedLimit);
  if (shared.error) logWarn('rate_limit.purge_failed', { error: shared.error.message });
  if (journal.error) logWarn('mcp.journal_purge_failed', { error: journal.error.message });
  if (counters.error) logWarn('mcp.rate_purge_failed', { error: counters.error.message });
}
