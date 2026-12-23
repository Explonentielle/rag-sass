import { v4 as uuidv4 } from 'uuid';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatbotUseCase, Database, ImportJobRow } from '@/types/database';
import { detectCatalogFormat } from '@/lib/catalog/parseCatalog';
import { sanitizeFilenameForPath } from '@/lib/chat/visitorFileRules';
import { checkStorageCap, getOriginalSizes } from '@/lib/billing/storage';
import { saveCatalogFields, type CatalogField } from '@/lib/catalog/catalogFields';
import { refreshCorpusFacets } from '@/lib/rag/refreshFacets';
import { CATALOG_PLAN_ERROR, catalogAllowedFor } from '@/lib/catalog/catalogAccess';
import { pageReadEstimate } from '@/lib/catalog/pageReadEstimate';
import { logWarn } from '@/lib/logger';

// Préparation et lancement d'un import de catalogue, partagés par les routes
// /api/imports (application, client sous RLS) et le serveur MCP (client admin
// après vérification de la clé). Le fichier ne transite jamais par Vercel : il
// est déposé directement dans Storage, puis lu par le travailleur du VPS.

type Client = SupabaseClient<Database>;

/** Corpus qui acceptent un catalogue : tous sauf l'analyse de documents (un document par analyse). */
export function acceptsCatalog(useCase: ChatbotUseCase): boolean {
  return useCase !== 'paperwork_digitizer';
}

type DescribedJob = Pick<ImportJobRow, 'status' | 'filename' | 'total' | 'processed' | 'created_count' | 'updated_count' | 'unchanged_count' | 'failed_count' | 'error_message'> &
  Partial<Pick<ImportJobRow, 'removed_count' | 'skipped_count' | 'new_fields' | 'kind' | 'read_product_pages' | 'page_stats'>>;

/** Étape de lecture des pages produits d'un import (roadmap V2 P3.23), vide sans l'option. */
export function describePageReading(job: DescribedJob): string {
  if (!job.read_product_pages) return '';
  const stats = job.page_stats;
  if (job.status === 'awaiting_confirmation') return ` Lecture des pages produits ensuite : ${pageReadEstimate(job.total)}, sans crédits consommés.`;
  if (job.status === 'queued') return ' Les pages produits seront lues aussi : import plus long, sans crédits consommés.';
  if (!stats) return '';
  if (stats.toRead === 0) return job.status === 'done' ? ' Pages produits : aucune à lire (produits inchangés ou sans lien).' : '';
  const enriched = stats.enriched > 0 ? `, ${stats.enriched} fiches complétées` : '';
  const failed = stats.failed > 0 ? `, ${stats.failed} illisibles ou indisponibles` : '';
  if (job.status === 'running') return ` Lecture des pages produits : ${stats.done} sur ${stats.toRead}${enriched}${failed}.`;
  if (job.status === 'done') {
    const kept = stats.failed > 0 ? ' (ces fiches gardent les seules données du catalogue)' : '';
    return ` Pages produits : ${stats.done} lues${enriched}${failed}${kept}.`;
  }
  return '';
}

/** Ce que l'interface et le MCP montrent de l'avancement d'un import. */
export function describeImportJob(job: DescribedJob): string {
  // Recalcul des critères d'un gros catalogue par le travailleur (migration 0068).
  if (job.kind === 'facets') {
    if (job.status === 'done') return `Recalcul des critères terminé : ${job.processed} documents, dont ${job.updated_count} avec des critères.`;
    if (job.status === 'error') return `Recalcul des critères en échec. ${job.error_message ?? ''}`.trim();
    if (job.status === 'running') return `Recalcul des critères : ${job.processed} documents sur ${job.total}.`;
    return `Recalcul des critères de ${job.total} documents : en file d'attente.`;
  }
  const extra = [
    job.removed_count ? `${job.removed_count} retirés car absents du fichier` : null,
    job.skipped_count ? `${job.skipped_count} lignes sans nom ignorées` : null,
  ].filter(Boolean);
  const counts = [`${job.created_count} ajoutés, ${job.updated_count} mis à jour, ${job.unchanged_count} inchangés, ${job.failed_count} en échec`, ...extra].join(', ');
  const newFields = job.new_fields?.length
    ? ` Colonnes nouvelles, pas encore filtrables : ${job.new_fields.map((f) => f.label).join(', ')} (à ajouter aux champs du catalogue).`
    : '';
  switch (job.status) {
    case 'awaiting_upload':
      return `« ${job.filename} » : en attente du fichier.`;
    case 'awaiting_confirmation':
      return `« ${job.filename} » : ${job.total} produits lus, champs du catalogue proposés à confirmer avant l'import.${describePageReading(job)}`;
    case 'queued':
      return `« ${job.filename} » : en file d'attente, le traitement va commencer.${describePageReading(job)}`;
    case 'running':
      return job.total > 0
        ? `« ${job.filename} » : ${job.processed} produits traités sur ${job.total} (${counts}).${describePageReading(job)}`
        : job.processed > 0
          ? `« ${job.filename} » : lecture du catalogue en cours, ${job.processed} produits lus.`
          : `« ${job.filename} » : lecture du fichier en cours.`;
    case 'done':
      return `« ${job.filename} » : terminé, ${job.total} produits (${counts}).${describePageReading(job)}${newFields}`;
    case 'error':
      return `« ${job.filename} » : échec. ${job.error_message ?? ''}`.trim();
    case 'cancelled':
      return `« ${job.filename} » : annulé après ${job.processed} produits (${counts}).`;
  }
}

export async function prepareCatalogImport(
  client: Client,
  params: {
    organizationId: string;
    chatbotId: string;
    filename: string;
    createdBy?: string | null;
    apiKeyId?: string | null;
    /** Depuis l'application : les champs proposés pour un corpus sans champs attendent une confirmation. */
    confirmFields?: boolean;
    /** Retirer à la fin les produits du corpus absents du fichier (roadmap V2 P3.3). */
    removeMissing?: boolean;
    /** Lire aussi la page de chaque produit (roadmap V2 P3.23), même palier que le catalogue. */
    readProductPages?: boolean;
    /** Adresse du flux pour un import depuis une adresse (roadmap V2 P3.26). */
    sourceUrl?: string;
  }
): Promise<{ ok: true; job: ImportJobRow; upload: { path: string; token: string; signedUrl: string } } | { ok: false; error: string }> {
  const format = detectCatalogFormat(params.filename);
  if (!format) return { ok: false, error: 'Format non pris en charge : CSV, JSON (ou JSON Lines), Excel ou flux XML (Google Merchant, RSS).' };
  if (!(await catalogAllowedFor(client, params.organizationId))) return { ok: false, error: CATALOG_PLAN_ERROR };

  const storagePath = `${params.organizationId}/${params.chatbotId}/imports/${uuidv4()}-${sanitizeFilenameForPath(params.filename)}`;
  const { data: upload, error: signError } = await client.storage.from('documents').createSignedUploadUrl(storagePath);
  if (signError || !upload) return { ok: false, error: 'Adresse d’envoi indisponible pour le moment.' };

  const base: Database['public']['Tables']['import_jobs']['Insert'] = {
    organization_id: params.organizationId,
    chatbot_id: params.chatbotId,
    filename: params.filename,
    file_format: format,
    storage_path: storagePath,
    created_by: params.createdBy ?? null,
    api_key_id: params.apiKeyId ?? null,
    ...(params.confirmFields && { confirm_fields: true }),
    ...(params.removeMissing && { remove_missing: true }),
  };
  const extras = {
    ...(params.readProductPages && { read_product_pages: true }),
    ...(params.sourceUrl && { source_url: params.sourceUrl }),
  };
  let { data: job, error } = await client
    .from('import_jobs')
    .insert({ ...base, ...extras })
    .select('*')
    .single();
  // Colonnes absentes avant les migrations 0070 et 0071 : l'import part sans ces options plutôt que d'échouer.
  if (error && Object.keys(extras).length > 0 && isMissingColumn(error)) {
    logWarn(params.readProductPages ? 'catalog_import.pages_option_unavailable' : 'catalog_import.source_url_unavailable', { chatbotId: params.chatbotId });
    ({ data: job, error } = await client.from('import_jobs').insert(base).select('*').single());
  }
  if (error || !job) return { ok: false, error: 'L’import n’a pas pu être enregistré.' };
  return { ok: true, job, upload: { path: upload.path, token: upload.token, signedUrl: upload.signedUrl } };
}

/** Colonne inconnue de la base ou du cache de schéma de PostgREST. */
function isMissingColumn(error: { code?: string }): boolean {
  return error.code === 'PGRST204' || error.code === '42703';
}

/** Met l'import en file une fois le fichier reçu ; le retire s'il dépasse l'espace du palier. */
export async function startCatalogImport(client: Client, job: ImportJobRow): Promise<{ ok: true } | { ok: false; error: string }> {
  if (job.status !== 'awaiting_upload') return { ok: false, error: describeImportJob(job) };
  const size = (await getOriginalSizes(client, [job.storage_path])).get(job.storage_path);
  if (size === undefined) return { ok: false, error: `Aucun fichier reçu pour « ${job.filename} » : envoyez-le d'abord.` };

  // Le fichier est déjà compté dans l'espace utilisé : on vérifie que le total tient.
  const space = await checkStorageCap(client, job.organization_id, 0);
  if (!space.ok) {
    await client.storage.from('documents').remove([job.storage_path]);
    await client.from('import_jobs').update({ status: 'error', error_message: space.error }).eq('id', job.id);
    return { ok: false, error: `${space.error} Le fichier envoyé a été retiré.` };
  }

  const { error } = await client.from('import_jobs').update({ status: 'queued' }).eq('id', job.id);
  if (error) return { ok: false, error: 'L’import n’a pas pu être lancé.' };
  return { ok: true };
}

/**
 * Confirme les champs proposés pour un import (roadmap V2 P3.1 bis) : ils
 * deviennent les champs du corpus, les critères des documents déjà présents
 * sont recalculés, puis l'import reprend sa place dans la file.
 */
export async function confirmCatalogImport(
  client: Client,
  job: ImportJobRow,
  fields: CatalogField[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (job.status !== 'awaiting_confirmation') return { ok: false, error: describeImportJob(job) };
  if (!(await saveCatalogFields(client, job.chatbot_id, fields))) {
    return { ok: false, error: 'Les champs du catalogue n’ont pas pu être enregistrés.' };
  }
  await refreshCorpusFacets({ organizationId: job.organization_id, chatbotId: job.chatbot_id }, fields);
  const { error } = await client.from('import_jobs').update({ status: 'queued' }).eq('id', job.id);
  if (error) return { ok: false, error: 'L’import n’a pas pu être relancé.' };
  return { ok: true };
}
