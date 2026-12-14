import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';
import { parseDocumentIds } from '@/lib/documents/deleteDocuments';
import { trashDocuments } from '@/lib/documents/documentTrash';
import { logInfo } from '@/lib/logger';

// Mise à la corbeille de plusieurs documents sélectionnés (pages Documents et
// Connaissances, roadmap V2 P6.7). Les règles RLS limitent la lecture aux documents de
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

  const { data, error } = await supabase.from('documents').select('id').in('id', parsed.ids);
  if (error) {
    const { message } = reportDbError('documents.bulk_delete_lookup_failed', error, { count: parsed.ids.length });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { trashed, failed } = await trashDocuments(supabase, (data ?? []).map((d) => d.id), user.id);
  logInfo('documents.bulk_trashed', { requested: parsed.ids.length, trashed: trashed.length, failed: failed.length });
  return NextResponse.json({ deleted: trashed.length, failed: failed.length + (parsed.ids.length - (data ?? []).length) });
}
