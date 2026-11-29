import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildGoogleAuthUrl, getGoogleConfig, googleRedirectUri } from '@/lib/googleOAuth';
import { appOrigin, checkConnectorAccess, GOOGLE_STATE_COOKIE } from '@/lib/connectorAccess';

export const dynamic = 'force-dynamic';

// Démarre la connexion d'un compte Google : redirige vers l'écran de
// consentement de Google, qui renverra sur /api/connectors/google/callback.
export async function GET(request: Request) {
  const origin = appOrigin(request);
  const back = (status: string) => NextResponse.redirect(`${origin}/dashboard/connecteurs?google=${status}`);

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const config = getGoogleConfig();
  if (!config) return back('indisponible');

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok) return back(access.status === 403 ? 'interdit' : 'erreur');

  // Jeton anti-falsification, relu au retour : lie la réponse de Google à
  // cette demande et à cette organisation.
  const nonce = randomBytes(24).toString('hex');
  const response = NextResponse.redirect(buildGoogleAuthUrl(config, googleRedirectUri(origin), nonce));
  response.cookies.set(GOOGLE_STATE_COOKIE, `${nonce}.${access.org.id}`, {
    httpOnly: true,
    secure: origin.startsWith('https://'),
    sameSite: 'lax',
    path: '/api/connectors/google',
    maxAge: 10 * 60,
  });
  return response;
}
