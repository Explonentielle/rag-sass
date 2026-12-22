import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ImportJobRow } from '@/types/database';
import { logInfo, logWarn } from '@/lib/logger';

// Fichier d'un import de catalogue (audit du 2026-12-22, migration 0068) : il
// comptait dans l'espace de stockage du client, une copie par réimport, sans
// jamais être supprimé. Retiré dès la fin de l'import par le travailleur ;
// la purge quotidienne rattrape les imports annulés et les imports abandonnés
// (fichier jamais envoyé, champs jamais confirmés).

type Admin = SupabaseClient<Database>;

/** Délai avant qu'un import qui attend un fichier ou une confirmation soit tenu pour abandonné. */
export const ABANDONED_IMPORT_DAYS = 7;
const PURGE_LIMIT = 200;
const BATCH = 100;

/** Supprime le fichier d'un import terminé ; vrai si c'est fait (l'appelant note file_removed_at), journalisé sinon. */
export async function removeImportFile(admin: Admin, job: Pick<ImportJobRow, 'id' | 'storage_path' | 'file_removed_at'>): Promise<boolean> {
  if (!job.storage_path || job.file_removed_at) return false;
  try {
    const { error } = await admin.storage.from('documents').remove([job.storage_path]);
    if (!error) return true;
    logWarn('catalog_import.file_remove_failed', { jobId: job.id, error: error.message });
  } catch (err) {
    logWarn('catalog_import.file_remove_failed', { jobId: job.id, error: err instanceof Error ? err.message : String(err) });
  }
  return false;
}

/** Purge quotidienne des fichiers d'imports finis, annulés ou abandonnés ; 200 par nuit au plus. */
export async function purgeImportFiles(admin: Admin, now: Date = new Date()): Promise<{ removed: number; abandoned: number }> {
  const abandonedBefore = new Date(now.getTime() - ABANDONED_IMPORT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from('import_jobs')
    .select('id, status, storage_path, created_at')
    .is('file_removed_at', null)
    .neq('storage_path', '')
    .or(`status.in.(done,error,cancelled),and(status.in.(awaiting_upload,awaiting_confirmation),created_at.lt.${abandonedBefore})`)
    .order('created_at', { ascending: true })
    .limit(PURGE_LIMIT);
  if (error) throw new Error(`Lecture des imports : ${error.message}`);
  const jobs = data ?? [];
  if (jobs.length === 0) return { removed: 0, abandoned: 0 };

  const abandoned = jobs.filter((j) => j.status === 'awaiting_upload' || j.status === 'awaiting_confirmation').map((j) => j.id);
  for (let i = 0; i < abandoned.length; i += BATCH) {
    await admin
      .from('import_jobs')
      .update({ status: 'cancelled', error_message: `Import abandonné : rien n’a été fait depuis ${ABANDONED_IMPORT_DAYS} jours.`, finished_at: now.toISOString() })
      .in('id', abandoned.slice(i, i + BATCH));
  }

  let removed = 0;
  for (let i = 0; i < jobs.length; i += BATCH) {
    const batch = jobs.slice(i, i + BATCH);
    const { error: removeError } = await admin.storage.from('documents').remove(batch.map((j) => j.storage_path));
    if (removeError) {
      logWarn('catalog_import.files_purge_failed', { count: batch.length, error: removeError.message });
      continue;
    }
    await admin.from('import_jobs').update({ file_removed_at: now.toISOString() }).in('id', batch.map((j) => j.id));
    removed += batch.length;
  }
  logInfo('catalog_import.files_purged', { removed, abandoned: abandoned.length });
  return { removed, abandoned: abandoned.length };
}
