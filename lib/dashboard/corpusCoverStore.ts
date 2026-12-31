import type { SupabaseClient } from '@supabase/supabase-js';
import { getLogoPublicUrl, removeChatbotLogos } from '@/lib/chat/chatbotLogo';
import { coverUrl, ownCoverPath } from '@/lib/dashboard/corpusCover';
import { logError } from '@/lib/logger';
import type { Database } from '@/types/database';

type Client = SupabaseClient<Database>;

/** Lue à part : avant la migration 0084, ou en cas d'échec, les corpus restent affichés et supprimables, sans photo. */
async function readCovers(client: Client, ids: string[]): Promise<{ id: string; cover: string | null }[]> {
  if (ids.length === 0) return [];
  try {
    const { data } = await client.from('chatbots').select('id, cover').in('id', ids);
    return data ?? [];
  } catch (err) {
    logError('corpus_cover.read_failed', { count: ids.length, error: err instanceof Error ? err.message : String(err) });
    return [];
  }
}

/** Adresse de la photo de chaque corpus qui en a une. */
export async function loadCoverUrls(client: Client, ids: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const row of await readCovers(client, ids)) {
    const url = coverUrl(row.id, row.cover, (path) => getLogoPublicUrl(client, path));
    if (url) urls.set(row.id, url);
  }
  return urls;
}

/** Chemins des photos envoyées, à lire avant de supprimer les corpus. */
export async function listCoverFiles(client: Client, ids: string[]): Promise<string[]> {
  return (await readCovers(client, ids)).map((r) => ownCoverPath(r.id, r.cover)).filter((p): p is string => !!p);
}

/** Supprime le fichier d'une photo remplacée ou retirée ; sans effet pour une photo de la galerie. */
export async function removeCoverFile(admin: Client, corpusId: string, cover: string | null): Promise<void> {
  await removeChatbotLogos(admin, [ownCoverPath(corpusId, cover)]);
}
