import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { removeFromMemory } from '@/lib/documents/generatedDocuments';
import { parseBulkIds } from '@/lib/lists/batches';
import { reportDbError, reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

export const maxDuration = 60;
const PARALLEL = 5;

// Suppression de documents générés sélectionnés (roadmap V2 P6.44) : chacun quitte aussi la mémoire de son corpus.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = parseBulkIds(body?.documentIds);
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { data: docs, error: readError } = await supabase.from('generated_documents').select('id, memory_document_id').in('id', parsed.ids);
  if (readError) {
    const { message } = reportDbError('generated_docs.bulk_lookup_failed', readError, { count: parsed.ids.length });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const removable = (docs ?? []).filter((d) => !d.memory_document_id).map((d) => d.id);
  const inMemory = (docs ?? []).filter((d) => d.memory_document_id);
  for (let i = 0; i < inMemory.length; i += PARALLEL) {
    await Promise.all(
      inMemory.slice(i, i + PARALLEL).map(async ({ id }) => {
        try {
          await removeFromMemory(supabase, id);
          removable.push(id);
        } catch (err) {
          reportError('generated_doc.memory_remove_failed', err, { id });
        }
      })
    );
  }

  let deleted = 0;
  if (removable.length > 0) {
    const { data, error } = await supabase.from('generated_documents').delete().in('id', removable).select('id');
    if (error) {
      const { message } = reportDbError('generated_docs.bulk_delete_failed', error, { count: removable.length });
      return NextResponse.json({ error: message }, { status: 400 });
    }
    deleted = data?.length ?? 0;
  }
  logInfo('generated_docs.bulk_deleted', { requested: parsed.ids.length, deleted });
  return NextResponse.json({ deleted, failed: parsed.ids.length - deleted });
}
