import type { SupabaseClient } from '@supabase/supabase-js';

// Le Storage refuse tout l'appel au-delà de 1 000 chemins (MAX_OBJECTS_PER_REQUEST de supabase/storage) : rien n'est supprimé.
export const STORAGE_REMOVE_LIMIT = 1000;

/** Supprime des fichiers d'un bucket par lots ; un lot en échec n'arrête pas les suivants. */
export async function removeStorageFiles(
  client: Pick<SupabaseClient, 'storage'>,
  bucket: string,
  paths: string[]
): Promise<{ failed: number; error: string | null }> {
  let failed = 0;
  let firstError: string | null = null;
  for (let i = 0; i < paths.length; i += STORAGE_REMOVE_LIMIT) {
    const batch = paths.slice(i, i + STORAGE_REMOVE_LIMIT);
    const { error } = await client.storage.from(bucket).remove(batch);
    if (error) {
      failed += batch.length;
      firstError ??= error.message;
    }
  }
  return { failed, error: firstError };
}
