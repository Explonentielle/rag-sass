import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { decryptText } from '@/lib/crypto';
import { revokeGoogleToken } from '@/lib/googleOAuth';
import { checkConnectorAccess } from '@/lib/connectorAccess';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Déconnecte le compte Google de l'organisation : révoque l'autorisation
// chez Google puis supprime le jeton. Les documents déjà importés restent
// dans leurs corpus, mais ne sont plus mis à jour.
export async function DELETE() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const access = await checkConnectorAccess({ manage: true });
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });

  const admin = getAdminClient();
  const { data: connection } = await admin
    .from('connections')
    .select('id, refresh_token')
    .eq('organization_id', access.org.id)
    .eq('provider', 'google')
    .maybeSingle();
  if (!connection) return NextResponse.json({ ok: true });

  // Best effort : même si Google ne répond pas, le jeton est supprimé chez nous.
  await revokeGoogleToken(decryptText(connection.refresh_token)).catch(() => undefined);

  const { error } = await admin.from('connections').delete().eq('id', connection.id);
  if (error) {
    const { message } = reportDbError('google_connect.delete_failed', error, { orgId: access.org.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('google_connect.disconnected', { orgId: access.org.id });
  return NextResponse.json({ ok: true });
}
