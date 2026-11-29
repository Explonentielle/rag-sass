import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { encryptText } from '@/lib/crypto';
import { exchangeGoogleCode, fetchGoogleEmail, getGoogleConfig, googleRedirectUri } from '@/lib/googleOAuth';
import { appOrigin, checkConnectorAccess, GOOGLE_STATE_COOKIE } from '@/lib/connectorAccess';
import { logError, logInfo, logWarn } from '@/lib/logger';

export const dynamic = 'force-dynamic';

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// Retour de l'écran de consentement Google : vérifie la demande, échange le
// code contre les jetons, enregistre le jeton de renouvellement chiffré.
export async function GET(request: Request) {
  const origin = appOrigin(request);
  const url = new URL(request.url);
  const done = (status: string) => {
    const response = NextResponse.redirect(`${origin}/dashboard/connecteurs?google=${status}`);
    response.cookies.set(GOOGLE_STATE_COOKIE, '', { path: '/api/connectors/google', maxAge: 0 });
    return response;
  };

  // L'utilisateur a refusé sur l'écran de Google.
  if (url.searchParams.get('error')) return done('annule');

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const config = getGoogleConfig();
  if (!config) return done('indisponible');

  const stored = cookies().get(GOOGLE_STATE_COOKIE)?.value ?? '';
  const [nonce, organizationId] = stored.split('.');
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code');
  if (!nonce || !organizationId || !code || !sameToken(nonce, state)) {
    logWarn('google_connect.state_mismatch', { userId: user.id });
    return done('erreur');
  }

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok || access.org.id !== organizationId) return done('interdit');

  try {
    const tokens = await exchangeGoogleCode(config, code, googleRedirectUri(origin));
    if (!tokens.refresh_token) {
      logWarn('google_connect.no_refresh_token', { orgId: organizationId });
      return done('erreur');
    }
    const email = await fetchGoogleEmail(tokens.access_token);

    // Pas de révocation de l'ancien jeton en cas de reconnexion : pour un
    // même compte Google, révoquer annule toute l'autorisation, y compris
    // le jeton qui vient d'être émis.
    const admin = getAdminClient();
    const { error } = await admin.from('connections').upsert(
      {
        organization_id: organizationId,
        provider: 'google',
        account_email: email,
        scopes: tokens.scope ? tokens.scope.split(' ') : [],
        refresh_token: encryptText(tokens.refresh_token),
        created_by: user.id,
      },
      { onConflict: 'organization_id,provider' }
    );
    if (error) throw new Error(error.message);

    logInfo('google_connect.connected', { orgId: organizationId });
    return done('connecte');
  } catch (err) {
    logError('google_connect.failed', {
      orgId: organizationId,
      error: err instanceof Error ? err.message : String(err),
    });
    return done('erreur');
  }
}
