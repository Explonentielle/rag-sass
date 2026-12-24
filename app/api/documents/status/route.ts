import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseStatusIds } from '@/lib/documents/statusPolling';

// État de plusieurs documents en une requête (lib/documents/statusPolling.ts), au lieu d'une requête par document.
// RLS (documents_select, par organisation) : un identifiant d'une autre organisation n'est simplement pas renvoyé.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const ids = parseStatusIds(body?.ids);
  if (!ids) return NextResponse.json({ error: 'ids doit être une liste de 1 à 200 identifiants.' }, { status: 400 });

  const { data, error } = await supabase.from('documents').select('id, status').in('id', ids);
  if (error) return NextResponse.json({ error: 'Lecture impossible pour le moment.' }, { status: 500 });

  const statuses: Record<string, string> = {};
  for (const row of data ?? []) statuses[row.id] = row.status;
  return NextResponse.json({ statuses });
}
