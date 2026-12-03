import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { addToMemory, removeFromMemory } from '@/lib/documents/generatedDocuments';
import { reportError } from '@/lib/reportError';

export const maxDuration = 120;

// Ajoute un document généré à la mémoire d'un corpus : il devient l'un de
// ses documents, cité dans les réponses comme les autres.
export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const chatbotId = typeof body?.chatbotId === 'string' ? body.chatbotId : '';
  if (!chatbotId) return NextResponse.json({ error: 'Choisissez un corpus.' }, { status: 400 });

  try {
    await addToMemory(supabase, params.id, chatbotId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const { message } = reportError('generated_doc.add_memory_failed', err, { id: params.id, chatbotId });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  try {
    await removeFromMemory(supabase, params.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const { message } = reportError('generated_doc.remove_memory_failed', err, { id: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
