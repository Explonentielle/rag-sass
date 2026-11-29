import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { disconnect } from '@/lib/connections';
import { isConnectionProvider } from '@/lib/oauthProviders';
import { checkConnectorAccess } from '@/lib/connectorAccess';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Déconnecte un compte : révoque l'autorisation chez le fournisseur puis
// supprime le jeton. Les documents déjà importés restent dans leurs corpus,
// mais ne sont plus mis à jour ; un agenda déconnecté n'est plus consulté.
export async function DELETE(_request: Request, { params }: { params: { provider: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  if (!isConnectionProvider(params.provider)) return NextResponse.json({ error: 'Connecteur inconnu.' }, { status: 404 });

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  try {
    await disconnect(getAdminClient(), access.org.id, params.provider);
    // Les corpus qui utilisaient cet agenda n'en ont plus.
    await getAdminClient()
      .from('chatbots')
      .update({ calendar_provider: null })
      .eq('organization_id', access.org.id)
      .eq('calendar_provider', params.provider);
    logInfo('connector_connect.disconnected', { provider: params.provider, orgId: access.org.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const { message } = reportError('connector_connect.disconnect_failed', err, { provider: params.provider });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
