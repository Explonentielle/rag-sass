import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { deleteDocuments } from '@/lib/documents/deleteDocuments';
import { logInfo } from '@/lib/logger';

// L'adresse d'envoi vaut 2 heures : au-delà de 2 jours sans finish_upload, l'envoi est abandonné.
export const ABANDONED_UPLOAD_DAYS = 2;
const PURGE_LIMIT = 200;

/** Purge quotidienne des envois directs MCP (get_upload_url) jamais terminés par finish_upload. */
export async function purgeAbandonedUploads(
  admin: SupabaseClient<Database>,
  now: Date = new Date()
): Promise<{ removed: number; failed: number }> {
  const before = new Date(now.getTime() - ABANDONED_UPLOAD_DAYS * 24 * 60 * 60 * 1000).toISOString();
  // content_hash vide et fichier prévu : seul get_upload_url crée ces lignes (add_document et update_document posent l'empreinte).
  const { data, error } = await admin
    .from('documents')
    .select('id, storage_path, chatbot_id')
    .eq('source_provider', 'mcp')
    .eq('status', 'pending')
    .is('content_hash', null)
    .not('storage_path', 'is', null)
    .lt('uploaded_at', before)
    .order('uploaded_at', { ascending: true })
    .limit(PURGE_LIMIT);
  if (error) throw new Error(`Lecture des envois en attente : ${error.message}`);
  const docs = data ?? [];
  if (docs.length === 0) return { removed: 0, failed: 0 };

  const { deleted, failed } = await deleteDocuments(admin, docs);
  logInfo('mcp.abandoned_uploads_purged', { removed: deleted.length, failed: failed.length });
  return { removed: deleted.length, failed: failed.length };
}
