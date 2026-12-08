import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConnectionProvider, Database, DocumentSourceProvider } from '@/types/database';
import { getAccessToken } from '@/lib/connectors/connections';
import { fetchContent, getModifiedTime, SOURCE_CONNECTION, SourceItemGoneError } from '@/lib/connectors/connectorSources';
import { extractText } from '@/lib/rag/extract';
import { reindexDocumentFromText } from '@/lib/rag/ingest';
import { logError, logInfo, logWarn } from '@/lib/logger';

// Mise à jour des documents importés depuis un compte connecté (docs/roadmap.md
// item 80 : Google Drive, OneDrive, Dropbox, Notion), appelée par le cron
// quotidien d'actualisation des sources. Un élément modifié est relu et
// ré-indexé ; un élément supprimé ou plus partagé est signalé sur le document,
// qui garde son dernier contenu.

const MAX_DOCUMENTS_PER_RUN = 40;
type ImportedSource = Exclude<DocumentSourceProvider, 'generated' | 'mcp' | 'catalog'>;
const SOURCES = Object.keys(SOURCE_CONNECTION) as ImportedSource[];

interface SourceDocumentRow {
  id: string;
  storage_path: string | null;
  source_provider: ImportedSource;
  external_id: string | null;
  external_modified_at: string | null;
  chatbots: { id: string; organization_id: string; use_ai_indexing: boolean };
}

export async function refreshConnectorDocuments(
  admin: SupabaseClient<Database>,
  deadline: number
): Promise<{ updated: number; unchanged: number; failed: number }> {
  const results = { updated: 0, unchanged: 0, failed: 0 };

  const { data, error } = await admin
    .from('documents')
    .select('id, storage_path, source_provider, external_id, external_modified_at, chatbots!inner(id, organization_id, use_ai_indexing)')
    .in('source_provider', SOURCES)
    .in('status', ['indexed', 'error'])
    .order('last_checked_at', { ascending: true, nullsFirst: true })
    .limit(MAX_DOCUMENTS_PER_RUN)
    .returns<SourceDocumentRow[]>();
  if (error) {
    logWarn('connector_refresh.query_failed', { error: error.message });
    return results;
  }

  // Un jeton par organisation et par fournisseur, null si la connexion a disparu.
  const tokens = new Map<string, string | null>();
  async function tokenFor(orgId: string, provider: ConnectionProvider): Promise<string | null> {
    const key = `${orgId}:${provider}`;
    if (!tokens.has(key)) {
      try {
        tokens.set(key, await getAccessToken(admin, orgId, provider, 'files_read'));
      } catch (err) {
        tokens.set(key, null);
        logWarn('connector_refresh.no_token', { orgId, provider, error: err instanceof Error ? err.message : String(err) });
      }
    }
    return tokens.get(key) ?? null;
  }

  for (const doc of data ?? []) {
    if (Date.now() > deadline || !doc.external_id) break;
    const orgId = doc.chatbots.organization_id;
    const checkedAt = new Date().toISOString();
    const token = await tokenFor(orgId, SOURCE_CONNECTION[doc.source_provider]);
    if (!token) {
      // Compte déconnecté : le document garde son contenu, on réessaiera.
      await admin.from('documents').update({ last_checked_at: checkedAt }).eq('id', doc.id);
      results.failed += 1;
      continue;
    }

    try {
      const modifiedTime = await getModifiedTime(doc.source_provider, token, doc.external_id);
      const changed =
        !doc.external_modified_at || new Date(modifiedTime).getTime() > new Date(doc.external_modified_at).getTime();
      if (!changed) {
        await admin.from('documents').update({ last_checked_at: checkedAt }).eq('id', doc.id);
        results.unchanged += 1;
        continue;
      }

      const content = await fetchContent(doc.source_provider, token, doc.external_id);
      if (doc.storage_path) {
        await admin.storage.from('documents').upload(doc.storage_path, content.buffer, { upsert: true });
      }
      const text = await extractText(content.buffer, content.fileType, content.filename);
      const outcome = await reindexDocumentFromText(admin, {
        documentId: doc.id,
        chatbotId: doc.chatbots.id,
        organizationId: orgId,
        filename: content.filename,
        text,
        useAiIndexing: doc.chatbots.use_ai_indexing,
      });
      await admin
        .from('documents')
        .update({ filename: content.filename, external_modified_at: content.modifiedTime, last_checked_at: checkedAt })
        .eq('id', doc.id);
      if (outcome.status === 'indexed') results.updated += 1;
      else results.failed += 1;
    } catch (err) {
      results.failed += 1;
      if (err instanceof SourceItemGoneError) {
        await admin
          .from('documents')
          .update({
            status: 'error',
            error_message:
              "L'original a été supprimé ou n'est plus accessible : le dernier contenu est conservé mais n'est plus mis à jour.",
            last_checked_at: checkedAt,
          })
          .eq('id', doc.id);
      } else {
        await admin.from('documents').update({ last_checked_at: checkedAt }).eq('id', doc.id);
        logError('connector_refresh.document_failed', {
          documentId: doc.id,
          source: doc.source_provider,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  logInfo('connector_refresh.done', results);
  return results;
}
