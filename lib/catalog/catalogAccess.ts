import type { SupabaseClient } from '@supabase/supabase-js';
import { CATALOG_ALLOWED_PLANS, PLAN_LABELS } from '@/lib/billing/plans';
import type { Database } from '@/types/database';

// Catalogue produits réservé à certains paliers (décision du 2026-12-21) :
// import (fichier, flux, MCP) et réglage des champs, en plus du type de corpus
// grisé à la création (lib/ai/corpusModels.ts).

export const CATALOG_PLAN_ERROR = `Le catalogue produits est disponible à partir du palier ${PLAN_LABELS[CATALOG_ALLOWED_PLANS[0]]}.`;

export async function catalogAllowedFor(client: SupabaseClient<Database>, organizationId: string): Promise<boolean> {
  const { data } = await client.from('organizations').select('plan').eq('id', organizationId).maybeSingle();
  return !!data && CATALOG_ALLOWED_PLANS.includes(data.plan);
}
