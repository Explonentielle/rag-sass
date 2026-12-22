import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseCatalogFields, saveCatalogFields } from '@/lib/catalog/catalogFields';
import { refreshOrQueueFacets } from '@/lib/catalog/facetsJob';
import { getAdminClient } from '@/lib/supabase/admin';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';
import { CATALOG_PLAN_ERROR, catalogAllowedFor } from '@/lib/catalog/catalogAccess';

// Champs du catalogue d'un corpus (roadmap V2 P3.1 bis) : enregistrés, puis
// les critères de tous ses documents sont recalculés dans Elasticsearch, sans
// relire les textes ni recalculer les vecteurs.
export const maxDuration = 300;

export async function PUT(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const fields = parseCatalogFields(body?.fields);
  if (!fields) return NextResponse.json({ error: 'Champs du catalogue invalides.' }, { status: 400 });

  // RLS : un corpus d'une autre organisation n'est jamais trouvé.
  const { data: chatbot } = await supabase.from('chatbots').select('id, organization_id').eq('id', id).maybeSingle();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
  // Vider les champs reste possible sur tout palier ; en régler fait du corpus un catalogue.
  if (fields.length > 0 && !(await catalogAllowedFor(supabase, chatbot.organization_id))) {
    return NextResponse.json({ error: CATALOG_PLAN_ERROR }, { status: 403 });
  }

  if (!(await saveCatalogFields(supabase, chatbot.id, fields))) {
    return NextResponse.json({ error: 'Les champs n’ont pas pu être enregistrés.' }, { status: 500 });
  }

  try {
    // Accès vérifié ci-dessus (RLS) : client serveur pour la mise en file d'un gros recalcul (audit du 2026-12-22).
    const refreshed = await refreshOrQueueFacets(getAdminClient(), { organizationId: chatbot.organization_id, chatbotId: chatbot.id }, fields);
    logInfo('catalog_fields.saved', { chatbotId: chatbot.id, fields: fields.length, ...refreshed });
    return NextResponse.json({ fields, ...refreshed });
  } catch (err) {
    const { message } = reportError('catalog_fields.refresh_failed', err, { chatbotId: chatbot.id });
    return NextResponse.json({ error: `Champs enregistrés, mais les critères des documents n’ont pas été recalculés. ${message}` }, { status: 500 });
  }
}
