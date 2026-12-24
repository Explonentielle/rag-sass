import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { restoreMcpWrite } from '@/lib/mcp/restoreWrite';

// Restaure l'ancienne valeur d'une écriture MCP (journal, migration 0066) : comportement, réglages, champs du catalogue ou document.
// La relecture d'un document restauré se poursuit après la réponse.
export const maxDuration = 300;

export async function POST(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const result = await restoreMcpWrite(supabase, id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ message: result.message });
}
