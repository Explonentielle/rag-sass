import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { deleteChatbotChunks, listIndexedChatbotIds } from '@/lib/rag/elasticsearch';
import { logInfo, logWarn } from '@/lib/logger';

// Nettoyage quotidien des restes d'un corpus supprimé (constat du 2026-12-22) :
// fichiers du bucket « documents » rangés sous un corpus qui n'existe plus
// (imports de catalogue, oubliés par la suppression jusqu'à ce jour) et
// segments de l'index dont la suppression aurait échoué (Elasticsearch
// injoignable à ce moment-là). Ne touche qu'aux identifiants de corpus absents
// de la base ; liste des corpus illisible ou vide : rien n'est supprimé.

const BUCKET = 'documents';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_LIMIT = 1000;
const REMOVE_BATCH = 100;

type Admin = SupabaseClient<Database>;

/** Identifiants de corpus inconnus de la base, parmi ceux trouvés ailleurs. */
export function orphanIds(found: string[], existing: Set<string>): string[] {
  return [...new Set(found.filter((id) => UUID.test(id) && !existing.has(id)))];
}

async function existingChatbotIds(admin: Admin): Promise<Set<string> | null> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from('chatbots').select('id').range(from, from + 999);
    if (error) return null;
    for (const row of data ?? []) ids.add(row.id);
    if (!data || data.length < 1000) break;
  }
  return ids.size > 0 ? ids : null;
}

/** Tous les fichiers sous un dossier du bucket, sous-dossiers compris. */
async function listFiles(admin: Admin, prefix: string): Promise<string[]> {
  const { data, error } = await admin.storage.from(BUCKET).list(prefix, { limit: LIST_LIMIT });
  if (error || !data) return [];
  const files: string[] = [];
  for (const entry of data) {
    const path = `${prefix}/${entry.name}`;
    // Un dossier n'a pas d'identifiant dans la liste du Storage.
    if (entry.id === null) files.push(...(await listFiles(admin, path)));
    else files.push(path);
  }
  return files;
}

export async function sweepOrphans(admin: Admin): Promise<{ storageFiles: number; indexedCorpora: number; skipped?: string }> {
  const existing = await existingChatbotIds(admin);
  if (!existing) {
    logWarn('maintenance.orphan_sweep_skipped', { reason: 'liste des corpus illisible ou vide' });
    return { storageFiles: 0, indexedCorpora: 0, skipped: 'corpus' };
  }

  let storageFiles = 0;
  const { data: orgFolders } = await admin.storage.from(BUCKET).list('', { limit: LIST_LIMIT });
  for (const org of (orgFolders ?? []).filter((e) => e.id === null && UUID.test(e.name))) {
    const { data: corpusFolders } = await admin.storage.from(BUCKET).list(org.name, { limit: LIST_LIMIT });
    const orphans = orphanIds((corpusFolders ?? []).filter((e) => e.id === null).map((e) => e.name), existing);
    for (const corpusId of orphans) {
      const files = await listFiles(admin, `${org.name}/${corpusId}`);
      for (let i = 0; i < files.length; i += REMOVE_BATCH) {
        const { error } = await admin.storage.from(BUCKET).remove(files.slice(i, i + REMOVE_BATCH));
        if (error) logWarn('maintenance.orphan_files_failed', { chatbotId: corpusId, error: error.message });
        else storageFiles += Math.min(REMOVE_BATCH, files.length - i);
      }
    }
  }

  let indexedCorpora = 0;
  try {
    for (const corpusId of orphanIds(await listIndexedChatbotIds(), existing)) {
      await deleteChatbotChunks(corpusId);
      indexedCorpora++;
    }
  } catch (err) {
    logWarn('maintenance.orphan_chunks_failed', { error: err instanceof Error ? err.message : String(err) });
  }

  logInfo('maintenance.orphan_sweep', { storageFiles, indexedCorpora });
  return { storageFiles, indexedCorpora };
}
