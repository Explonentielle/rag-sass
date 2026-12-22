import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { deleteDocumentChunks } from '@/lib/rag/elasticsearch';
import { processDocument, processUrlDocument } from '@/lib/rag/ingest';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import type { SupportedFileType } from '@/lib/rag/extract';
import { TRASH_DAYS } from '@/lib/retentionPurge';
import { logError, logInfo } from '@/lib/logger';
import { removeStorageFiles } from '@/lib/storageRemove';

// Corbeille des documents (roadmap V2 P6.7, migration 0057) : la ligne quitte
// `documents` pour `document_trash`, l'original reste dans Storage jusqu'à la purge.

type DocumentRow = Database['public']['Tables']['documents']['Row'];
type Failure = { ok: false; error: string; dbError?: PostgrestError };

export async function trashDocument(
  supabase: SupabaseClient<Database>,
  documentId: string,
  deletedBy: string | null
): Promise<{ ok: true } | Failure> {
  const { data: row, error } = await supabase.from('documents').select('*').eq('id', documentId).single();
  if (error || !row) return { ok: false, error: 'Document introuvable.', dbError: error ?? undefined };

  const { error: trashError } = await supabase
    .from('document_trash')
    .upsert({ id: row.id, chatbot_id: row.chatbot_id, document: row, deleted_by: deletedBy });
  if (trashError) return { ok: false, error: 'Le document n’a pas pu être mis à la corbeille.', dbError: trashError };

  try {
    await deleteDocumentChunks(row.id);
  } catch (err) {
    logError('document.trash_es_failed', { documentId: row.id, error: err instanceof Error ? err.message : String(err) });
  }

  const { error: deleteError } = await supabase.from('documents').delete().eq('id', row.id);
  if (deleteError) {
    await supabase.from('document_trash').delete().eq('id', row.id);
    return { ok: false, error: 'Le document n’a pas pu être mis à la corbeille.', dbError: deleteError };
  }

  logInfo('document.trashed', { documentId: row.id, chatbotId: row.chatbot_id });
  return { ok: true };
}

/** Met plusieurs documents à la corbeille, quelques-uns à la fois ; renvoie ceux qui ont échoué. */
export async function trashDocuments(
  supabase: SupabaseClient<Database>,
  documentIds: string[],
  deletedBy: string | null
): Promise<{ trashed: string[]; failed: string[] }> {
  const trashed: string[] = [];
  const failed: string[] = [];
  for (let i = 0; i < documentIds.length; i += 5) {
    const batch = documentIds.slice(i, i + 5);
    const results = await Promise.all(batch.map((id) => trashDocument(supabase, id, deletedBy)));
    results.forEach((res, j) => (res.ok ? trashed : failed).push(batch[j]));
  }
  return { trashed, failed };
}

/**
 * Recrée le document avec son identifiant d'origine, puis renvoie la
 * réindexation depuis l'original, à lancer en arrière-plan par l'appelant.
 */
export async function restoreDocument(
  supabase: SupabaseClient<Database>,
  documentId: string,
  // Réindexation : client serveur depuis le tableau de bord, une page relue y dépose son instantané.
  ingestClient: SupabaseClient<Database> = supabase
): Promise<{ ok: true; reindex: () => Promise<unknown> } | Failure> {
  const { data: trashed, error } = await supabase
    .from('document_trash')
    .select('id, chatbot_id, document')
    .eq('id', documentId)
    .single();
  if (error || !trashed) return { ok: false, error: 'Document introuvable dans la corbeille.', dbError: error ?? undefined };

  const doc: DocumentRow = trashed.document;
  const isPage = doc.file_type === 'url';
  if (!isPage && !doc.storage_path) return { ok: false, error: 'L’original de ce document n’a pas été gardé : il ne peut pas être restauré.' };

  const { data: chatbot, error: chatbotError } = await supabase
    .from('chatbots')
    .select('id, organization_id, use_ai_indexing')
    .eq('id', trashed.chatbot_id)
    .single();
  if (chatbotError || !chatbot) return { ok: false, error: 'Corpus introuvable.', dbError: chatbotError ?? undefined };

  const cap = await checkDocumentCap(supabase, chatbot.organization_id);
  if (!cap.ok) return { ok: false, error: cap.error };

  const { error: insertError } = await supabase
    .from('documents')
    .insert({ ...doc, status: 'pending', error_message: null, chunk_count: null, indexed_at: null });
  if (insertError) return { ok: false, error: 'Le document n’a pas pu être restauré.', dbError: insertError };

  await supabase.from('document_trash').delete().eq('id', doc.id);
  logInfo('document.restored', { documentId: doc.id, chatbotId: doc.chatbot_id });

  const base = { documentId: doc.id, chatbotId: chatbot.id, organizationId: chatbot.organization_id, useAiIndexing: chatbot.use_ai_indexing };
  const reindex = async () => {
    if (isPage) {
      const result = await processUrlDocument(ingestClient, { ...base, url: doc.source_url ?? doc.filename });
      // La page relue a un nouvel instantané : l'ancien, gardé pendant la corbeille, ne sert plus.
      if (result.status === 'indexed' && doc.storage_path) {
        await ingestClient.storage.from('documents').remove([doc.storage_path]);
      }
      return result;
    }
    return processDocument(ingestClient, {
      ...base,
      storagePath: doc.storage_path as string,
      fileType: doc.file_type as SupportedFileType,
      filename: doc.filename,
    });
  };
  return { ok: true, reindex };
}

const TRASH_PURGE_BATCH = 100;

/** Supprime pour de bon des documents de la corbeille, originaux compris. */
export async function purgeTrashedDocuments(
  supabase: SupabaseClient<Database>,
  rows: { id: string; document: DocumentRow }[]
): Promise<{ purged: number }> {
  if (rows.length === 0) return { purged: 0 };
  const paths = rows.map((r) => r.document.storage_path).filter((p): p is string => !!p);
  if (paths.length > 0) {
    const { failed, error } = await removeStorageFiles(supabase, 'documents', paths);
    if (error) logError('document_trash.storage_remove_failed', { count: failed, error });
  }
  // Par lots de 100 : une liste d'identifiants dans une requête a une longueur limitée (audit du 2026-12-22).
  for (let i = 0; i < rows.length; i += TRASH_PURGE_BATCH) {
    const ids = rows.slice(i, i + TRASH_PURGE_BATCH).map((r) => r.id);
    const { error } = await supabase.from('document_trash').delete().in('id', ids);
    if (error) throw new Error(`Échec de la suppression de la corbeille : ${error.message}`);
  }
  return { purged: rows.length };
}

/** Purge quotidienne : documents à la corbeille depuis plus de TRASH_DAYS jours. */
export async function purgeExpiredDocumentTrash(admin: SupabaseClient<Database>): Promise<{ purged: number }> {
  const cutoff = new Date(Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin.from('document_trash').select('id, document').lt('deleted_at', cutoff).limit(500);
  if (error) throw new Error(`Échec de la lecture de la corbeille : ${error.message}`);
  const result = await purgeTrashedDocuments(admin, data ?? []);
  logInfo('document_trash.purged', result);
  return result;
}
