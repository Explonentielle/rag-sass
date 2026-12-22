import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ImportJobRow } from '@/types/database';
import { CATALOG_MAX_BYTES, catalogProducts, detectColumns, parseCatalog, type CatalogProduct, type CatalogRow } from '@/lib/catalog/parseCatalog';
import { analyzeCatalogColumns, applyColumnRules } from '@/lib/catalog/columnAnalysis';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { recordUsageEvent } from '@/lib/billing/usage';
import { fieldForColumn, loadCatalogFields, saveCatalogFields, type CatalogField } from '@/lib/catalog/catalogFields';
import { detectCatalogFields } from '@/lib/catalog/detectFields';
import { hashText } from '@/lib/connectors/sourceRefreshRules';
import { markdownToPlainText } from '@/lib/documents/markdownBlocks';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import { reindexDocumentFromText } from '@/lib/rag/ingest';
import { reportError } from '@/lib/reportError';
import { deleteDocument } from '@/lib/documents/deleteDocument';
import { logInfo, logWarn } from '@/lib/logger';
import { catalogQualityReport } from '@/lib/catalog/qualityReport';
import { removeImportFile } from '@/lib/catalog/importFiles';

// Traitement d'une tâche d'import de catalogue par le travailleur du VPS
// (scripts/import-worker.mts, docs/roadmap.md item 105). Synchronisation par
// différence : chaque produit est retrouvé par sa clé (`external_id`) ; un
// produit inchangé (même empreinte) n'est ni réécrit ni réindexé. Toujours
// l'indexation standard ; seule l'analyse des colonnes d'un premier import
// (columnAnalysis.ts) peut appeler un modèle, une fois par import.

const BATCH_SIZE = 25;
const INDEX_CONCURRENCY = 4;
const SOURCE = 'catalog';

type Admin = SupabaseClient<Database>;
type Counters = Pick<
  ImportJobRow,
  'processed' | 'created_count' | 'updated_count' | 'unchanged_count' | 'failed_count' | 'skipped_count' | 'removed_count'
>;
type Existing = { id: string; hash: string | null; storage_path: string | null };

async function existingProducts(admin: Admin, chatbotId: string): Promise<Map<string, Existing>> {
  const found = new Map<string, Existing>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('documents')
      .select('id, external_id, content_hash, storage_path')
      .eq('chatbot_id', chatbotId)
      .eq('source_provider', SOURCE)
      .range(from, from + 999);
    if (error) throw new Error(`Lecture des produits existants : ${error.message}`);
    for (const d of data ?? []) if (d.external_id) found.set(d.external_id, { id: d.id, hash: d.content_hash, storage_path: d.storage_path });
    if (!data || data.length < 1000) return found;
  }
}

async function isCancelled(admin: Admin, jobId: string): Promise<boolean> {
  const { data } = await admin.from('import_jobs').select('status').eq('id', jobId).maybeSingle();
  return data?.status === 'cancelled';
}

/** Colonnes du fichier qu'aucun champ du corpus ne lit, proposées comme champs (roadmap V2 P3.9). */
export function newCatalogFields(detected: CatalogField[], current: CatalogField[]): CatalogField[] {
  return detected.filter((f) => !f.columns.some((column) => fieldForColumn(current, column)));
}

/**
 * Champs liste réglés sans valeurs connues (posés par un modèle avant tout import) :
 * complétés avec les valeurs les plus fréquentes du fichier. Sans elles, la
 * reformulation ne sait pas à quel champ rattacher un mot (« biosourcé » pris pour
 * une catégorie). Un champ qui a déjà des valeurs n'est jamais modifié ; null si rien ne change.
 */
export function withFileExamples(current: CatalogField[], detected: CatalogField[]): CatalogField[] | null {
  let changed = false;
  const next = current.map((field) => {
    if (field.type !== 'liste' || field.examples.length > 0) return field;
    const source = detected.find((d) => d.type === 'liste' && d.examples.length > 0 && d.columns.some((c) => fieldForColumn([field], c)));
    if (!source) return field;
    changed = true;
    return { ...field, examples: source.examples };
  });
  return changed ? next : null;
}

/** Écrit (création ou mise à jour) puis indexe un produit ; renvoie ce qui a été fait. */
async function syncProduct(
  admin: Admin,
  job: ImportJobRow,
  product: CatalogProduct,
  existing: Existing | undefined,
  catalogFields: CatalogField[] | null
): Promise<'created' | 'updated' | 'unchanged' | 'failed'> {
  const hash = hashText(product.markdown);
  if (existing && existing.hash === hash) return 'unchanged';

  let documentId: string;
  if (existing) {
    documentId = existing.id;
    const { error } = await admin
      .from('documents')
      .update({ filename: product.filename, content_hash: hash, status: 'pending', error_message: null })
      .eq('id', documentId);
    if (error) return 'failed';
  } else {
    const { data, error } = await admin
      .from('documents')
      .insert({
        chatbot_id: job.chatbot_id,
        filename: product.filename,
        file_type: 'md',
        status: 'pending',
        source_provider: SOURCE,
        external_id: product.key,
        content_hash: hash,
      })
      .select('id')
      .single();
    if (error || !data) return 'failed';
    documentId = data.id;
  }

  const result = await reindexDocumentFromText(admin, {
    documentId,
    chatbotId: job.chatbot_id,
    organizationId: job.organization_id,
    filename: product.filename,
    text: markdownToPlainText(product.markdown, { keepHeadings: true }),
    useAiIndexing: false,
    catalogFields,
  });
  if (result.status !== 'indexed') return 'failed';
  return existing ? 'updated' : 'created';
}

/**
 * Colonnes qui regroupent plusieurs informations (roadmap V2 P3.19 bis) : la
 * dernière règle trouvée pour ce corpus est réappliquée sans modèle (reprise
 * après confirmation des champs, réimport) ; sinon, au premier import
 * seulement, un petit modèle en cherche une, facturée comme une indexation.
 */
async function withColumnRules(admin: Admin, job: ImportJobRow, rows: CatalogRow[], firstImport: boolean): Promise<CatalogRow[]> {
  // Étape facultative, comme l'indexation assistée : un échec n'arrête jamais l'import.
  try {
    return await applyAnalysis(admin, job, rows, firstImport);
  } catch (err) {
    logWarn('catalog_import.column_rules_failed', { jobId: job.id, error: err instanceof Error ? err.message : String(err) });
    return rows;
  }
}

async function applyAnalysis(admin: Admin, job: ImportJobRow, rows: CatalogRow[], firstImport: boolean): Promise<CatalogRow[]> {
  const { data: previous } = await admin
    .from('import_jobs')
    .select('analysis')
    .eq('chatbot_id', job.chatbot_id)
    .not('analysis', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (previous?.analysis) return applyColumnRules(rows, previous.analysis.rules ?? []);
  if (!firstImport) return rows;

  const analysis = await withUsageMeter(async () => {
    const result = await analyzeCatalogColumns(rows, detectColumns(rows));
    const usage = currentUsage();
    if (usage && (usage.inputTokens > 0 || usage.outputTokens > 0)) {
      await recordUsageEvent({ organizationId: job.organization_id, chatbotId: job.chatbot_id, kind: 'document', usage });
    }
    return result;
  });
  if (!analysis) return rows;
  await admin.from('import_jobs').update({ analysis }).eq('id', job.id);
  logInfo('catalog_import.column_analysis', { jobId: job.id, chatbotId: job.chatbot_id, rules: analysis.rules.length, notes: analysis.notes.length });
  return applyColumnRules(rows, analysis.rules);
}

export async function runCatalogImport(admin: Admin, job: ImportJobRow): Promise<void> {
  const logCtx = { jobId: job.id, organizationId: job.organization_id, chatbotId: job.chatbot_id };
  // Fin d'un import (terminé ou en échec) : son fichier ne sert plus, il quitte l'espace du client (migration 0068).
  const finish = async (fields: Database['public']['Tables']['import_jobs']['Update'], keepFile = false) => {
    const removed = !keepFile && (await removeImportFile(admin, job));
    const now = new Date().toISOString();
    await admin
      .from('import_jobs')
      .update({ ...fields, finished_at: now, heartbeat_at: now, ...(removed && { file_removed_at: now }) })
      .eq('id', job.id);
  };

  try {
    // Client serveur : rien d'autre ne garantit que le corpus et le fichier appartiennent à l'organisation de l'import.
    const { data: owner } = await admin.from('chatbots').select('organization_id').eq('id', job.chatbot_id).maybeSingle();
    if (owner?.organization_id !== job.organization_id || !job.storage_path.startsWith(`${job.organization_id}/`)) {
      logWarn('catalog_import.ownership_mismatch', logCtx);
      // Fichier d'une autre organisation peut-être : jamais supprimé d'ici.
      await finish({ status: 'error', error_message: 'Import refusé : ce corpus ou ce fichier n’appartient pas à votre organisation.' }, true);
      return;
    }

    const { data: file, error: downloadError } = await admin.storage.from('documents').download(job.storage_path);
    if (downloadError || !file) throw new Error(`Fichier introuvable dans Storage : ${downloadError?.message ?? 'vide'}`);
    if (file.size > CATALOG_MAX_BYTES) {
      await finish({ status: 'error', error_message: `Fichier trop lourd (${Math.round(file.size / 1024 / 1024)} Mo, 200 Mo au plus).` });
      return;
    }

    const parsed = parseCatalog(Buffer.from(await file.arrayBuffer()), job.file_format);
    let catalogFields = await loadCatalogFields(admin, job.chatbot_id);
    const rows = await withColumnRules(admin, job, parsed, catalogFields === null);
    const { products, skipped } = catalogProducts(rows);
    if (products.length === 0) {
      await finish({ status: 'error', error_message: 'Aucun produit trouvé : il faut une colonne de titre (nom, titre, name, désignation…).' });
      return;
    }

    // Champs du catalogue (roadmap V2 P3.1 bis) : jamais réglés sur ce corpus,
    // ils sont proposés d'après le fichier ; depuis l'application, l'import
    // attend leur confirmation, par MCP ils s'appliquent directement.
    let newFields: CatalogField[] = [];
    if (catalogFields !== null) {
      const detected = detectCatalogFields(rows, detectColumns(rows));
      newFields = newCatalogFields(detected, catalogFields);
      const completed = withFileExamples(catalogFields, detected);
      if (completed && (await saveCatalogFields(admin, job.chatbot_id, completed))) {
        catalogFields = completed;
        logInfo('catalog_import.examples_filled', logCtx);
      }
    } else {
      const detected = detectCatalogFields(rows, detectColumns(rows));
      if (job.confirm_fields) {
        await admin
          .from('import_jobs')
          .update({ status: 'awaiting_confirmation', detected_fields: detected, total: products.length, heartbeat_at: new Date().toISOString() })
          .eq('id', job.id);
        logInfo('catalog_import.awaiting_confirmation', { ...logCtx, fields: detected.length });
        return;
      }
      if (await saveCatalogFields(admin, job.chatbot_id, detected)) catalogFields = detected;
      logInfo('catalog_import.fields_detected', { ...logCtx, fields: detected.length });
    }

    const existing = await existingProducts(admin, job.chatbot_id);
    const newCount = products.filter((p) => !existing.has(p.key)).length;
    const cap = await checkDocumentCap(admin, job.organization_id, newCount);
    if (!cap.ok) {
      await finish({ status: 'error', error_message: cap.error, total: products.length });
      return;
    }

    // Une reprise après un redémarrage repart du début : les produits déjà écrits sont reconnus inchangés.
    const counters: Counters = { processed: 0, created_count: 0, updated_count: 0, unchanged_count: 0, failed_count: 0, skipped_count: skipped, removed_count: 0 };
    await admin
      .from('import_jobs')
      .update({ total: products.length, ...counters, new_fields: newFields.length > 0 ? newFields : null })
      .eq('id', job.id);
    logInfo('catalog_import.start', { ...logCtx, products: products.length, newCount, skipped });

    for (let i = 0; i < products.length; i += BATCH_SIZE) {
      if (await isCancelled(admin, job.id)) {
        logInfo('catalog_import.cancelled', { ...logCtx, ...counters });
        return;
      }
      const batch = products.slice(i, i + BATCH_SIZE);
      for (let j = 0; j < batch.length; j += INDEX_CONCURRENCY) {
        const results = await Promise.all(
          batch.slice(j, j + INDEX_CONCURRENCY).map((p) => syncProduct(admin, job, p, existing.get(p.key), catalogFields))
        );
        for (const r of results) {
          if (r === 'created') counters.created_count++;
          else if (r === 'updated') counters.updated_count++;
          else if (r === 'unchanged') counters.unchanged_count++;
          else counters.failed_count++;
        }
      }
      counters.processed += batch.length;
      await admin.from('import_jobs').update({ ...counters, heartbeat_at: new Date().toISOString() }).eq('id', job.id);
    }

    // Synchronisation complète (roadmap V2 P3.3) : les produits absents du fichier sont retirés.
    if (job.remove_missing) {
      const inFile = new Set(products.map((p) => p.key));
      for (const [key, doc] of existing) {
        if (inFile.has(key)) continue;
        if (counters.removed_count % BATCH_SIZE === 0 && (await isCancelled(admin, job.id))) {
          logInfo('catalog_import.cancelled', { ...logCtx, ...counters });
          return;
        }
        const removed = await deleteDocument(admin, { id: doc.id, storage_path: doc.storage_path, chatbot_id: job.chatbot_id });
        if (removed.ok) counters.removed_count++;
        else counters.failed_count++;
      }
    }

    // Compte rendu de qualité du fichier (roadmap V2 P3.20) : au mieux, l'import reste terminé sans lui.
    let quality = null;
    try {
      quality = await catalogQualityReport(rows, catalogFields ?? [], job.file_format);
    } catch (err) {
      logWarn('catalog_import.quality_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
    }
    await finish({ status: 'done', ...counters, quality });
    logInfo('catalog_import.done', { ...logCtx, ...counters, issues: quality?.issues.length ?? null });
  } catch (err) {
    const { message } = reportError('catalog_import.failed', err, logCtx);
    await finish({ status: 'error', error_message: message });
  }
}
