import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { listNotionDestinations } from '@/lib/connectors/cloudExports';
import { checkConnectorAccess } from '@/lib/connectors/connectorAccess';
import { reportError } from '@/lib/reportError';

export const dynamic = 'force-dynamic';

// Pages et bases Notion où enregistrer un document généré (docs/roadmap.md item 83).
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const access = await checkConnectorAccess({ manage: false });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  const query = new URL(request.url).searchParams.get('q')?.trim().slice(0, 200) || null;
  try {
    const destinations = await listNotionDestinations(getAdminClient(), access.org.id, query);
    return NextResponse.json({ destinations }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const { message } = reportError('generated_doc.notion_destinations_failed', err, { orgId: access.org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
