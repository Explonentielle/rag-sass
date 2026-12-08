import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { deleteDocument, type DeletableDocument } from '@/lib/documents/deleteDocument';

/** Documents supprimés en une seule demande, au plus (sélection multiple, MCP). */
export const BULK_DELETE_MAX = 200;
/** Suppressions menées en parallèle : Elasticsearch et Storage sont appelés pour chacune. */
const CONCURRENCY = 5;

/** Identifiants reçus pour une suppression en lot : liste de chaînes, sans doublon, bornée. */
export function parseDocumentIds(raw: unknown): { ok: true; ids: string[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: 'Aucun document sélectionné.' };
  if (!raw.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)) {
    return { ok: false, error: 'Identifiants de documents invalides.' };
  }
  const ids = [...new Set(raw as string[])];
  if (ids.length > BULK_DELETE_MAX) {
    return { ok: false, error: `${BULK_DELETE_MAX} documents au plus par suppression.` };
  }
  return { ok: true, ids };
}

/** Supprime chaque document comme une suppression unitaire, quelques-uns à la fois ; renvoie ceux qui ont échoué. */
export async function deleteDocuments(
  supabase: SupabaseClient<Database>,
  documents: DeletableDocument[]
): Promise<{ deleted: string[]; failed: string[] }> {
  const deleted: string[] = [];
  const failed: string[] = [];
  for (let i = 0; i < documents.length; i += CONCURRENCY) {
    const batch = documents.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map((doc) => deleteDocument(supabase, doc)));
    results.forEach((res, j) => (res.ok ? deleted : failed).push(batch[j].id));
  }
  return { deleted, failed };
}
