import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ImportJobRow } from '@/types/database';
import { loadCatalogFields, type CatalogField } from '@/lib/catalog/catalogFields';
import { refreshCorpusFacets } from '@/lib/rag/refreshFacets';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Recalcul des critères après un changement des champs du catalogue (audit du
// 2026-12-22, migration 0068) : fait tout de suite pour un corpus moyen, confié
// au travailleur du VPS au-delà de FACETS_SYNC_MAX documents, car une requête
// est coupée à 5 minutes et des dizaines de milliers de fiches n'y tiennent pas.
// Suivi comme un import (import_jobs, kind « facets »), sans fichier.

type Admin = SupabaseClient<Database>;

export const FACETS_SYNC_MAX = 5000;
export const FACETS_JOB_FILENAME = 'Recalcul des critères';

export type FacetsRefresh = { queued: false; documents: number; withCriteria: number } | { queued: true; documents: number };

/** Recalcule tout de suite, ou met le recalcul en file pour le travailleur si le corpus est gros. */
export async function refreshOrQueueFacets(
  admin: Admin,
  scope: { organizationId: string; chatbotId: string },
  fields: CatalogField[],
  createdBy: string | null = null
): Promise<FacetsRefresh> {
  const { count } = await admin.from('documents').select('id', { count: 'exact', head: true }).eq('chatbot_id', scope.chatbotId);
  const documents = count ?? 0;
  if (documents <= FACETS_SYNC_MAX) return { queued: false, ...(await refreshCorpusFacets(scope, fields)) };

  const { error } = await admin.from('import_jobs').insert({
    organization_id: scope.organizationId,
    chatbot_id: scope.chatbotId,
    kind: 'facets',
    status: 'queued',
    filename: FACETS_JOB_FILENAME,
    file_format: 'csv',
    storage_path: '',
    total: documents,
    created_by: createdBy,
    file_removed_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Recalcul des critères non programmé : ${error.message}`);
  logInfo('catalog_fields.refresh_queued', { chatbotId: scope.chatbotId, documents });
  return { queued: true, documents };
}

/** Phrase de compte rendu d'un recalcul, pour l'application et MCP. */
export function describeFacetsRefresh(result: FacetsRefresh): string {
  return result.queued
    ? `Critères de ${result.documents.toLocaleString('fr-FR')} documents en cours de recalcul en arrière-plan (suivi dans les imports du catalogue) : le corpus les utilise au fur et à mesure.`
    : `Critères recalculés sur ${result.documents} document(s), dont ${result.withCriteria} avec des critères.`;
}

/** Tâche du travailleur : recalcule les critères du corpus avec ses champs actuels, avancement à chaque page. */
export async function runFacetsJob(admin: Admin, job: ImportJobRow): Promise<void> {
  const logCtx = { jobId: job.id, chatbotId: job.chatbot_id };
  const now = () => new Date().toISOString();
  try {
    const fields = (await loadCatalogFields(admin, job.chatbot_id)) ?? [];
    const result = await refreshCorpusFacets({ organizationId: job.organization_id, chatbotId: job.chatbot_id }, fields, async (documents) => {
      await admin.from('import_jobs').update({ processed: documents, heartbeat_at: now() }).eq('id', job.id);
    });
    await admin
      .from('import_jobs')
      .update({ status: 'done', processed: result.documents, total: result.documents, updated_count: result.withCriteria, finished_at: now(), heartbeat_at: now() })
      .eq('id', job.id);
    logInfo('catalog_fields.refresh_done', { ...logCtx, ...result });
  } catch (err) {
    const { message } = reportError('catalog_fields.refresh_failed', err, logCtx);
    await admin.from('import_jobs').update({ status: 'error', error_message: message, finished_at: now() }).eq('id', job.id);
  }
}
