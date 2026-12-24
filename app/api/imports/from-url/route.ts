import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { acceptsCatalog, describeImportJob } from '@/lib/catalog/importJobs';
import { importCatalogFromAddress } from '@/lib/catalog/importFromAddress';

export const maxDuration = 60;

// Flux produits récupéré depuis son adresse (roadmap V2 P3.18) : la route le
// télécharge (protections SSRF des pages web), le dépose dans Storage, puis
// l'import suit le même chemin qu'un fichier envoyé (travailleur du VPS).
// Une boutique Shopify ou WooCommerce (roadmap V2 P3.22) est seulement sondée
// ici : le travailleur lit tout son catalogue, page par page.

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const chatbotId = typeof body?.chatbotId === 'string' ? body.chatbotId : '';
  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!chatbotId || !rawUrl) return NextResponse.json({ error: 'chatbotId et url sont requis.' }, { status: 400 });

  // RLS : un corpus d'une autre organisation n'est jamais trouvé.
  const { data: chatbot } = await supabase.from('chatbots').select('id, organization_id, use_case').eq('id', chatbotId).maybeSingle();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
  if (!acceptsCatalog(chatbot.use_case)) {
    return NextResponse.json({ error: 'Un corpus d’analyse de documents n’accepte pas de catalogue.' }, { status: 400 });
  }

  // Client serveur pour le dépôt (migration 0061 : pas de dépôt direct), corpus vérifié ci-dessus.
  const result = await importCatalogFromAddress(getAdminClient(), {
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    url: rawUrl,
    createdBy: user.id,
    confirmFields: true,
    removeMissing: body?.removeMissing === true,
    readProductPages: body?.readProductPages === true,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const { job, shop, detected } = result;
  return NextResponse.json({ job, summary: describeImportJob(job), shop, detected });
}
