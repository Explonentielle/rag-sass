import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Révoque une clé d'API MCP (docs/roadmap.md item 97). La ligne reste, datée :
// le serveur MCP refuse toute clé révoquée. Les règles RLS (migration 0046)
// réservent la modification aux propriétaires et administrateurs.
export async function DELETE(
  _request: Request,
  { params: paramsPromise }: { params: Promise<{ id: string; keyId: string }> }
) {
  const { id: orgId, keyId } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const { data, error } = await supabase
    .from('api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', keyId)
    .eq('organization_id', orgId)
    .is('revoked_at', null)
    .select('id');
  if (error) {
    const { message } = reportDbError('api_keys.revoke_failed', error, { organizationId: orgId, keyId });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  // Aucune ligne : clé inconnue, déjà révoquée, ou droits insuffisants (RLS).
  if (!data || data.length === 0) return NextResponse.json({ error: 'Clé introuvable ou déjà révoquée.' }, { status: 404 });

  logInfo('api_keys.revoked', { organizationId: orgId, keyId, userId: user.id });
  return NextResponse.json({ ok: true });
}
