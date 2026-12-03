import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { addToMemory, removeFromMemory } from '@/lib/documents/generatedDocuments';
import { reportDbError, reportError } from '@/lib/reportError';

const MAX_CONTENT_CHARS = 100_000;

// Modifie le titre ou le contenu d'un document généré. S'il est dans la
// mémoire d'un corpus, celle-ci est mise à jour.
export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const update: { title?: string; content?: string; updated_at: string } = { updated_at: new Date().toISOString() };
  if (typeof body?.title === 'string') {
    const title = body.title.trim().slice(0, 200);
    if (!title) return NextResponse.json({ error: 'Le titre ne peut pas être vide.' }, { status: 400 });
    update.title = title;
  }
  if (typeof body?.content === 'string') {
    if (body.content.length > MAX_CONTENT_CHARS) {
      return NextResponse.json({ error: 'Document trop long.' }, { status: 400 });
    }
    update.content = body.content;
  }
  if (!update.title && update.content === undefined) {
    return NextResponse.json({ error: 'Aucune modification fournie.' }, { status: 400 });
  }

  const { data: doc, error } = await supabase
    .from('generated_documents')
    .update(update)
    .eq('id', params.id)
    .select('id, memory_document_id')
    .maybeSingle();
  if (error) {
    const { message } = reportDbError('generated_doc.update_failed', error, { id: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!doc) return NextResponse.json({ error: 'Document introuvable.' }, { status: 404 });

  if (doc.memory_document_id) {
    const { data: memory } = await supabase.from('documents').select('chatbot_id').eq('id', doc.memory_document_id).maybeSingle();
    if (memory) {
      try {
        await addToMemory(supabase, doc.id, memory.chatbot_id);
      } catch (err) {
        const { message } = reportError('generated_doc.memory_refresh_failed', err, { id: doc.id });
        return NextResponse.json({ ok: true, warning: message });
      }
    }
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  try {
    // Le retirer aussi de la mémoire : un document supprimé ne doit plus être cité.
    await removeFromMemory(supabase, params.id);
  } catch (err) {
    const { message } = reportError('generated_doc.memory_remove_failed', err, { id: params.id });
    return NextResponse.json({ error: message }, { status: 500 });
  }
  const { error } = await supabase.from('generated_documents').delete().eq('id', params.id);
  if (error) {
    const { message } = reportDbError('generated_doc.delete_failed', error, { id: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
