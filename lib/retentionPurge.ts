import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { KEPT_STATUSES } from '@/lib/agent/leadCard';
import { removeConversationFiles } from '@/lib/chat/conversationFiles';
import { logInfo, logError } from '@/lib/logger';

// Kept in sync by hand with the interval in supabase/migrations/0006 (now
// unscheduled, see migration 0018) — 90 days, a pilot default, not a hard
// constraint.
export const RETENTION_DAYS = 90;
// Corbeille des conversations (roadmap V2 P6.7, migration 0056).
export const TRASH_DAYS = 30;
// Par lots : une liste d'identifiants dans une requête a une longueur limitée
// (audit du 2026-12-22 : au-delà de quelques centaines, la purge échouait chaque nuit).
export const PURGE_BATCH = 100;
/** Lots par nuit au plus (5 000 conversations) : le reste part les nuits suivantes. */
export const PURGE_MAX_BATCHES = 50;

/**
 * Purges conversations inactive for more than RETENTION_DAYS, Storage
 * objects included (docs/roadmap.md item 48's known gap). Why this replaced
 * the old pg_cron-only job (migration 0006): pg_cron can delete SQL rows,
 * but it can't reach Supabase Storage to remove the matching file objects —
 * `conversation_files` rows (and the storage_path they hold) cascade away
 * the instant their conversation is deleted, so a SQL-only purge silently
 * orphaned every visitor-uploaded file forever. This function cleans
 * Storage *first*, while those paths still exist, then deletes the rows.
 */
export async function purgeExpiredConversations(
  admin: SupabaseClient<Database>
): Promise<{ purged: number }> {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const trashCutoff = new Date(Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000).toISOString();

  let purged = 0;
  for (let batch = 0; batch < PURGE_MAX_BATCHES; batch++) {
    // Inactives depuis 90 jours, ou à la corbeille depuis 30 jours.
    const { data: expired, error } = await admin
      .from('conversations')
      .select('id, deleted_at')
      .or(`updated_at.lt.${cutoff},deleted_at.lt.${trashCutoff}`)
      .limit(PURGE_BATCH);

    if (error) {
      logError('retention_purge.query_failed', { error: error.message, purged });
      throw new Error(`Échec de la requête de purge: ${error.message}`);
    }

    const ids = (expired ?? []).map((c) => c.id);
    if (ids.length === 0) break;

    // Fiches « Contacté » et « Client » détachées avant la suppression, sinon elles partiraient avec la conversation.
    // Une conversation mise à la corbeille par un membre emporte toujours sa fiche.
    await keepFollowedLeads(admin, (expired ?? []).filter((c) => !c.deleted_at).map((c) => c.id));

    // Storage first: once the conversations below are deleted, the
    // conversation_files rows (and the storage_path they hold) cascade away
    // with them — nothing could find those paths to clean afterwards.
    await removeConversationFiles(admin, { conversationIds: ids });

    const { error: deleteError } = await admin.from('conversations').delete().in('id', ids);
    if (deleteError) {
      logError('retention_purge.delete_failed', { error: deleteError.message, count: ids.length, purged });
      throw new Error(`Échec de la suppression: ${deleteError.message}`);
    }
    purged += ids.length;
    if (ids.length < PURGE_BATCH) break;
  }

  logInfo('retention_purge.done', { purged });
  return { purged };
}

/** Durée d'une fiche suivie après sa dernière modification (page Confidentialité). */
export const LEAD_CARD_RETENTION_YEARS = 3;
// Colonne inconnue (Postgres, PostgREST) : migration 0083 absente, donc aucune fiche suivie.
const MISSING_COLUMN = ['42703', 'PGRST204'];

/** Un échec arrête la purge du jour : mieux vaut une conversation supprimée le lendemain qu'une fiche client perdue. */
async function keepFollowedLeads(admin: SupabaseClient<Database>, conversationIds: string[]): Promise<void> {
  if (conversationIds.length === 0) return;
  const { error } = await admin.from('leads').update({ conversation_id: null }).in('conversation_id', conversationIds).in('status', KEPT_STATUSES);
  if (!error || MISSING_COLUMN.includes(error.code)) return;
  logError('retention_purge.keep_leads_failed', { error: error.message, count: conversationIds.length });
  throw new Error(`Échec de la conservation des fiches : ${error.message}`);
}

/** Fiches gardées après leur conversation : effacées 3 ans après leur dernière modification. */
export async function purgeOldLeadCards(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<void> {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - LEAD_CARD_RETENTION_YEARS);
  const { error } = await admin.from('leads').delete().is('conversation_id', null).lt('card_updated_at', cutoff.toISOString());
  if (error && !MISSING_COLUMN.includes(error.code)) throw new Error(`Échec de la purge des fiches : ${error.message}`);
}

/** Relevé de consommation : 13 mois, pour comparer un mois à celui de l'année d'avant (roadmap V2 P6.29). */
export const USAGE_RETENTION_MONTHS = 13;

export async function purgeOldUsage(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<{ purged: number }> {
  // Depuis le début du mois : un mois affiché est toujours entier.
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - USAGE_RETENTION_MONTHS, 1)).toISOString();
  const { count, error } = await admin.from('usage_events').delete({ count: 'exact' }).lt('created_at', cutoff);
  if (error) throw new Error(`Échec de la purge de la consommation : ${error.message}`);
  logInfo('usage.purged', { purged: count ?? 0 });
  return { purged: count ?? 0 };
}

/** Compteurs de produits du widget (migration 0082) : même durée que la consommation. Table absente tolérée. */
export async function purgeOldProductStats(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<void> {
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - USAGE_RETENTION_MONTHS, 1)).toISOString().slice(0, 10);
  const { error } = await admin.from('product_stats').delete().lt('day', cutoff);
  if (error) logError('product_stats.purge_failed', { error: error.message });
}
