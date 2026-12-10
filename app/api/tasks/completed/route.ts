import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Suppression groupée des actions terminées de l'organisation courante
// (roadmap V2 P6.8) ; RLS limite aux organisations du membre.
export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const org = await getCurrentOrg();
  if (!org) return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 });

  const { data, error } = await supabase.from('tasks').delete().eq('organization_id', org.id).eq('status', 'done').select('id');
  if (error) {
    const { message } = reportDbError('tasks.clear_done_failed', error, { orgId: org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  logInfo('tasks.done_cleared', { orgId: org.id, count: data?.length ?? 0 });
  return NextResponse.json({ count: data?.length ?? 0 });
}
