import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { parseBulkIds } from '@/lib/lists/batches';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

const ACTIONS = ['done', 'pending', 'delete'] as const;

// Actions sélectionnées de la page Actions (roadmap V2 P6.44) : terminer, remettre à faire ou supprimer ; RLS limite aux membres.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const org = await getCurrentOrg();
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 });

  const body = await request.json().catch(() => null);
  const action = ACTIONS.find((a) => a === body?.action);
  const parsed = parseBulkIds(body?.ids);
  if (!action || 'error' in parsed) {
    return NextResponse.json({ error: 'error' in parsed ? parsed.error : 'Action inconnue.' }, { status: 400 });
  }

  const table = supabase.from('tasks');
  const { data, error } = await (action === 'delete' ? table.delete() : table.update({ status: action }))
    .eq('organization_id', org.id)
    .in('id', parsed.ids)
    .select('id');
  if (error) {
    const { message } = reportDbError('tasks.bulk_failed', error, { orgId: org.id, action, count: parsed.ids.length });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  logInfo('tasks.bulk', { orgId: org.id, action, count: data?.length ?? 0 });
  return NextResponse.json({ count: data?.length ?? 0 });
}
