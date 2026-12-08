import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { startCatalogImport } from '@/lib/catalog/importJobs';
import { logInfo } from '@/lib/logger';

// Import de catalogue, étape 2 : une fois le fichier déposé, la tâche passe en
// file ; le travailleur du VPS (scripts/import-worker.mts) la traite.
export async function POST(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const { data: job } = await supabase.from('import_jobs').select('*').eq('id', id).maybeSingle();
  if (!job) return NextResponse.json({ error: 'Import introuvable.' }, { status: 404 });

  const started = await startCatalogImport(supabase, job);
  if (!started.ok) return NextResponse.json({ error: started.error }, { status: 400 });
  logInfo('catalog_import.queued', { jobId: job.id, chatbotId: job.chatbot_id });
  return NextResponse.json({ ok: true });
}
