import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { acceptsCatalog, describeImportJob, prepareCatalogImport, startCatalogImport } from '@/lib/catalog/importJobs';
import { catalogFilenameFromUrl } from '@/lib/catalog/parseCatalog';
import { fetchPublicFile, UnsupportedDocumentError } from '@/lib/rag/extract';
import { logInfo, logWarn } from '@/lib/logger';
import { CATALOG_FEED_MAX_BYTES, saveCatalogSource } from '@/lib/catalog/catalogSync';

export const maxDuration = 60;

// Flux produits récupéré depuis son adresse (roadmap V2 P3.18) : la route le
// télécharge (protections SSRF des pages web), le dépose dans Storage, puis
// l'import suit le même chemin qu'un fichier envoyé (travailleur du VPS).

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

  let file: Awaited<ReturnType<typeof fetchPublicFile>>;
  try {
    file = await fetchPublicFile(rawUrl, CATALOG_FEED_MAX_BYTES);
  } catch (err) {
    if (err instanceof UnsupportedDocumentError) return NextResponse.json({ error: err.message }, { status: 400 });
    logWarn('catalog_import.feed_fetch_failed', { chatbotId: chatbot.id });
    return NextResponse.json({ error: 'Le flux n’a pas pu être récupéré.' }, { status: 502 });
  }

  const filename = catalogFilenameFromUrl(file.url, file.contentType, file.buffer.subarray(0, 512).toString('utf-8'));
  if (!filename) {
    return NextResponse.json({ error: 'Format non reconnu : il faut un flux XML (Google Merchant, RSS), un JSON ou un CSV.' }, { status: 400 });
  }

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
    sourceUrl: rawUrl,
  });
  if (!prepared.ok) return NextResponse.json({ error: prepared.error }, { status: 400 });

  const { error: uploadError } = await admin.storage
    .from('documents')
    .upload(prepared.job.storage_path, file.buffer, { contentType: file.contentType || 'application/octet-stream' });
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
    url: rawUrl,
    filename,
    removeMissing,
    readProductPages: prepared.job.read_product_pages === true,
  });

  logInfo('catalog_import.feed_queued', { jobId: prepared.job.id, chatbotId: chatbot.id, format: prepared.job.file_format, bytes: file.buffer.byteLength });
  const job = { ...prepared.job, status: 'queued' as const };
  return NextResponse.json({ job, summary: describeImportJob(job) });
}
