import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, ImportJobRow } from '@/types/database';
import { prepareCatalogImport, startCatalogImport } from '@/lib/catalog/importJobs';
import { fetchPublicFile, fetchShopJson, PageFetchError, readRobotsRules, UnsupportedDocumentError } from '@/lib/rag/extract';
import { CATALOG_FEED_MAX_BYTES, saveCatalogSource } from '@/lib/catalog/catalogSync';
import { resolveCatalogAddress } from '@/lib/catalog/catalogAddress';
import { SHOP_LABELS, shopFilename, shopPointer, type ShopPlatform } from '@/lib/catalog/shopImport';
import { systemClock } from '@/lib/catalog/productPages';
import { logInfo, logWarn } from '@/lib/logger';

// Import d'un catalogue par son adresse (flux P3.18, boutique P3.22), partagé par l'application et le serveur MCP
// (roadmap V2 P5.8). L'appelant a déjà vérifié l'accès au corpus : tout passe ici par le client serveur.

// Sonde d'une boutique : la requête a 60 s pour la page d'accueil, robots.txt et deux sondes.
const SHOP_PROBE_TIMEOUT_MS = 10_000;

export type AddressImportResult =
  | { ok: true; job: ImportJobRow; shop: ShopPlatform | null; detected: string | null }
  | { ok: false; status: 400 | 500 | 502; error: string };

export async function importCatalogFromAddress(
  admin: SupabaseClient<Database>,
  params: {
    organizationId: string;
    chatbotId: string;
    url: string;
    createdBy?: string | null;
    apiKeyId?: string | null;
    confirmFields?: boolean;
    removeMissing: boolean;
    readProductPages: boolean;
  }
): Promise<AddressImportResult> {
  const { organizationId, chatbotId, url: rawUrl, removeMissing, readProductPages } = params;
  const resolved = await resolveCatalogAddress(rawUrl, {
    fetchFile: (url) => fetchPublicFile(url, CATALOG_FEED_MAX_BYTES),
    // Erreur HTTP du site : peut-être une boutique dont la page d'accueil est protégée, sondée ensuite.
    userMessage: (err) => (err instanceof UnsupportedDocumentError && !(err instanceof PageFetchError) ? err.message : null),
    fetchJson: (url) => fetchShopJson(url, { timeoutMs: SHOP_PROBE_TIMEOUT_MS }),
    readRobots: readRobotsRules,
    clock: systemClock,
  });
  if (resolved.kind === 'error') {
    if (resolved.status === 502) logWarn('catalog_import.feed_fetch_failed', { chatbotId });
    return { ok: false, status: resolved.status, error: resolved.error };
  }
  const shop = resolved.kind === 'shop' ? resolved.source : null;
  // Boutique : un petit fichier qui la désigne tient lieu de catalogue, le travailleur y lit quelle boutique parcourir.
  const upload =
    resolved.kind === 'shop'
      ? { filename: shopFilename(resolved.source), content: shopPointer(resolved.source), contentType: 'application/json' }
      : { filename: resolved.filename, content: resolved.buffer, contentType: resolved.contentType || 'application/octet-stream' };
  const { filename } = upload;
  // Boutique : l'adresse gardée est celle de son catalogue, que le travailleur relit (import, reprise, mise à jour automatique).
  const sourceUrl = shop ? shop.url : rawUrl;

  const prepared = await prepareCatalogImport(admin, {
    organizationId,
    chatbotId,
    filename,
    createdBy: params.createdBy ?? null,
    apiKeyId: params.apiKeyId ?? null,
    confirmFields: params.confirmFields,
    removeMissing,
    readProductPages,
    sourceUrl,
  });
  if (!prepared.ok) return { ok: false, status: 400, error: prepared.error };

  const { error: uploadError } = await admin.storage
    .from('documents')
    .upload(prepared.job.storage_path, upload.content, { contentType: upload.contentType });
  if (uploadError) {
    await admin.from('import_jobs').update({ status: 'error', error_message: 'Le flux n’a pas pu être enregistré.' }).eq('id', prepared.job.id);
    return { ok: false, status: 500, error: 'Le flux n’a pas pu être enregistré.' };
  }

  const started = await startCatalogImport(admin, prepared.job);
  if (!started.ok) return { ok: false, status: 400, error: started.error };

  // Adresse et options gardées pour la mise à jour automatique (roadmap V2 P3.26), réglée ensuite dans l'écran Catalogue.
  await saveCatalogSource(admin, {
    organizationId,
    chatbotId,
    url: sourceUrl,
    filename,
    removeMissing,
    readProductPages: prepared.job.read_product_pages === true,
  });

  logInfo('catalog_import.feed_queued', { jobId: prepared.job.id, chatbotId, format: prepared.job.file_format, bytes: upload.content.byteLength, shop: shop?.platform ?? null });
  return {
    ok: true,
    job: { ...prepared.job, status: 'queued' },
    shop: shop?.platform ?? null,
    // Montré sous l'import pendant toute sa durée : le client voit ce qui a été reconnu avant la confirmation des champs.
    detected: shop
      ? `Boutique ${SHOP_LABELS[shop.platform]} détectée (${new URL(shop.url).hostname}) : Corpus.ai lit tout son catalogue, page par page, sans application ni clé.`
      : null,
  };
}
