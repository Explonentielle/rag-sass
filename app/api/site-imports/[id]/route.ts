import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { cancelSiteImport, SITE_IMPORT_COLUMNS } from '@/lib/documents/siteImports';
import { reportError } from '@/lib/reportError';

// Avancement d'un import de pages et arrêt ; la lecture passe par le RLS dans les deux cas.
async function load(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }) };
  const { data } = await supabase.from('site_imports').select(SITE_IMPORT_COLUMNS).eq('id', id).maybeSingle();
  if (!data) return { response: NextResponse.json({ error: 'Import introuvable.' }, { status: 404 }) };
  return { siteImport: data };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await load((await params).id);
  return found.response ?? NextResponse.json({ siteImport: found.siteImport });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const found = await load(id);
    if (found.response) return found.response;
    const cancelled = await cancelSiteImport(getAdminClient(), id);
    if (!cancelled) return NextResponse.json({ error: 'Cet import est déjà terminé.' }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: reportError('site_import.cancel_failed', err).message }, { status: 500 });
  }
}
