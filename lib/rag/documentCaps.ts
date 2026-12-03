import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, OrgPlan } from '@/types/database';
import { PLAN_DOCUMENT_LIMITS, PLAN_LABELS } from '@/lib/billing/plans';
import { logWarn } from '@/lib/logger';

/**
 * Vérifie qu'une organisation peut ajouter `adding` documents sans dépasser
 * le plafond de son palier (lib/billing/plans.ts PLAN_DOCUMENT_LIMITS). En cas
 * d'erreur de lecture, laisse passer plutôt que de bloquer un ajout légitime.
 */
export async function checkDocumentCap(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  adding = 1
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: org } = await supabase.from('organizations').select('plan').eq('id', organizationId).single();
  if (!org) return { ok: true };
  const plan: OrgPlan = org.plan;
  const limit = PLAN_DOCUMENT_LIMITS[plan];
  if (limit === null) return { ok: true };

  const { count, error } = await supabase
    .from('documents')
    .select('id, chatbots!inner(organization_id)', { count: 'exact', head: true })
    .eq('chatbots.organization_id', organizationId);
  if (error) {
    logWarn('document_cap.count_failed', { organizationId, error: error.message });
    return { ok: true };
  }
  if ((count ?? 0) + adding > limit) {
    return {
      ok: false,
      error: `Le palier ${PLAN_LABELS[plan]} permet ${limit} documents au total (${count ?? 0} actuellement). Supprimez des documents inutiles ou passez au palier supérieur.`,
    };
  }
  return { ok: true };
}
