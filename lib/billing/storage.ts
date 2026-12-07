import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, OrgPlan } from '@/types/database';
import { PLAN_LABELS, PLAN_STORAGE_LIMITS } from '@/lib/billing/plans';
import { formatBytes } from '@/lib/billing/credits';
import { logWarn } from '@/lib/logger';

// Espace de stockage des originaux (docs/roadmap.md item 100), lu dans
// Storage par la fonction SQL org_original_sizes (migration 0048).

/** Taille de chaque original de l'organisation, par chemin dans le bucket. Vide en cas d'erreur de lecture. */
export async function getOriginalSizes(
  supabase: SupabaseClient<Database>,
  organizationId: string
): Promise<Map<string, number>> {
  const { data, error } = await supabase.rpc('org_original_sizes', { p_organization_id: organizationId });
  if (error) {
    logWarn('storage_usage.read_failed', { organizationId, error: error.message });
    return new Map();
  }
  const rows: { path: string; size_bytes: number }[] = data ?? [];
  return new Map(rows.map((row) => [row.path, Number(row.size_bytes) || 0]));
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
  const used = totalBytes(await getOriginalSizes(supabase, organizationId));
  const error = storageCapError(plan, used, adding);
  return error ? { ok: false, error } : { ok: true };
}
