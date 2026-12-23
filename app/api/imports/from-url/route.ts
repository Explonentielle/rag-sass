import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { acceptsCatalog, describeImportJob, prepareCatalogImport, startCatalogImport } from '@/lib/catalog/importJobs';
import { fetchPublicFile, fetchShopJson, PageFetchError, readRobotsRules, UnsupportedDocumentError } from '@/lib/rag/extract';
import { logInfo, logWarn } from '@/lib/logger';
import { CATALOG_FEED_MAX_BYTES, saveCatalogSource } from '@/lib/catalog/catalogSync';
import { resolveCatalogAddress } from '@/lib/catalog/catalogAddress';
import { SHOP_LABELS, shopFilename, shopPointer } from '@/lib/catalog/shopImport';
import { systemClock } from '@/lib/catalog/productPages';

export const maxDuration = 60;

// Flux produits récupéré depuis son adresse (roadmap V2 P3.18) : la route le
// télécharge (protections SSRF des pages web), le dépose dans Storage, puis
// l'import suit le même chemin qu'un fichier envoyé (travailleur du VPS).
// Une boutique Shopify ou WooCommerce (roadmap V2 P3.22) est seulement sondée
// ici : le travailleur lit tout son catalogue, page par page.

// Sonde d'une boutique : la route a 60 s pour la page d'accueil, robots.txt et deux sondes.
const SHOP_PROBE_TIMEOUT_MS = 10_000;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const chatbotId = typeof body?.chatbotId === 'string' ? body.chatbotId : '';
  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
  const removeMissing = body?.removeMissing === true;
  const readProductPages = body?.readProductPages === true;
  if (!chatbotId || !rawUrl) return NextResponse.json({ error: 'chatbotId et url sont requis.' }, { status: 400 });

  // RLS : un corpus d'une autre organisation n'est jamais trouvé.
  const { data: chatbot } = await supabase.from('chatbots').select('id, organization_id, use_case').eq('id', chatbotId).maybeSingle();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
  if (!acceptsCatalog(chatbot.use_case)) {
    return NextResponse.json({ error: 'Un corpus d’analyse de documents n’accepte pas de catalogue.' }, { status: 400 });
  }

  const resolved = await resolveCatalogAddress(rawUrl, {
    fetchFile: (url) => fetchPublicFile(url, CATALOG_FEED_MAX_BYTES),
    // Erreur HTTP du site : peut-être une boutique dont la page d'accueil est protégée, sondée ensuite.
    userMessage: (err) => (err instanceof UnsupportedDocumentError && !(err instanceof PageFetchError) ? err.message : null),
    fetchJson: (url) => fetchShopJson(url, { timeoutMs: SHOP_PROBE_TIMEOUT_MS }),
    readRobots: readRobotsRules,
    clock: systemClock,
  });
  if (resolved.kind === 'error') {
    if (resolved.status === 502) logWarn('catalog_import.feed_fetch_failed', { chatbotId: chatbot.id });
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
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

  // Client serveur pour le dépôt (migration 0061 : pas de dépôt direct), corpus vérifié ci-dessus.
  const admin = getAdminClient();
  const prepared = await prepareCatalogImport(admin, {
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    filename,
    createdBy: user.id,
    confirmFields: true,
    removeMissing,
    readProductPages,
    sourceUrl,
  });
  if (!prepared.ok) return NextResponse.json({ error: prepared.error }, { status: 400 });

  const { error: uploadError } = await admin.storage
    .from('documents')
    .upload(prepared.job.storage_path, upload.content, { contentType: upload.contentType });
  if (uploadError) {
    await admin.from('import_jobs').update({ status: 'error', error_message: 'Le flux n’a pas pu être enregistré.' }).eq('id', prepared.job.id);
    return NextResponse.json({ error: 'Le flux n’a pas pu être enregistré.' }, { status: 500 });
  }

  const started = await startCatalogImport(admin, prepared.job);
  if (!started.ok) return NextResponse.json({ error: started.error }, { status: 400 });

  // Adresse et options gardées pour la mise à jour automatique (roadmap V2 P3.26), réglée ensuite dans l'écran Catalogue.
  await saveCatalogSource(admin, {
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    url: sourceUrl,
    filename,
    removeMissing,
    readProductPages: prepared.job.read_product_pages === true,
  });

  logInfo('catalog_import.feed_queued', { jobId: prepared.job.id, chatbotId: chatbot.id, format: prepared.job.file_format, bytes: upload.content.byteLength, shop: shop?.platform ?? null });
  const job = { ...prepared.job, status: 'queued' as const };
  // Montré sous l'import pendant toute sa durée : le client voit ce qui a été reconnu avant la confirmation des champs.
  const detected = shop
    ? `Boutique ${SHOP_LABELS[shop.platform]} détectée (${new URL(shop.url).hostname}) : Corpus.ai lit tout son catalogue, page par page, sans application ni clé.`
    : null;
  return NextResponse.json({ job, summary: describeImportJob(job), shop: shop?.platform ?? null, detected });
}
