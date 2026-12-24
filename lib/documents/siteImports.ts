import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, SiteImportRow } from '@/types/database';
import { isMissingTableError } from '@/lib/catalog/loadCatalogTemplates';
import { MAX_SITE_PAGES } from '@/lib/connectors/siteLinks';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import { logError, logWarn } from '@/lib/logger';

// Import de pages web tenu par le travailleur du VPS (roadmap V2 P5.8, migration 0077) : il continue page fermée.
// Tant que la migration ou le travailleur manque, `siteImportsReady` répond non et l'ajout reste piloté par le navigateur.

/** Battement écrit par le travailleur quand il sait prendre ces imports (service_heartbeats). */
export const SITE_IMPORTS_HEARTBEAT = 'site-imports';
const HEARTBEAT_MAX_AGE_MS = 5 * 60 * 1000;

export const SITE_IMPORT_COLUMNS =
  'id, status, site_url, total, processed, added_count, failed_count, error_message, created_at, finished_at';
export type SiteImportSummary = Pick<
  SiteImportRow,
  'id' | 'status' | 'site_url' | 'total' | 'processed' | 'added_count' | 'failed_count' | 'error_message' | 'created_at' | 'finished_at'
>;

/** Adresses reçues : http ou https, sans doublon, bornées. */
export function parseSiteUrls(raw: unknown): { ok: true; urls: string[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: 'Aucune page sélectionnée.' };
  const urls = new Set<string>();
  for (const value of raw) {
    let url: URL | null = null;
    try {
      url = typeof value === 'string' && value.length <= 2000 ? new URL(value.trim()) : null;
    } catch {
      url = null;
    }
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
      return { ok: false, error: `Adresse invalide : ${String(value).slice(0, 200)}` };
    }
    urls.add(url.toString());
  }
  if (urls.size > MAX_SITE_PAGES) return { ok: false, error: `${MAX_SITE_PAGES} pages au plus par import.` };
  return { ok: true, urls: [...urls] };
}

/** Vrai si le travailleur en service prend ces imports ; au moindre doute, non. */
export async function siteImportsReady(admin: SupabaseClient<Database>, now: number = Date.now()): Promise<boolean> {
  try {
    const { data } = await admin.from('service_heartbeats').select('seen_at').eq('name', SITE_IMPORTS_HEARTBEAT).maybeSingle();
    return !!data && now - new Date(data.seen_at).getTime() < HEARTBEAT_MAX_AGE_MS;
  } catch {
    return false;
  }
}

export type StartSiteImportResult =
  | { ok: true; siteImport: SiteImportSummary }
  | { ok: false; reason: 'unavailable' | 'active' | 'cap' | 'failed'; error: string };

/** Met un import en file. L'appelant a déjà vérifié l'accès au corpus. */
export async function startSiteImport(
  admin: SupabaseClient<Database>,
  params: { organizationId: string; chatbotId: string; siteUrl: string; urls: string[]; createdBy?: string | null; apiKeyId?: string | null }
): Promise<StartSiteImportResult> {
  const unavailable = { ok: false, reason: 'unavailable', error: 'L’import de site par le serveur n’est pas disponible.' } as const;
  if (!(await siteImportsReady(admin))) return unavailable;

  const cap = await checkDocumentCap(admin, params.organizationId, params.urls.length);
  if (!cap.ok) return { ok: false, reason: 'cap', error: cap.error };

  const { data, error } = await admin
    .from('site_imports')
    .insert({
      organization_id: params.organizationId,
      chatbot_id: params.chatbotId,
      site_url: params.siteUrl.slice(0, 2000),
      urls: params.urls,
      total: params.urls.length,
      created_by: params.createdBy ?? null,
      api_key_id: params.apiKeyId ?? null,
    })
    .select(SITE_IMPORT_COLUMNS)
    .single();
  if (data) return { ok: true, siteImport: data };
  if (isMissingTableError(error)) return unavailable;
  // Index unique : un seul import actif par corpus.
  if (error?.code === '23505') {
    return { ok: false, reason: 'active', error: 'Un import de pages est déjà en cours dans ce corpus : attendez sa fin ou arrêtez-le.' };
  }
  logError('site_import.insert_failed', { chatbotId: params.chatbotId, error: error?.message });
  return { ok: false, reason: 'failed', error: 'L’import n’a pas pu être lancé.' };
}

/** Dernier import du corpus, en cours ou terminé depuis moins d'un jour ; null avant la migration 0077. */
export async function loadLastSiteImport(supabase: SupabaseClient<Database>, chatbotId: string): Promise<SiteImportSummary | null> {
  const { data, error } = await supabase
    .from('site_imports')
    .select(SITE_IMPORT_COLUMNS)
    .eq('chatbot_id', chatbotId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error && !isMissingTableError(error)) logWarn('site_import.load_failed', { chatbotId, error: error.message });
  if (!data) return null;
  const recent = !data.finished_at || Date.now() - new Date(data.finished_at).getTime() < 24 * 60 * 60 * 1000;
  return recent ? data : null;
}

/** Arrête un import en file ou en cours ; faux s'il était déjà terminé. */
export async function cancelSiteImport(admin: SupabaseClient<Database>, id: string): Promise<boolean> {
  const { data, error } = await admin
    .from('site_imports')
    .update({ status: 'cancelled', finished_at: new Date().toISOString() })
    .eq('id', id)
    .in('status', ['queued', 'running'])
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Adresses de la liste déjà présentes dans le corpus, cherchées par lots (longueur de requête, 1 000 lignes au plus par lecture). */
export async function findKnownUrls(admin: SupabaseClient<Database>, chatbotId: string, urls: string[]): Promise<Set<string>> {
  const known = new Set<string>();
  for (let i = 0; i < urls.length; i += 50) {
    const { data, error } = await admin.from('documents').select('source_url').eq('chatbot_id', chatbotId).in('source_url', urls.slice(i, i + 50));
    if (error) throw new Error(error.message);
    for (const row of data ?? []) if (row.source_url) known.add(row.source_url);
  }
  return known;
}
