import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, OrgPlan } from '@/types/database';
import { PLAN_LABELS, PLAN_STORAGE_LIMITS } from '@/lib/billing/plans';
import { formatBytes } from '@/lib/billing/credits';
import { logWarn } from '@/lib/logger';

// Espace de stockage des originaux (docs/roadmap.md item 100), calculé en
// base (migration 0068) : la liste de tous les fichiers d'une organisation
// (org_original_sizes, migration 0048) était tronquée à 1 000 lignes par l'API.

const SIZES_BATCH = 500;

/** Taille des fichiers demandés, par chemin dans le bucket ; un chemin absent n'existe pas. Vide en cas d'erreur de lecture. */
export async function getOriginalSizes(supabase: SupabaseClient<Database>, paths: string[]): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  for (let i = 0; i < paths.length; i += SIZES_BATCH) {
    const { data, error } = await supabase.rpc('storage_object_sizes', { p_paths: paths.slice(i, i + SIZES_BATCH) });
    if (error) {
      logWarn('storage_usage.read_failed', { count: paths.length, error: error.message });
      return new Map();
    }
    for (const row of data ?? []) sizes.set(row.path, Number(row.size_bytes) || 0);
  }
  return sizes;
}

/** Espace utilisé par tous les fichiers de l'organisation, en octets ; 0 en cas d'erreur de lecture. */
export async function getStorageUsedBytes(supabase: SupabaseClient<Database>, organizationId: string): Promise<number> {
  const { data, error } = await supabase.rpc('org_storage_bytes', { p_organization_id: organizationId });
  if (error) {
    logWarn('storage_usage.read_failed', { organizationId, error: error.message });
    return 0;
  }
  return Number(data) || 0;
}

export function totalBytes(sizes: Map<string, number>): number {
  let total = 0;
  for (const size of sizes.values()) total += size;
  return total;
}

/** Message de refus si `adding` octets de plus dépassent l'espace du palier, sinon null. */
export function storageCapError(plan: OrgPlan, usedBytes: number, adding: number): string | null {
  const limit = PLAN_STORAGE_LIMITS[plan];
  if (limit === null || usedBytes + adding <= limit) return null;
  return `Espace de stockage plein : le palier ${PLAN_LABELS[plan]} inclut ${formatBytes(limit)} de documents (${formatBytes(usedBytes)} utilisés). Supprimez des documents inutiles ou passez au palier supérieur.`;
}

/**
 * Vérifie qu'un nouvel original de `adding` octets tient dans l'espace du
 * palier. Comme checkDocumentCap : en cas d'erreur de lecture, laisse passer
 * plutôt que de bloquer un ajout légitime.
 */
export async function checkStorageCap(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  adding: number
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: org } = await supabase.from('organizations').select('plan').eq('id', organizationId).single();
  if (!org) return { ok: true };
  const plan: OrgPlan = org.plan;
  if (PLAN_STORAGE_LIMITS[plan] === null) return { ok: true };
  const used = await getStorageUsedBytes(supabase, organizationId);
  const error = storageCapError(plan, used, adding);
  return error ? { ok: false, error } : { ok: true };
}
