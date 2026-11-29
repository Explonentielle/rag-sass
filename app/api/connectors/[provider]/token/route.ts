import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessToken } from '@/lib/connections';
import { checkConnectorAccess } from '@/lib/connectorAccess';
import { reportError } from '@/lib/reportError';

export const dynamic = 'force-dynamic';

// Jeton d'accès de courte durée pour le sélecteur de fichiers Google, ouvert
// dans le navigateur. Réservé à Google : les autres fournisseurs passent par
// la liste de fichiers côté serveur. Le jeton stocké ne quitte jamais le serveur.
export async function GET(_request: Request, { params }: { params: { provider: string } }) {
  if (params.provider !== 'google') return NextResponse.json({ error: 'Non disponible.' }, { status: 404 });

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const access = await checkConnectorAccess({ manage: false });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  try {
    const accessToken = await getAccessToken(getAdminClient(), access.org.id, 'google', 'files_read');
    return NextResponse.json({ accessToken }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const { message } = reportError('connector.token_failed', err, { orgId: access.org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
