import type { SupabaseClient } from '@supabase/supabase-js';
import { logError } from '@/lib/logger';
import { toTemplateSummary, type CatalogTemplateSummary } from '@/lib/catalog/catalogTemplates';
import type { Database } from '@/types/database';

/** Table absente (migration 0069 pas encore appliquée) : PostgREST répond PGRST205, Postgres 42P01. */
export function isMissingTableError(error: { code?: string | null } | null | undefined): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01';
}

export interface LoadedCatalogTemplates {
  templates: CatalogTemplateSummary[];
  /** false si la lecture a échoué (table pas encore créée en base, par exemple). */
  available: boolean;
}

/** Modèles de catalogue d'une organisation (roadmap V2 P3.21), lus avec la session : un échec ne casse jamais la page. */
export async function loadCatalogTemplates(client: SupabaseClient<Database>, organizationId: string): Promise<LoadedCatalogTemplates> {
  try {
    const { data, error } = await client
      .from('catalog_templates')
      .select('id, label, fields')
      .eq('organization_id', organizationId)
      .order('label', { ascending: true });
    if (error) {
      logError('catalog_templates.load_failed', { organizationId, code: error.code, missingTable: isMissingTableError(error) });
      return { templates: [], available: false };
    }
    return {
      templates: (data ?? []).map(toTemplateSummary).filter((t): t is CatalogTemplateSummary => t !== null),
      available: true,
    };
  } catch (err) {
    logError('catalog_templates.load_failed', { organizationId, error: err instanceof Error ? err.name : 'unknown' });
    return { templates: [], available: false };
  }
}
