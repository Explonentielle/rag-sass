import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { disconnect, restrictPermissions } from '@/lib/connectors/connections';
import { normalizePermissions } from '@/lib/connectors/connectorPermissions';
import { isConnectionProvider } from '@/lib/connectors/oauthProviders';
import { checkConnectorAccess } from '@/lib/connectors/connectorAccess';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Déconnecte un compte : révoque l'autorisation chez le fournisseur puis
// supprime le jeton. Les documents déjà importés restent dans leurs corpus,
// mais ne sont plus mis à jour ; un agenda déconnecté n'est plus consulté.
export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ provider: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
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

// Retire des droits à un compte connecté, sans repasser par le fournisseur
// (docs/roadmap.md item 83). Ajouter un droit passe par une nouvelle
// autorisation : /api/connectors/[provider]/start.
export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ provider: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  if (!isConnectionProvider(params.provider)) return NextResponse.json({ error: 'Connecteur inconnu.' }, { status: 404 });

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  const body = await request.json().catch(() => null);
  const requested = normalizePermissions(params.provider, Array.isArray(body?.permissions) ? body.permissions : []);

  try {
    const permissions = await restrictPermissions(getAdminClient(), access.org.id, params.provider, requested);
    // Sans droit de lecture de l'agenda, les corpus ne peuvent plus le consulter.
    if (!permissions.includes('calendar_read')) {
      await getAdminClient()
        .from('chatbots')
        .update({ calendar_provider: null })
        .eq('organization_id', access.org.id)
        .eq('calendar_provider', params.provider);
    }
    logInfo('connector_connect.permissions_restricted', { provider: params.provider, orgId: access.org.id, permissions });
    return NextResponse.json({ permissions });
  } catch (err) {
    const { message } = reportError('connector_connect.restrict_failed', err, { provider: params.provider });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
