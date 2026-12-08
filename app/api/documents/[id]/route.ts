import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { deleteDocument } from '@/lib/documents/deleteDocument';

// Polled by DocumentUploader while a document is being processed in the
// background (see waitUntil in app/api/documents/upload/route.ts).
export async function GET(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const { data: document, error } = await supabase
    .from('documents')
    .select('id, status, error_message, chunk_count')
    .eq('id', params.id)
    .single();

  if (error || !document) {
    return NextResponse.json({ error: 'Document introuvable.' }, { status: 404 });
  }

  return NextResponse.json({ document });
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  // RLS (documents_select: scoped via chatbots.organization_id) enforces
  // tenant scoping — a documentId from another org simply won't be found.
  const { data: document, error: fetchError } = await supabase
    .from('documents')
    .select('id, storage_path, chatbot_id')
    .eq('id', params.id)
    .single();

  if (fetchError || !document) {
    return NextResponse.json({ error: 'Document introuvable.' }, { status: 404 });
  }

  const deleted = await deleteDocument(supabase, document);
  if (!deleted.ok) {
    const { message } = reportDbError('document.delete_failed', deleted.error, { documentId: document.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
