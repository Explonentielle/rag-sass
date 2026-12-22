import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { deleteOrganizationChunks } from '@/lib/rag/elasticsearch';
import { removeConversationFiles } from '@/lib/chat/conversationFiles';
import { getAdminClient } from '@/lib/supabase/admin';
import { removeChatbotLogos } from '@/lib/chat/chatbotLogo';
import { logInfo, logError } from '@/lib/logger';

/**
 * Deletes an organization and everything in it — chatbots, documents,
 * conversations, messages, custom templates, memberships all cascade at
 * the DB level (`on delete cascade`, migration 0001). Two things the
 * database cascade does *not* reach, cleaned up explicitly first: the
 * Elasticsearch chunk index and Supabase Storage files, both keyed
 * separately from Postgres.
 *
 * Owner-only (stricter than the `organizations_delete` RLS policy, which
 * also allows admin) — deleting an entire organization is destructive
 * enough to warrant the highest bar available, not just "can administer".
 */
export async function DELETE(_request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const { data: membership } = await supabase
    .from('users_organizations')
    .select('role')
    .eq('organization_id', params.id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (membership?.role !== 'owner') {
    return NextResponse.json(
      { error: "Seul le propriétaire peut supprimer l'organisation." },
      { status: 403 }
    );
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('id, name')
    .eq('id', params.id)
    .single();

  if (!org) {
    return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 });
  }

  // Fichiers de catalogue importés compris (oubli constaté le 2026-12-22).
  const [{ data: documents }, { data: trashed }, { data: imports }] = await Promise.all([
    supabase.from('documents').select('storage_path, chatbots!inner(organization_id)').eq('chatbots.organization_id', params.id),
    supabase.from('document_trash').select('document, chatbots!inner(organization_id)').eq('chatbots.organization_id', params.id),
    supabase.from('import_jobs').select('storage_path').eq('organization_id', params.id),
  ]);

  const storagePaths = [
    ...(documents ?? []).map((d) => d.storage_path),
    ...(trashed ?? []).map((t) => t.document.storage_path),
    ...(imports ?? []).map((j) => j.storage_path),
  ].filter((p): p is string => !!p);

  try {
    await deleteOrganizationChunks(params.id);
  } catch (err) {
    // Don't block the deletion on an ES hiccup — better to finish removing
    // the org than leave it half-deleted. Logged so orphaned chunks (now
    // unreachable — no chatbot/org left to scope a search to) can be
    // traced and cleaned up later if it ever matters.
    logError('organization.delete_es_failed', {
      organizationId: params.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  if (storagePaths.length > 0) {
    const { error: storageError } = await supabase.storage.from('documents').remove(storagePaths);
    if (storageError) {
      logError('organization.delete_storage_failed', {
        organizationId: params.id,
        error: storageError.message,
        fileCount: storagePaths.length,
      });
    }
  }

  // Files visitors sent in chats (roadmap item 48) live in their own bucket.
  const { data: orgChatbots } = await supabase
    .from('chatbots')
    .select('id, logo_path')
    .eq('organization_id', params.id);
  await removeConversationFiles(supabase, { chatbotIds: (orgChatbots ?? []).map((c) => c.id) });
  await removeChatbotLogos(getAdminClient(), (orgChatbots ?? []).map((c) => c.logo_path));

  const { error: deleteError } = await supabase.from('organizations').delete().eq('id', params.id);
  if (deleteError) {
    const { message } = reportDbError('organization.delete_failed', deleteError, { organizationId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('organization.deleted', { organizationId: params.id, documentCount: storagePaths.length });
  return NextResponse.json({ ok: true });
}
