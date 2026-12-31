import { NextResponse } from 'next/server';
import { questionKey } from '@/lib/dashboard/openQuestions';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';

// Question sans réponse écartée ou rétablie (roadmap V2 P6.49) ; la RLS limite aux corpus de l'organisation.

type Params = { params: Promise<{ id: string }> };

async function readRequest(request: Request, params: Params['params']) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }) };
  const question = (await request.json().catch(() => null))?.question;
  if (typeof question !== 'string' || !question.trim()) {
    return { error: NextResponse.json({ error: 'Question manquante.' }, { status: 400 }) };
  }
  return { supabase, row: { chatbot_id: id, question_key: questionKey(id, question) } };
}

export async function POST(request: Request, { params }: Params) {
  const read = await readRequest(request, params);
  if ('error' in read) return read.error;
  const { error } = await read.supabase.from('ignored_questions').upsert(read.row, { ignoreDuplicates: true });
  if (error) {
    const { message } = reportDbError('ignored_questions.insert_failed', error, { chatbotId: read.row.chatbot_id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, { params }: Params) {
  const read = await readRequest(request, params);
  if ('error' in read) return read.error;
  const { error } = await read.supabase.from('ignored_questions').delete().match(read.row);
  if (error) {
    const { message } = reportDbError('ignored_questions.delete_failed', error, { chatbotId: read.row.chatbot_id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
