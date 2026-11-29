import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getGoogleAccessToken } from '@/lib/googleOAuth';
import { checkConnectorAccess } from '@/lib/connectorAccess';
import { reportError } from '@/lib/reportError';

export const dynamic = 'force-dynamic';

// Jeton d'accès de courte durée pour le sélecteur de fichiers Google, ouvert
// dans le navigateur. Le jeton de renouvellement, lui, ne quitte jamais le serveur.
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const access = await checkConnectorAccess({ manage: false });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  try {
    const accessToken = await getGoogleAccessToken(getAdminClient(), access.org.id);
    return NextResponse.json(
      { accessToken },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const { message } = reportError('google_connect.token_failed', err, { orgId: access.org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
