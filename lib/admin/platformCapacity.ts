import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { CHUNKS_INDEX, getEsClient } from '@/lib/rag/elasticsearch';
import { logWarn } from '@/lib/logger';

// Capacités de la plateforme pour l'administration (roadmap V2 P6.25) : ce qui a un plafond, chez Supabase et sur le
// VPS. Vercel ne publie pas d'API de consommation : la page renvoie vers sa page Usage.

// Plafonds du palier gratuit de Supabase au 2026-12 (à relever en passant à un palier payant : 8 Go et 100 Go en Pro).
export const SUPABASE_DB_LIMIT_BYTES = 500 * 1024 * 1024;
export const SUPABASE_STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024;
const ES_TIMEOUT_MS = 3_000;

export interface Gauge {
  used: number;
  limit: number;
}

export interface PlatformCapacity {
  database: Gauge | null;
  storage: (Gauge & { files: number }) | null;
  /** Disque du VPS, vu par Elasticsearch (ses données y sont rangées). */
  vpsDisk: Gauge | null;
  index: { bytes: number; passages: number } | null;
}

interface NodesFsStats {
  nodes?: Record<string, { fs?: { total?: { total_in_bytes?: number; available_in_bytes?: number } } }>;
}

/** Disque de la machine d'Elasticsearch : total et utilisé, additionnés sur ses nœuds (un seul aujourd'hui). */
export function diskFromNodeStats(stats: NodesFsStats): Gauge | null {
  let total = 0;
  let available = 0;
  for (const node of Object.values(stats.nodes ?? {})) {
    total += node.fs?.total?.total_in_bytes ?? 0;
    available += node.fs?.total?.available_in_bytes ?? 0;
  }
  return total > 0 ? { used: total - available, limit: total } : null;
}

export async function loadPlatformCapacity(admin: SupabaseClient<Database>): Promise<PlatformCapacity> {
  const es = getEsClient();
  const [supabaseResult, fsResult, indexResult] = await Promise.allSettled([
    admin.rpc('platform_capacity'),
    es.nodes.stats({ metric: 'fs' }, { requestTimeout: ES_TIMEOUT_MS, maxRetries: 0 }),
    es.indices.stats({ index: CHUNKS_INDEX, metric: ['store', 'docs'] }, { requestTimeout: ES_TIMEOUT_MS, maxRetries: 0 }),
  ]);

  let database: Gauge | null = null;
  let storage: PlatformCapacity['storage'] = null;
  if (supabaseResult.status === 'fulfilled' && !supabaseResult.value.error) {
    const row = (supabaseResult.value.data ?? [])[0];
    if (row) {
      database = { used: Number(row.database_bytes), limit: SUPABASE_DB_LIMIT_BYTES };
      storage = { used: Number(row.storage_bytes), limit: SUPABASE_STORAGE_LIMIT_BYTES, files: Number(row.storage_files) };
    }
  } else {
    const reason = supabaseResult.status === 'rejected' ? String(supabaseResult.reason) : supabaseResult.value.error?.message;
    logWarn('admin_capacity.supabase_failed', { error: reason });
  }

  const vpsDisk = fsResult.status === 'fulfilled' ? diskFromNodeStats(fsResult.value as NodesFsStats) : null;
  if (fsResult.status === 'rejected') logWarn('admin_capacity.es_fs_failed', { error: String(fsResult.reason) });

  let index: PlatformCapacity['index'] = null;
  if (indexResult.status === 'fulfilled') {
    const all = indexResult.value._all;
    index = { bytes: all?.primaries?.store?.size_in_bytes ?? 0, passages: all?.primaries?.docs?.count ?? 0 };
  } else {
    logWarn('admin_capacity.es_index_failed', { error: String(indexResult.reason) });
  }

  return { database, storage, vpsDisk, index };
}
