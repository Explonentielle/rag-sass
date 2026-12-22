import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CATALOG_FIELDS_MAX, fieldForColumn, parseCatalogFields, saveCatalogFields, type CatalogField } from '@/lib/catalog/catalogFields';
import { refreshOrQueueFacets } from '@/lib/catalog/facetsJob';
import { getAdminClient } from '@/lib/supabase/admin';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Colonnes nouvelles d'un réimport (roadmap V2 P3.9) : ajoutées à la fin des
// champs du corpus, puis les critères de ses documents sont recalculés.
export const maxDuration = 300;

export async function POST(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  // RLS : un import ou un corpus d'une autre organisation n'est jamais trouvé.
  const { data: job } = await supabase.from('import_jobs').select('*').eq('id', id).maybeSingle();
  if (!job?.new_fields?.length) return NextResponse.json({ error: 'Aucune colonne nouvelle à ajouter.' }, { status: 404 });
  const { data: chatbot } = await supabase.from('chatbots').select('id, organization_id, catalog_fields').eq('id', job.chatbot_id).maybeSingle();
  if (!chatbot) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });

  const current: CatalogField[] = chatbot.catalog_fields ?? [];
  const proposed: CatalogField[] = job.new_fields;
  const added = proposed.filter((f) => !f.columns.some((column) => fieldForColumn(current, column)));
  const fields = parseCatalogFields([...current, ...added].slice(0, CATALOG_FIELDS_MAX));
  if (!fields) return NextResponse.json({ error: 'Champs du catalogue invalides.' }, { status: 400 });
  if (!(await saveCatalogFields(supabase, chatbot.id, fields))) {
    return NextResponse.json({ error: 'Les champs n’ont pas pu être enregistrés.' }, { status: 500 });
  }
  await supabase.from('import_jobs').update({ new_fields: null }).eq('id', job.id);

  try {
    const refreshed = await refreshOrQueueFacets(getAdminClient(), { organizationId: chatbot.organization_id, chatbotId: chatbot.id }, fields);
    logInfo('catalog_import.fields_added', { jobId: job.id, chatbotId: chatbot.id, added: added.length, ...refreshed });
    return NextResponse.json({ fields, added: added.map((f) => f.label) });
  } catch (err) {
    const { message } = reportError('catalog_import.fields_added_refresh_failed', err, { chatbotId: chatbot.id });
    return NextResponse.json({ error: `Champs ajoutés, mais les critères des documents n’ont pas été recalculés. ${message}` }, { status: 500 });
  }
}
