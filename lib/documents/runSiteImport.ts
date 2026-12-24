import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, SiteImportRow } from '@/types/database';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import { deleteDocumentChunks } from '@/lib/rag/elasticsearch';
import { processUrlDocument } from '@/lib/rag/ingest';
import { logError, logInfo } from '@/lib/logger';

/** Pages lues en même temps : assez pour avancer, sans surcharger le site du client. */
const SITE_IMPORT_CONCURRENCY = 3;

/** Ajoute et indexe une page. Après une reprise, le document déjà créé par cet import est réutilisé. */
async function importPage(admin: SupabaseClient<Database>, job: SiteImportRow, url: string, useAiIndexing: boolean): Promise<boolean> {
  try {
    const { data: existing, error: lookupError } = await admin
      .from('documents')
      .select('id, status')
      .eq('chatbot_id', job.chatbot_id)
      .eq('source_url', url)
      .gte('uploaded_at', job.created_at)
      .limit(1);
    if (lookupError) throw new Error(lookupError.message);
    let documentId = existing?.[0]?.id;
    if (documentId) {
      if (existing![0].status === 'indexed') return true;
      if (existing![0].status === 'error') return false;
      // Interrompue en pleine indexation : on repart sans les segments déjà écrits.
      await deleteDocumentChunks(documentId);
    } else {
      const { data: document, error } = await admin
        .from('documents')
        .insert({
          chatbot_id: job.chatbot_id,
          filename: url,
          file_type: 'url',
          source_url: url,
          status: 'pending',
          ...(job.api_key_id ? { source_provider: 'mcp' as const, api_key_id: job.api_key_id } : {}),
        })
        .select('id')
        .single();
      if (error || !document) throw new Error(error?.message ?? 'insert sans résultat');
      documentId = document.id;
    }
    const result = await processUrlDocument(admin, {
      documentId,
      chatbotId: job.chatbot_id,
      organizationId: job.organization_id,
      url,
      useAiIndexing,
    });
    return result.status === 'indexed';
  } catch (err) {
    logError('site_import.page_failed', { siteImportId: job.id, error: err instanceof Error ? err.message : String(err) });
    return false;
  }
}

/** Traite un import pris dans la file, à partir de la première page non comptée. Ne lève jamais. */
export async function runSiteImport(admin: SupabaseClient<Database>, job: SiteImportRow): Promise<void> {
  const logCtx = { siteImportId: job.id, organizationId: job.organization_id, chatbotId: job.chatbot_id };
  let { processed, added_count: added, failed_count: failed } = job;

  // Écrit seulement tant que l'import est en cours : « false » veut dire arrêté par le client, ou corpus supprimé.
  const save = async (extra: Partial<SiteImportRow> = {}): Promise<boolean> => {
    const { data, error } = await admin
      .from('site_imports')
      .update({ processed, added_count: added, failed_count: failed, heartbeat_at: new Date().toISOString(), ...extra })
      .eq('id', job.id)
      .eq('status', 'running')
      .select('id');
    if (error) throw new Error(error.message);
    return (data ?? []).length > 0;
  };

  try {
    // Un outil IA passe toujours par l'indexation standard (item 105) ; depuis l'écran, le réglage du corpus.
    let useAiIndexing = false;
    if (!job.api_key_id) {
      const { data: chatbot } = await admin.from('chatbots').select('use_ai_indexing').eq('id', job.chatbot_id).maybeSingle();
      useAiIndexing = chatbot?.use_ai_indexing ?? false;
    }

    while (processed < job.urls.length) {
      const wave = job.urls.slice(processed, processed + SITE_IMPORT_CONCURRENCY);
      const cap = await checkDocumentCap(admin, job.organization_id, wave.length);
      if (!cap.ok) {
        await save({ status: 'error', error_message: cap.error, finished_at: new Date().toISOString() });
        return;
      }
      const results = await Promise.all(wave.map((url) => importPage(admin, job, url, useAiIndexing)));
      processed += wave.length;
      added += results.filter(Boolean).length;
      failed += results.filter((ok) => !ok).length;
      if (!(await save())) {
        logInfo('site_import.stopped', { ...logCtx, processed });
        return;
      }
    }
    await save({ status: 'done', finished_at: new Date().toISOString() });
    logInfo('site_import.done', { ...logCtx, added, failed });
  } catch (err) {
    // Base injoignable : l'import reste « en cours » et sera repris au bout de 10 minutes sans signe de vie.
    logError('site_import.interrupted', { ...logCtx, processed, error: err instanceof Error ? err.message : String(err) });
  }
}
