import { NextResponse } from 'next/server';
import { isLeadStatus, validateCard } from '@/lib/agent/leadCard';
import { encryptText } from '@/lib/crypto';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';

// Fiche prospect (roadmap V2 P6.38) ; RLS (leads_update, migration 0083) limite aux membres et aux colonnes de la fiche.
export async function PATCH(request: Request, { params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = validateCard(body?.card);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (!isLeadStatus(body?.status)) return NextResponse.json({ error: 'Suivi inconnu.' }, { status: 400 });

  const { data, error } = await supabase
    .from('leads')
    .update({ card: encryptText(JSON.stringify(parsed.card)), status: body.status, card_updated_at: new Date().toISOString() })
    .eq('id', leadId)
    .select('id')
    .maybeSingle();
  if (error) {
    const { message } = reportDbError('leads.card_save_failed', error, { leadId });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (!data) return NextResponse.json({ error: 'Prospect introuvable.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
