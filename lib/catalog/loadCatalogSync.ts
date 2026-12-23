import type { SupabaseClient } from '@supabase/supabase-js';
import { logError } from '@/lib/logger';
import { isMissingTableError } from '@/lib/catalog/loadCatalogTemplates';
import type { LastSyncJob } from '@/lib/catalog/catalogSyncText';
import type { CatalogSyncFrequency, Database } from '@/types/database';

export interface LoadedCatalogSync {
  source: { host: string; frequency: CatalogSyncFrequency; paused: boolean } | null;
  lastSync: LastSyncJob | null;
  lastImportFromFile: boolean;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'adresse enregistrée';
  }
}

/** Mise à jour automatique du catalogue d'un corpus (roadmap V2 P3.26), lue avec la session ; null si indisponible (migration 0071 absente). */
export async function loadCatalogSync(client: SupabaseClient<Database>, chatbotId: string): Promise<LoadedCatalogSync | null> {
  try {
    const { data: source, error } = await client
      .from('catalog_sources')
      .select('url, sync_frequency, paused_at, last_sync_job_id')
      .eq('chatbot_id', chatbotId)
      .maybeSingle();
    if (error) {
      if (!isMissingTableError(error)) logError('catalog_sync.load_failed', { chatbotId, code: error.code });
      return null;
    }
    if (!source) return { source: null, lastSync: null, lastImportFromFile: false };

    const [lastSync, lastDone] = await Promise.all([
      source.last_sync_job_id
        ? client
            .from('import_jobs')
            .select('status, created_at, finished_at, created_count, updated_count, removed_count, error_message')
            .eq('id', source.last_sync_job_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      client
        .from('import_jobs')
        .select('source_url')
        .eq('chatbot_id', chatbotId)
        .eq('kind', 'catalog')
        .eq('status', 'done')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      source: { host: hostOf(source.url), frequency: source.sync_frequency, paused: !!source.paused_at },
      lastSync: lastSync.data ?? null,
      lastImportFromFile: !!lastDone.data && !lastDone.data.source_url,
    };
  } catch (err) {
    logError('catalog_sync.load_failed', { chatbotId, error: err instanceof Error ? err.name : 'unknown' });
    return null;
  }
}
