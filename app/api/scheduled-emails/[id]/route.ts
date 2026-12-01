import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';

// Annule un envoi planifié qui n'est pas encore parti.
export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const { data, error } = await supabase
    .from('scheduled_emails')
    .update({ status: 'cancelled' })
    .eq('id', params.id)
    .eq('status', 'scheduled')
    .select('id')
    .maybeSingle();
  if (error) {
    const { message } = reportDbError('scheduled_email.cancel_failed', error, { id: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!data) return NextResponse.json({ error: 'Envoi introuvable ou déjà parti.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
