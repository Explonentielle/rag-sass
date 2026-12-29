import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseBulkIds } from '@/lib/lists/batches';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Suppression de prospects sélectionnés dans l'onglet du corpus (roadmap V2 P6.44) ; RLS (leads_delete) limite à l'organisation.
export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = parseBulkIds(body?.ids);
  if (body?.action !== 'delete' || 'error' in parsed) {
    return NextResponse.json({ error: 'error' in parsed ? parsed.error : 'Action inconnue.' }, { status: 400 });
  }

  const { data, error } = await supabase.from('leads').delete().eq('chatbot_id', params.id).in('id', parsed.ids).select('id');
  if (error) {
    const { message } = reportDbError('leads.bulk_delete_failed', error, { chatbotId: params.id, count: parsed.ids.length });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  logInfo('leads.bulk_deleted', { userId: user.id, chatbotId: params.id, count: data?.length ?? 0 });
  return NextResponse.json({ count: data?.length ?? 0 });
}
