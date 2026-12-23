import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ImportJobRow, ImportPageStats, OrgPlan } from '@/types/database';
import { CATALOG_MAX_BYTES, CATALOG_MAX_ROWS, catalogProducts, detectColumns, parseCatalog, type CatalogProduct, type CatalogRow } from '@/lib/catalog/parseCatalog';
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
import { catalogAllowedFor } from '@/lib/catalog/catalogAccess';
import { checkStorageCap } from '@/lib/billing/storage';
import { fetchCatalogFeed, recordSyncOutcome } from '@/lib/catalog/catalogSync';
import { pageOutcome, ProductPageReader, shouldReadPage, systemClock, withPageSection } from '@/lib/catalog/productPages';
import { readShopCatalog, readShopPointer, SHOP_LABELS, shopFilename, shopSourceFromUrl, type ShopSource } from '@/lib/catalog/shopImport';
import { CATALOG_ALLOWED_PLANS, PLAN_DOCUMENT_LIMITS, PLAN_LABELS } from '@/lib/billing/plans';
import { CATALOG_PLAN_ERROR } from '@/lib/catalog/catalogAccess';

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
type Existing = { id: string; hash: string | null; storage_path: string | null; page_hash?: string | null };

/** Import repris après un redémarrage : les produits écrits au premier passage reviennent « inchangés », on garde leurs créations et mises à jour. */
export function mergeResumedCounters<T extends Pick<Counters, 'created_count' | 'updated_count' | 'unchanged_count'>>(
  before: { created: number; updated: number },
  counters: T
): T {
  const carried = before.created + before.updated;
  return {
    ...counters,
    created_count: before.created + counters.created_count,
    updated_count: before.updated + counters.updated_count,
    unchanged_count: Math.max(0, counters.unchanged_count - carried),
  };
}
/** Lecture des pages produits pour un produit : section undefined si sa page n'est pas lue (roadmap V2 P3.23). */
type PageSync = { supported: boolean; section?: string | null };

// Empreinte de page lue seulement avec l'option : la colonne n'existe pas avant la migration 0070.
async function existingProducts(admin: Admin, chatbotId: string, withPageHash = false): Promise<Map<string, Existing>> {
  const columns = withPageHash ? 'id, external_id, content_hash, storage_path, page_hash' : 'id, external_id, content_hash, storage_path';
  const found = new Map<string, Existing>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('documents')
      .select(columns as 'id, external_id, content_hash, storage_path, page_hash')
      .eq('chatbot_id', chatbotId)
      .eq('source_provider', SOURCE)
      .range(from, from + 999);
    if (error) throw new Error(`Lecture des produits existants : ${error.message}`);
    for (const d of data ?? []) {
      if (d.external_id) found.set(d.external_id, { id: d.id, hash: d.content_hash, storage_path: d.storage_path, page_hash: d.page_hash });
    }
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

type SyncOutcome = 'created' | 'updated' | 'unchanged' | 'failed';

/** Écrit (création ou mise à jour) puis indexe un produit ; renvoie ce qui a été fait et la fiche lisible, sauf en échec. */
async function syncProduct(
  admin: Admin,
  job: ImportJobRow,
  product: CatalogProduct,
  existing: Existing | undefined,
  catalogFields: CatalogField[] | null,
  pages: PageSync = { supported: false }
): Promise<{ outcome: SyncOutcome; documentId?: string }> {
  const hash = hashText(product.markdown);
  const outcome = pageOutcome({ catalogChanged: !existing || existing.hash !== hash, storedPageHash: existing?.page_hash, section: pages.section });
  if (existing && !outcome.reindex) {
    // Page lue sans rien d'utile (ou introuvable) : retenue, elle n'est pas relue au prochain import.
    if (pages.supported && outcome.pageHash !== (existing.page_hash ?? null)) {
      await admin.from('documents').update({ page_hash: outcome.pageHash }).eq('id', existing.id);
    }
    return { outcome: 'unchanged', documentId: existing.id };
  }
  // Sans la migration 0070, la colonne n'est jamais écrite : l'import reste celui d'avant.
  const pageHash = pages.supported ? { page_hash: outcome.pageHash } : {};

  let documentId: string;
  if (existing) {
    documentId = existing.id;
    const { error } = await admin
      .from('documents')
      .update({ filename: product.filename, content_hash: hash, status: 'pending', error_message: null, ...pageHash })
      .eq('id', documentId);
    if (error) return { outcome: 'failed' };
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
        ...(outcome.pageHash && pageHash),
      })
      .select('id')
      .single();
    if (error || !data) return { outcome: 'failed' };
    documentId = data.id;
  }

  const result = await reindexDocumentFromText(admin, {
    documentId,
    chatbotId: job.chatbot_id,
    organizationId: job.organization_id,
    filename: product.filename,
    text: withPageSection(markdownToPlainText(product.markdown, { keepHeadings: true }), pages.section),
    useAiIndexing: false,
    catalogFields,
  });
  if (result.status !== 'indexed') return { outcome: 'failed' };
  return { outcome: existing ? 'updated' : 'created', documentId };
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

/** Blocs répétés du site retenus par le dernier import qui a lu les pages de ce corpus (empreintes seulement). */
async function previousBoilerplate(admin: Admin, job: ImportJobRow): Promise<string[]> {
  try {
    const { data } = await admin
      .from('import_jobs')
      .select('page_stats')
      .eq('chatbot_id', job.chatbot_id)
      .neq('id', job.id)
      .not('page_stats', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.page_stats?.boilerplate ?? [];
  } catch {
    return [];
  }
}

/** Lecteur des pages produits de cet import (roadmap V2 P3.23) ; le module réseau n'est chargé qu'avec l'option. */
async function createPageReader(
  admin: Admin,
  job: ImportJobRow,
  products: CatalogProduct[],
  existing: Map<string, Existing>,
  catalogFields: CatalogField[] | null
): Promise<ProductPageReader> {
  const { fetchProductPage, productPageContent, readRobotsRules } = await import('@/lib/rag/extract');
  const toRead = products.filter((p) => {
    const known = existing.get(p.key);
    return shouldReadPage({ url: p.url, catalogChanged: !known || known.hash !== hashText(p.markdown), storedPageHash: known?.page_hash });
  }).length;
  return new ProductPageReader(
    { fetchPage: fetchProductPage, readRobots: readRobotsRules, parse: productPageContent, clock: systemClock },
    { toRead, knownBoilerplate: await previousBoilerplate(admin, job), catalogFields }
  );
}

/** Pages à lire dans ce lot : par clé produit, le texte de la partie page, ou null après un échec passager. */
async function readBatchPages(reader: ProductPageReader, batch: CatalogProduct[], existing: Map<string, Existing>): Promise<Map<string, string | null>> {
  const items = batch
    .filter((p) => {
      const known = existing.get(p.key);
      return shouldReadPage({ url: p.url, catalogChanged: !known || known.hash !== hashText(p.markdown), storedPageHash: known?.page_hash });
    })
    .map((p) => ({ key: p.key, url: p.url as string, catalogText: markdownToPlainText(p.markdown, { keepHeadings: true }) }));
  return items.length > 0 ? reader.readBatch(items) : new Map();
}

/**
 * Lit tout le catalogue d'une boutique (roadmap V2 P3.22) et le rend sous la
 * forme d'un fichier JSON de produits, lu ensuite comme un fichier envoyé.
 * Palier revérifié ici ; lecture bornée au plafond de documents du palier.
 */
async function readShopForJob(
  admin: Admin,
  job: ImportJobRow,
  source: ShopSource
): Promise<{ ok: true; buffer: Buffer } | { ok: false; error: string; cancelled?: boolean; notShop?: boolean }> {
  const logCtx = { jobId: job.id, organizationId: job.organization_id, chatbotId: job.chatbot_id, platform: source.platform };
  const { data: org } = await admin.from('organizations').select('plan').eq('id', job.organization_id).maybeSingle();
  const plan = org?.plan as OrgPlan | undefined;
  if (!plan || !CATALOG_ALLOWED_PLANS.includes(plan)) {
    logWarn('catalog_import.shop_plan_refused', logCtx);
    return { ok: false, error: CATALOG_PLAN_ERROR };
  }
  const planLimit = PLAN_DOCUMENT_LIMITS[plan];
  const tooManyError =
    planLimit !== null && planLimit < CATALOG_MAX_ROWS
      ? `La boutique compte plus de ${planLimit} produits : le palier ${PLAN_LABELS[plan]} permet ${planLimit} documents au total. Passez au palier supérieur, ou importez un export d'une partie du catalogue.`
      : undefined;
  const { fetchShopJson, readRobotsRules } = await import('@/lib/rag/extract');
  const startedAt = Date.now();
  const result = await readShopCatalog(
    source,
    { fetchJson: (url) => fetchShopJson(url), readRobots: readRobotsRules, clock: systemClock },
    {
      maxProducts: planLimit === null ? CATALOG_MAX_ROWS : Math.min(planLimit, CATALOG_MAX_ROWS),
      tooManyError,
      // Signe de vie à chaque page : une lecture de plusieurs minutes n'est pas prise pour une tâche abandonnée.
      onPage: async (read) => {
        await admin.from('import_jobs').update({ processed: read, heartbeat_at: new Date().toISOString() }).eq('id', job.id);
        return !(await isCancelled(admin, job.id));
      },
    }
  );
  if (!result.ok) {
    logWarn('catalog_import.shop_read_failed', { ...logCtx, cancelled: result.cancelled === true, notShop: result.notShop === true });
    return result;
  }
  logInfo('catalog_import.shop_read', { ...logCtx, products: result.rows.length, pages: result.pages, ms: Date.now() - startedAt });
  return { ok: true, buffer: Buffer.from(JSON.stringify({ products: result.rows })) };
}

function pageCounts(stats: ImportPageStats) {
  return { pagesToRead: stats.toRead, pagesDone: stats.done, pagesEnriched: stats.enriched, pagesFailed: stats.failed };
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
    // Mise à jour automatique (roadmap V2 P3.26) : compteur d'échecs de la source, pause au 3e.
    if (job.auto_sync && (fields.status === 'done' || fields.status === 'error')) {
      await recordSyncOutcome(admin, job, fields.status === 'done').catch((err) =>
        logWarn('catalog_sync.outcome_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) })
      );
    }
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

    let content: Buffer;
    // Mise à jour automatique d'une boutique (roadmap V2 P3.22) : son catalogue est relu page par page.
    const syncShop = job.auto_sync && job.source_url ? shopSourceFromUrl(job.source_url) : null;
    const syncShopRead = syncShop ? await readShopForJob(admin, job, syncShop) : null;
    // Adresse en /products.json qui n'est pas une boutique Shopify : lue comme un simple flux, comme avant.
    const notShop = syncShopRead?.ok === false && syncShopRead.notShop === true;
    if (syncShop && syncShopRead && !notShop) {
      if (!syncShopRead.ok) {
        if (!syncShopRead.cancelled) await finish({ status: 'error', error_message: syncShopRead.error });
        return;
      }
      content = syncShopRead.buffer;
      if (job.file_format !== 'json') {
        job = { ...job, filename: shopFilename(syncShop), file_format: 'json' };
        await admin.from('import_jobs').update({ filename: job.filename, file_format: 'json' }).eq('id', job.id);
      }
    } else if (job.auto_sync) {
      // Mise à jour automatique (roadmap V2 P3.26) : le flux est relu à son adresse ici, rien n'est déposé dans Storage.
      const feed = job.source_url ? await fetchCatalogFeed(job.source_url) : ({ ok: false, error: 'Adresse du catalogue absente.' } as const);
      if (!feed.ok) {
        logWarn('catalog_sync.feed_failed', logCtx);
        await finish({ status: 'error', error_message: feed.error });
        return;
      }
      // Même règle d'espace qu'un import manuel, où le fichier compte dans l'espace le temps de l'import.
      const space = await checkStorageCap(admin, job.organization_id, feed.buffer.byteLength);
      if (!space.ok) {
        await finish({ status: 'error', error_message: space.error });
        return;
      }
      if (feed.filename !== job.filename || feed.format !== job.file_format) {
        job = { ...job, filename: feed.filename, file_format: feed.format };
        await admin.from('import_jobs').update({ filename: feed.filename, file_format: feed.format }).eq('id', job.id);
      }
      content = feed.buffer;
    } else {
      const { data: file, error: downloadError } = await admin.storage.from('documents').download(job.storage_path);
      if (downloadError || !file) throw new Error(`Fichier introuvable dans Storage : ${downloadError?.message ?? 'vide'}`);
      if (file.size > CATALOG_MAX_BYTES) {
        await finish({ status: 'error', error_message: `Fichier trop lourd (${Math.round(file.size / 1024 / 1024)} Mo, 200 Mo au plus).` });
        return;
      }
      content = Buffer.from(await file.arrayBuffer());
      // Boutique Shopify ou WooCommerce (roadmap V2 P3.22) : le fichier déposé la désigne, son catalogue est lu ici, à chaque passage.
      const pointer = readShopPointer(content);
      if (pointer) {
        const shop = await readShopForJob(admin, job, pointer);
        if (!shop.ok) {
          if (!shop.cancelled) await finish({ status: 'error', error_message: shop.notShop ? `Ce site ne répond plus comme une boutique ${SHOP_LABELS[pointer.platform]}.` : shop.error });
          return;
        }
        content = shop.buffer;
        job = { ...job, file_format: 'json' };
      }
    }

    const parsed = parseCatalog(content, job.file_format);
    let catalogFields = await loadCatalogFields(admin, job.chatbot_id);
    // Une mise à jour automatique ne propose jamais de champs : sans champs confirmés, elle s'arrête avant toute analyse.
    if (job.auto_sync && catalogFields === null) {
      await finish({ status: 'error', error_message: 'Champs du catalogue jamais confirmés : relancez un import depuis l’écran Catalogue.' });
      return;
    }
    const rows = await withColumnRules(admin, job, parsed, catalogFields === null);
    const { products, skipped, rowKeys } = catalogProducts(rows);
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

    // Lecture des pages produits (roadmap V2 P3.23) : colonnes absentes avant la migration 0070, l'option est alors ignorée.
    const pagesSupported = job.read_product_pages !== undefined;
    let readPages = job.read_product_pages === true;
    if (readPages && !(await catalogAllowedFor(admin, job.organization_id))) {
      readPages = false;
      logWarn('catalog_import.pages_plan_refused', logCtx);
    }

    const existing = await existingProducts(admin, job.chatbot_id, readPages);
    const newCount = products.filter((p) => !existing.has(p.key)).length;
    const cap = await checkDocumentCap(admin, job.organization_id, newCount);
    if (!cap.ok) {
      await finish({ status: 'error', error_message: cap.error, total: products.length });
      return;
    }

    // Une reprise après un redémarrage repart du début : les produits déjà écrits sont reconnus inchangés, d'où la fusion des compteurs.
    const before = { created: job.created_count ?? 0, updated: job.updated_count ?? 0 };
    const counters: Counters = { processed: 0, created_count: 0, updated_count: 0, unchanged_count: 0, failed_count: 0, skipped_count: skipped, removed_count: 0 };
    const pageReader = readPages ? await createPageReader(admin, job, products, existing, catalogFields) : null;
    // Fiche de chaque produit, citée par le compte rendu de qualité (roadmap V2 P3.27).
    const documentIds = new Map<string, string>();
    await admin
      .from('import_jobs')
      .update({ total: products.length, ...counters, new_fields: newFields.length > 0 ? newFields : null, ...(pageReader && { page_stats: pageReader.stats }) })
      .eq('id', job.id);
    logInfo('catalog_import.start', { ...logCtx, products: products.length, newCount, skipped, ...(pageReader && pageCounts(pageReader.stats)) });

    for (let i = 0; i < products.length; i += BATCH_SIZE) {
      if (await isCancelled(admin, job.id)) {
        logInfo('catalog_import.cancelled', { ...logCtx, ...counters });
        return;
      }
      const batch = products.slice(i, i + BATCH_SIZE);
      // Pages du lot lues avant d'indexer, en série par site (2 par seconde au plus) ; une page en erreur laisse la fiche du catalogue seule.
      const sections = pageReader ? await readBatchPages(pageReader, batch, existing) : null;
      for (let j = 0; j < batch.length; j += INDEX_CONCURRENCY) {
        const slice = batch.slice(j, j + INDEX_CONCURRENCY);
        const results = await Promise.all(
          slice.map((p) => syncProduct(admin, job, p, existing.get(p.key), catalogFields, { supported: pagesSupported, section: sections?.get(p.key) }))
        );
        results.forEach(({ outcome: r, documentId }, k) => {
          if (documentId) documentIds.set(slice[k].key, documentId);
          if (r === 'created') counters.created_count++;
          else if (r === 'updated') counters.updated_count++;
          else if (r === 'unchanged') counters.unchanged_count++;
          else counters.failed_count++;
        });
      }
      counters.processed += batch.length;
      await admin
        .from('import_jobs')
        .update({ ...mergeResumedCounters(before, counters), ...(pageReader && { page_stats: pageReader.stats }), heartbeat_at: new Date().toISOString() })
        .eq('id', job.id);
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
      quality = await catalogQualityReport(rows, catalogFields ?? [], job.file_format, rowKeys.map((key) => (key ? documentIds.get(key) : null)));
    } catch (err) {
      logWarn('catalog_import.quality_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
    }
    await finish({ status: 'done', ...mergeResumedCounters(before, counters), quality, ...(pageReader && { page_stats: pageReader.summary() }) });
    logInfo('catalog_import.done', { ...logCtx, ...mergeResumedCounters(before, counters), issues: quality?.issues.length ?? null, ...(pageReader && pageCounts(pageReader.stats)) });
  } catch (err) {
    const { message } = reportError('catalog_import.failed', err, logCtx);
    await finish({ status: 'error', error_message: message });
  }
}
