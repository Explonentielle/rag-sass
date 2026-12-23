import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingTableError } from '@/lib/catalog/loadCatalogTemplates';
import { logInfo, logWarn } from '@/lib/logger';
import type { Database } from '@/types/database';

export const HEARTBEAT_INTERVAL_MS = 60_000;
export const WORKER_HEARTBEAT_NAME = 'import-worker';
/** Écrit une fois par sauvegarde quotidienne réussie (scripts/backup.mts, roadmap V2 P6.17). */
export const BACKUP_HEARTBEAT_NAME = 'backup';

/**
 * Battement de cœur d'un service du VPS (roadmap V2 P6.16) : un horodatage dans service_heartbeats, lu par
 * /api/health. Ne lève jamais : un échec (table absente avant la migration 0072, base injoignable) est journalisé
 * une seule fois jusqu'au prochain battement réussi.
 */
export function createHeartbeat(admin: SupabaseClient<Database>, name: string): () => Promise<void> {
  let failing = false;
  return async () => {
    let code: string | null = null;
    let failed = false;
    try {
      const { error } = await admin.from('service_heartbeats').upsert({ name, seen_at: new Date().toISOString() });
      if (error) {
        failed = true;
        code = error.code ?? null;
      }
    } catch {
      failed = true;
    }
    if (failed) {
      if (!failing) logWarn('heartbeat.write_failed', { name, code, missingTable: isMissingTableError({ code }) });
      failing = true;
      return;
    }
    if (failing) logInfo('heartbeat.write_restored', { name });
    failing = false;
  };
}

/** Écrit un battement tout de suite puis à intervalle régulier ; renvoie de quoi l'arrêter. */
export function startHeartbeat(admin: SupabaseClient<Database>, name: string, intervalMs = HEARTBEAT_INTERVAL_MS): () => void {
  const beat = createHeartbeat(admin, name);
  void beat();
  const timer = setInterval(() => void beat(), intervalMs);
  // Ne retient pas le processus : l'arrêt propre du travailleur (SIGTERM) reste immédiat.
  timer.unref();
  return () => clearInterval(timer);
}
