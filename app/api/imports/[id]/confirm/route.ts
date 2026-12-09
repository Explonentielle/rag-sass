import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { confirmCatalogImport } from '@/lib/catalog/importJobs';
import { parseCatalogFields } from '@/lib/catalog/catalogFields';
import { logInfo } from '@/lib/logger';

// Import de catalogue, étape de confirmation (roadmap V2 P3.1 bis) : les champs
// proposés par l'analyse du fichier, corrigés ou non, deviennent ceux du
// corpus, puis l'import reprend sa place dans la file du travailleur.
export const maxDuration = 300;

export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const fields = parseCatalogFields(body?.fields);
  if (!fields) return NextResponse.json({ error: 'Champs du catalogue invalides.' }, { status: 400 });

  // RLS : un import d'une autre organisation n'est jamais trouvé.
  const { data: job } = await supabase.from('import_jobs').select('*').eq('id', id).maybeSingle();
  if (!job) return NextResponse.json({ error: 'Import introuvable.' }, { status: 404 });

  const confirmed = await confirmCatalogImport(supabase, job, fields);
  if (!confirmed.ok) return NextResponse.json({ error: confirmed.error }, { status: 400 });
  logInfo('catalog_import.fields_confirmed', { jobId: job.id, chatbotId: job.chatbot_id, fields: fields.length });
  return NextResponse.json({ ok: true });
}
