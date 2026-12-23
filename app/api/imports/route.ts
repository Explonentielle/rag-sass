import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { acceptsCatalog, prepareCatalogImport } from '@/lib/catalog/importJobs';
import { logInfo } from '@/lib/logger';

// Import de catalogue (docs/roadmap.md item 105), étape 1 : crée la tâche et
// une adresse d'envoi signée ; le navigateur dépose le fichier directement
// dans Storage, sans passer par cette route (aucune limite de taille ici).
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const chatbotId = typeof body?.chatbotId === 'string' ? body.chatbotId : '';
  const filename = typeof body?.filename === 'string' ? body.filename.trim().slice(0, 200) : '';
  const removeMissing = body?.removeMissing === true;
  const readProductPages = body?.readProductPages === true;
  if (!chatbotId || !filename) return NextResponse.json({ error: 'chatbotId et filename sont requis.' }, { status: 400 });

  // RLS : un corpus d'une autre organisation n'est jamais trouvé.
  const { data: chatbot } = await supabase.from('chatbots').select('id, organization_id, use_case').eq('id', chatbotId).maybeSingle();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
  if (!acceptsCatalog(chatbot.use_case)) {
    return NextResponse.json({ error: 'Un corpus d’analyse de documents n’accepte pas de catalogue.' }, { status: 400 });
  }

  // Adresse d'envoi signée par le client serveur (migration 0061 : pas de dépôt direct), corpus vérifié ci-dessus.
  const prepared = await prepareCatalogImport(getAdminClient(), {
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    filename,
    createdBy: user.id,
    confirmFields: true,
    removeMissing,
    readProductPages,
  });
  if (!prepared.ok) return NextResponse.json({ error: prepared.error }, { status: 400 });

  logInfo('catalog_import.prepared', { jobId: prepared.job.id, chatbotId: chatbot.id, format: prepared.job.file_format });
  return NextResponse.json({ job: prepared.job, upload: { path: prepared.upload.path, token: prepared.upload.token } });
}
