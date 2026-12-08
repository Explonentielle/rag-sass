import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';
import { deleteDocuments, parseDocumentIds } from '@/lib/documents/deleteDocuments';
import { logInfo } from '@/lib/logger';

// Suppression de plusieurs documents sélectionnés (pages Documents et
// Connaissances). Les règles RLS limitent la lecture aux documents de
// l'organisation de l'utilisateur : un identifiant étranger n'est jamais trouvé.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = parseDocumentIds(body?.documentIds);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { data, error } = await supabase.from('documents').select('id, storage_path, chatbot_id').in('id', parsed.ids);
  if (error) {
    const { message } = reportDbError('documents.bulk_delete_lookup_failed', error, { count: parsed.ids.length });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { deleted, failed } = await deleteDocuments(supabase, data ?? []);
  logInfo('documents.bulk_deleted', { requested: parsed.ids.length, deleted: deleted.length, failed: failed.length });
  return NextResponse.json({ deleted: deleted.length, failed: failed.length + (parsed.ids.length - (data ?? []).length) });
}
