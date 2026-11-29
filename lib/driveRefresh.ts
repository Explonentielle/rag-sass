import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getGoogleAccessToken } from '@/lib/googleOAuth';
import { DriveFileGoneError, downloadDriveFile, getDriveFile, planDriveFetch } from '@/lib/googleDrive';
import { extractText } from '@/lib/extract';
import { reindexDocumentFromText } from '@/lib/ingest';
import { logError, logInfo, logWarn } from '@/lib/logger';

// Mise à jour des documents importés depuis Google Drive (docs/roadmap.md
// item 80), appelée par le cron quotidien d'actualisation des sources : un
// fichier modifié dans Drive est relu et ré-indexé, un fichier supprimé ou
// plus partagé est signalé sur le document.

const MAX_DRIVE_DOCUMENTS_PER_RUN = 30;

interface DriveDocumentRow {
  id: string;
  filename: string;
  storage_path: string | null;
  external_id: string | null;
  external_modified_at: string | null;
  chatbots: { id: string; organization_id: string; use_ai_indexing: boolean };
}

export async function refreshDriveDocuments(
  admin: SupabaseClient<Database>,
  deadline: number
): Promise<{ updated: number; unchanged: number; failed: number }> {
  const results = { updated: 0, unchanged: 0, failed: 0 };

  const { data, error } = await admin
    .from('documents')
    .select('id, filename, storage_path, external_id, external_modified_at, chatbots!inner(id, organization_id, use_ai_indexing)')
    .eq('source_provider', 'google_drive')
    .in('status', ['indexed', 'error'])
    .order('last_checked_at', { ascending: true, nullsFirst: true })
    .limit(MAX_DRIVE_DOCUMENTS_PER_RUN)
    .returns<DriveDocumentRow[]>();
  if (error) {
    logWarn('drive_refresh.query_failed', { error: error.message });
    return results;
  }

  const tokens = new Map<string, string | null>();
  for (const doc of data ?? []) {
    if (Date.now() > deadline || !doc.external_id) break;
    const orgId = doc.chatbots.organization_id;
    const checkedAt = new Date().toISOString();

    if (!tokens.has(orgId)) {
      try {
        tokens.set(orgId, await getGoogleAccessToken(admin, orgId));
      } catch (err) {
        tokens.set(orgId, null);
        logWarn('drive_refresh.no_token', { orgId, error: err instanceof Error ? err.message : String(err) });
      }
    }
    const accessToken = tokens.get(orgId);
    if (!accessToken) {
      // Compte déconnecté ou autorisation retirée : le document garde son
      // dernier contenu, on réessaiera au prochain passage.
      await admin.from('documents').update({ last_checked_at: checkedAt }).eq('id', doc.id);
      results.failed += 1;
      continue;
    }

    try {
      const file = await getDriveFile(accessToken, doc.external_id);
      const changed =
        !doc.external_modified_at || new Date(file.modifiedTime).getTime() > new Date(doc.external_modified_at).getTime();
      if (file.trashed) throw new DriveFileGoneError('trashed');
      if (!changed) {
        await admin.from('documents').update({ last_checked_at: checkedAt }).eq('id', doc.id);
        results.unchanged += 1;
        continue;
      }

      const plan = planDriveFetch(file);
      if (plan.kind === 'unsupported') throw new Error(`unsupported: ${plan.reason}`);
      const buffer = await downloadDriveFile(accessToken, file, plan);
      if (doc.storage_path) {
        await admin.storage.from('documents').upload(doc.storage_path, buffer, { upsert: true });
      }
      const text = await extractText(buffer, plan.fileType, plan.filename);
      const outcome = await reindexDocumentFromText(admin, {
        documentId: doc.id,
        chatbotId: doc.chatbots.id,
        organizationId: orgId,
        filename: plan.filename,
        text,
        useAiIndexing: doc.chatbots.use_ai_indexing,
      });
      await admin
        .from('documents')
        .update({ filename: plan.filename, external_modified_at: file.modifiedTime, last_checked_at: checkedAt })
        .eq('id', doc.id);
      if (outcome.status === 'indexed') results.updated += 1;
      else results.failed += 1;
    } catch (err) {
      results.failed += 1;
      if (err instanceof DriveFileGoneError) {
        await admin
          .from('documents')
          .update({
            status: 'error',
            error_message:
              "Ce fichier a été supprimé de Google Drive ou n'est plus accessible : son dernier contenu est conservé mais n'est plus mis à jour.",
            last_checked_at: checkedAt,
          })
          .eq('id', doc.id);
      } else {
        await admin.from('documents').update({ last_checked_at: checkedAt }).eq('id', doc.id);
        logError('drive_refresh.document_failed', {
          documentId: doc.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  logInfo('drive_refresh.done', results);
  return results;
}
