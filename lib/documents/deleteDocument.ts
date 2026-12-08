import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { deleteDocumentChunks } from '@/lib/rag/elasticsearch';
import { logError, logInfo } from '@/lib/logger';

export interface DeletableDocument {
  id: string;
  storage_path: string | null;
  chatbot_id: string;
}

/**
 * Supprime un document partout : ses segments dans Elasticsearch, son original
 * dans Storage, puis sa ligne. L'appelant a déjà vérifié que le document est
 * à lui (RLS pour l'application, corpus ouverts à la clé pour le MCP).
 */
export async function deleteDocument(
  supabase: SupabaseClient<Database>,
  document: DeletableDocument
): Promise<{ ok: true } | { ok: false; error: PostgrestError }> {
  try {
    await deleteDocumentChunks(document.id);
  } catch (err) {
    // Un incident Elasticsearch ne bloque pas la suppression : mieux vaut un
    // segment orphelin, tracé ici, qu'un document impossible à supprimer.
    logError('document.delete_es_failed', {
      documentId: document.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Une page web importée avant l'item 100 n'a pas d'instantané : rien à supprimer dans Storage.
  if (document.storage_path) {
    const { error: storageError } = await supabase.storage.from('documents').remove([document.storage_path]);
    if (storageError) {
      logError('document.delete_storage_failed', { documentId: document.id, error: storageError.message });
    }
  }

  const { error } = await supabase.from('documents').delete().eq('id', document.id);
  if (error) return { ok: false, error };

  logInfo('document.deleted', { documentId: document.id, chatbotId: document.chatbot_id });
  return { ok: true };
}
