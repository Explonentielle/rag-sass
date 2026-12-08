import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { reportDbError } from '@/lib/reportError';
import { generateApiKey, resolveKeyCorpora } from '@/lib/mcp/apiKeys';
import { MCP_ALLOWED_PLANS } from '@/lib/billing/plans';
import { logInfo } from '@/lib/logger';

// Clés d'API du serveur MCP (docs/roadmap.md item 97) : liste et création,
// réservées aux propriétaires et administrateurs (vérifié ici pour un message
// clair, et par les règles RLS de la migration 0046).

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function requireAdmin(supabase: Supabase, orgId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Non authentifié.' }, { status: 401 }) };

  const { data } = await supabase
    .from('users_organizations')
    .select('role, organizations!inner(plan)')
    .eq('organization_id', orgId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!data || (data.role !== 'owner' && data.role !== 'admin')) {
    return { error: NextResponse.json({ error: 'Réservé aux propriétaires et administrateurs.' }, { status: 403 }) };
  }
  const org = Array.isArray(data.organizations) ? data.organizations[0] : data.organizations;
  return { user, plan: org?.plan };
}

export async function GET(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id: orgId } = await paramsPromise;
  const supabase = await createClient();
  const auth = await requireAdmin(supabase, orgId);
  if ('error' in auth) return auth.error;

  const { data, error } = await supabase
    .from('api_keys')
    .select('id, name, key_prefix, chatbot_ids, can_write, can_update, can_delete, can_configure, created_at, last_used_at, revoked_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  if (error) {
    const { message } = reportDbError('api_keys.list_failed', error, { organizationId: orgId });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ keys: data ?? [] });
}

export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id: orgId } = await paramsPromise;
  const supabase = await createClient();
  const auth = await requireAdmin(supabase, orgId);
  if ('error' in auth) return auth.error;
  if (!auth.plan || !MCP_ALLOWED_PLANS.includes(auth.plan)) {
    return NextResponse.json({ error: 'L’accès MCP est inclus à partir du palier Solo.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > 80) {
    return NextResponse.json({ error: 'Donnez un nom à la clé (80 caractères au plus), par exemple « Claude Desktop ».' }, { status: 400 });
  }

  const { data: chatbots, error: chatbotsError } = await supabase.from('chatbots').select('id').eq('organization_id', orgId);
  if (chatbotsError) {
    const { message } = reportDbError('api_keys.corpora_failed', chatbotsError, { organizationId: orgId });
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const corpora = resolveKeyCorpora(body?.chatbotIds ?? null, (chatbots ?? []).map((c) => c.id));
  if (!corpora.ok) return NextResponse.json({ error: corpora.error }, { status: 400 });

  // Ajout (item 99), modification et suppression (item 104), configuration (item 107) : chacun sur demande explicite.
  const canWrite = body?.canWrite === true;
  const canUpdate = body?.canUpdate === true;
  const canDelete = body?.canDelete === true;
  const canConfigure = body?.canConfigure === true;

  const { key, prefix, hash } = generateApiKey();
  const { data, error } = await supabase
    .from('api_keys')
    .insert({
      organization_id: orgId,
      name,
      key_prefix: prefix,
      key_hash: hash,
      chatbot_ids: corpora.chatbotIds,
      can_write: canWrite,
      can_update: canUpdate,
      can_delete: canDelete,
      can_configure: canConfigure,
      created_by: auth.user.id,
    })
    .select('id, name, key_prefix, chatbot_ids, can_write, can_update, can_delete, can_configure, created_at, last_used_at, revoked_at')
    .single();
  if (error) {
    const { message } = reportDbError('api_keys.create_failed', error, { organizationId: orgId });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('api_keys.created', { organizationId: orgId, keyId: data.id, allCorpora: corpora.chatbotIds === null, canWrite, canUpdate, canDelete, canConfigure });
  // La clé en clair n'est renvoyée qu'ici, une seule fois.
  return NextResponse.json({ key: data, secret: key });
}
