import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { encryptText } from '@/lib/crypto';
import {
  connectorRedirectUri,
  exchangeCode,
  fetchAccountLabel,
  getProviderConfig,
  grantedPermissions,
  isConnectionProvider,
  isPermanentToken,
} from '@/lib/connectors/oauthProviders';
import { normalizePermissions } from '@/lib/connectors/connectorPermissions';
import { appOrigin, checkConnectorAccess, oauthStateCookie } from '@/lib/connectors/connectorAccess';
import { logError, logInfo, logWarn } from '@/lib/logger';

export const dynamic = 'force-dynamic';

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// Retour de l'écran de consentement : vérifie la demande, échange le code
// contre les jetons et enregistre le jeton chiffré.
export async function GET(request: Request, { params: paramsPromise }: { params: Promise<{ provider: string }> }) {
  const params = await paramsPromise;
  const origin = appOrigin(request);
  const provider = params.provider;
  const url = new URL(request.url);
  const done = (status: string) => {
    const response = NextResponse.redirect(
      `${origin}/dashboard/connecteurs?connexion=${status}&fournisseur=${encodeURIComponent(provider)}`
    );
    response.cookies.set(oauthStateCookie(provider), '', { path: '/api/connectors', maxAge: 0 });
    return response;
  };

  if (!isConnectionProvider(provider)) return done('erreur');
  // L'utilisateur a refusé sur l'écran du fournisseur.
  if (url.searchParams.get('error')) return done('annule');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const config = getProviderConfig(provider);
  if (!config) return done('indisponible');

  const stored = (await cookies()).get(oauthStateCookie(provider))?.value ?? '';
  const [nonce, organizationId, requestedList] = stored.split('.');
  const requested = normalizePermissions(provider, (requestedList ?? '').split(','));
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code');
  if (!nonce || !organizationId || !code || !sameToken(nonce, state)) {
    logWarn('connector_connect.state_mismatch', { provider, userId: user.id });
    return done('erreur');
  }

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok || access.org.id !== organizationId) return done('interdit');

  try {
    const tokens = await exchangeCode(config, code, connectorRedirectUri(origin, provider));
    const secret = isPermanentToken(provider) ? tokens.accessToken : tokens.refreshToken;
    if (!secret) {
      logWarn('connector_connect.no_refresh_token', { provider, orgId: organizationId });
      return done('erreur');
    }
    const accountEmail = await fetchAccountLabel(provider, tokens);
    const permissions = grantedPermissions(provider, tokens.scopes, requested);
    if (permissions.length === 0) return done('aucun-droit');

    // Pas de révocation de l'ancien jeton en cas de reconnexion : pour un même
    // compte, révoquer peut annuler toute l'autorisation, y compris le jeton
    // qui vient d'être émis.
    const { error } = await getAdminClient()
      .from('connections')
      .upsert(
        {
          organization_id: organizationId,
          provider,
          account_email: accountEmail,
          scopes: tokens.scopes,
          permissions,
          refresh_token: encryptText(secret),
          created_by: user.id,
        },
        { onConflict: 'organization_id,provider' }
      );
    if (error) throw new Error(error.message);

    logInfo('connector_connect.connected', { provider, orgId: organizationId, permissions });
    // Le fournisseur peut accorder moins que demandé (cases décochées sur son écran).
    return done(permissions.length < requested.length ? 'partiel' : 'connecte');
  } catch (err) {
    logError('connector_connect.failed', {
      provider,
      orgId: organizationId,
      error: err instanceof Error ? err.message : String(err),
    });
    return done('erreur');
  }
}
