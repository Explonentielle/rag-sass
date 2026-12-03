import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessToken } from '@/lib/connectors/connections';
import { isConnectionProvider } from '@/lib/connectors/oauthProviders';
import { BROWSABLE_SOURCES, listItems } from '@/lib/connectors/connectorSources';
import { checkConnectorAccess } from '@/lib/connectors/connectorAccess';
import { reportError } from '@/lib/reportError';

export const dynamic = 'force-dynamic';

// Parcourt les fichiers (OneDrive, Dropbox) ou les pages (Notion) d'un compte
// connecté, pour choisir quoi importer dans un corpus.
export async function GET(request: Request, { params: paramsPromise }: { params: Promise<{ provider: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const provider = params.provider;
  if (!isConnectionProvider(provider) || !BROWSABLE_SOURCES[provider]) {
    return NextResponse.json({ error: 'Connecteur inconnu.' }, { status: 404 });
  }

  const access = await checkConnectorAccess({ manage: false });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  const url = new URL(request.url);
  const folderId = url.searchParams.get('folder') || null;
  const query = url.searchParams.get('q')?.trim().slice(0, 200) || null;

  try {
    const token = await getAccessToken(getAdminClient(), access.org.id, provider, 'files_read');
    const items = await listItems(provider, token, { folderId, query });
    // Dossiers d'abord, puis par nom.
    items.sort((a, b) => (a.kind === 'folder') === (b.kind === 'folder') ? a.name.localeCompare(b.name, 'fr') : a.kind === 'folder' ? -1 : 1);
    return NextResponse.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const { message } = reportError('connector.items_failed', err, { provider, orgId: access.org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
