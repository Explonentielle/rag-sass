import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildAuthUrl, connectorRedirectUri, getProviderConfig, isConnectionProvider, type ConnectorFeature } from '@/lib/oauthProviders';
import { appOrigin, checkConnectorAccess, oauthStateCookie } from '@/lib/connectorAccess';

export const dynamic = 'force-dynamic';

// Démarre la connexion d'un compte (Google, Microsoft, Notion, Dropbox) :
// redirige vers l'écran de consentement du fournisseur, qui renverra sur
// /api/connectors/[provider]/callback. `?features=files,calendar` précise
// les droits demandés (Google, Microsoft).
export async function GET(request: Request, { params }: { params: { provider: string } }) {
  const origin = appOrigin(request);
  const provider = params.provider;
  const back = (status: string) =>
    NextResponse.redirect(`${origin}/dashboard/connecteurs?connexion=${status}&fournisseur=${encodeURIComponent(provider)}`);

  if (!isConnectionProvider(provider)) return back('erreur');

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const config = getProviderConfig(provider);
  if (!config) return back('indisponible');

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok) return back(access.status === 403 ? 'interdit' : 'erreur');

  const requested = (new URL(request.url).searchParams.get('features') ?? 'files').split(',');
  const features = requested.filter((f): f is ConnectorFeature => f === 'files' || f === 'calendar');

  // Jeton anti-falsification relu au retour : lie la réponse du fournisseur à
  // cette demande, à cette organisation et aux droits demandés.
  const nonce = randomBytes(24).toString('hex');
  const response = NextResponse.redirect(
    buildAuthUrl(config, connectorRedirectUri(origin, provider), nonce, features.length ? features : ['files'])
  );
  response.cookies.set(oauthStateCookie(provider), `${nonce}.${access.org.id}`, {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax',
    path: '/api/connectors',
    maxAge: 10 * 60,
  });
  return response;
}
