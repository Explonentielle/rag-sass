import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildAuthUrl, connectorRedirectUri, getProviderConfig, isConnectionProvider } from '@/lib/connectors/oauthProviders';
import { normalizePermissions } from '@/lib/connectors/connectorPermissions';
import { appOrigin, checkConnectorAccess, oauthStateCookie } from '@/lib/connectors/connectorAccess';

export const dynamic = 'force-dynamic';

// Démarre la connexion d'un compte (Google, Microsoft, Notion, Dropbox) :
// redirige vers l'écran de consentement du fournisseur, qui renverra sur
// /api/connectors/[provider]/callback. `?permissions=files_read,calendar_read`
// donne les droits choisis par l'administrateur (docs/roadmap.md item 83).
export async function GET(request: Request, { params: paramsPromise }: { params: Promise<{ provider: string }> }) {
  const params = await paramsPromise;
  const origin = appOrigin(request);
  const provider = params.provider;
  const back = (status: string) =>
    NextResponse.redirect(`${origin}/dashboard/connecteurs?connexion=${status}&fournisseur=${encodeURIComponent(provider)}`);

  if (!isConnectionProvider(provider)) return back('erreur');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const config = getProviderConfig(provider);
  if (!config) return back('indisponible');

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok) return back(access.status === 403 ? 'interdit' : 'erreur');

  const permissions = normalizePermissions(provider, (new URL(request.url).searchParams.get('permissions') ?? '').split(','));
  if (permissions.length === 0) return back('aucun-droit');

  // Jeton anti-falsification relu au retour : lie la réponse du fournisseur à
  // cette demande, à cette organisation et aux droits demandés.
  const nonce = randomBytes(24).toString('hex');
  const response = NextResponse.redirect(
    buildAuthUrl(config, connectorRedirectUri(origin, provider), nonce, permissions)
  );
  response.cookies.set(oauthStateCookie(provider), `${nonce}.${access.org.id}.${permissions.join(',')}`, {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax',
    path: '/api/connectors',
    maxAge: 10 * 60,
  });
  return response;
}
