import type { CatalogSourceRow, ImportJobRow } from '@/types/database';

// Textes de la mise à jour automatique d'un catalogue (roadmap V2 P3.26),
// partagés par l'écran Catalogue (composant client) et le serveur MCP : aucun
// import serveur ici.

/** Échecs consécutifs avant la mise en pause de la mise à jour automatique. */
export const SYNC_FAILURES_BEFORE_PAUSE = 3;

export type CatalogSyncState = 'off' | 'daily' | 'paused';

export type LastSyncJob = Pick<
  ImportJobRow,
  'status' | 'created_at' | 'finished_at' | 'created_count' | 'updated_count' | 'removed_count' | 'error_message'
>;

export function catalogSyncState(source: Pick<CatalogSourceRow, 'sync_frequency' | 'paused_at'>): CatalogSyncState {
  if (source.sync_frequency === 'off') return 'off';
  return source.paused_at ? 'paused' : 'daily';
}

export function formatSyncDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Date et résultat de la dernière mise à jour automatique. */
export function describeLastSync(job: LastSyncJob | null): string {
  if (!job) return 'aucune pour l’instant.';
  const date = formatSyncDate(job.finished_at ?? job.created_at);
  switch (job.status) {
    case 'done':
      return `${date}, ${job.created_count} ajoutés, ${job.updated_count} modifiés, ${job.removed_count ?? 0} retirés.`;
    case 'error':
      return `${date}, échec. ${job.error_message ?? ''}`.trim();
    case 'cancelled':
      return `${date}, annulée.`;
    default:
      return `${date}, en cours.`;
  }
}

/** Une ligne pour le serveur MCP (get_settings), sans l'adresse du flux. */
export function describeCatalogSync(
  source: Pick<CatalogSourceRow, 'sync_frequency' | 'paused_at'> | null,
  job: LastSyncJob | null
): string {
  if (!source) return 'aucun catalogue importé par adresse (seul un flux importé par son adresse peut être relu automatiquement)';
  const state = catalogSyncState(source);
  if (state === 'off') return 'désactivée';
  const prefix = state === 'paused' ? `en pause après ${SYNC_FAILURES_BEFORE_PAUSE} échecs (se relance dans l’écran Catalogue)` : 'tous les jours';
  return `${prefix} ; dernière : ${describeLastSync(job)}`;
}
