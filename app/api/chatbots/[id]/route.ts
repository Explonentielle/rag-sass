import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { deleteChatbotChunks } from '@/lib/rag/elasticsearch';
import { removeConversationFiles } from '@/lib/chat/conversationFiles';
import { getAdminClient } from '@/lib/supabase/admin';
import { removeChatbotLogos } from '@/lib/chat/chatbotLogo';
import { listCoverFiles } from '@/lib/dashboard/corpusCoverStore';
import { logInfo, logError } from '@/lib/logger';
import { removeStorageFiles } from '@/lib/storageRemove';
import { allRows } from '@/lib/supabase/allRows';
import { updateCorpusSettings } from '@/lib/chatbots/updateSettings';

// Réglages : la logique est dans lib/chatbots/updateSettings.ts, partagée avec le serveur MCP (set_settings).
export async function PATCH(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const result = await updateCorpusSettings(supabase, params.id, body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}

/**
 * Deletes a chatbot and everything scoped to it — documents, conversations
 * and messages cascade at the DB level (`on delete cascade`, migration
 * 0001/0004). Two things that cascade does *not* reach, cleaned up
 * explicitly first: the Elasticsearch chunks and the Storage files, both
 * keyed separately from Postgres. `custom_templates` are org-level, not
 * chatbot-level — untouched. The role is checked up front, not only by RLS
 * (`chatbots_delete`: `is_org_admin`): the index and the files are gone
 * before the row is, and RLS alone would let any member get that far.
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

  // RLS (chatbots_select: is_org_member) scopes this — a chatbot from
  // another tenant simply won't be found.
  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, organization_id, name, logo_path')
    .eq('id', params.id)
    .single();

  if (!chatbot) {
    return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
  }

  const { data: membership } = await supabase
    .from('users_organizations')
    .select('role')
    .eq('organization_id', chatbot.organization_id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (membership?.role !== 'owner' && membership?.role !== 'admin') {
    return NextResponse.json({ error: 'Seuls les propriétaires et administrateurs peuvent supprimer un corpus.' }, { status: 403 });
  }

  // Fichiers de catalogue importés : leurs lignes partent avec le corpus, pas les fichiers (oubli constaté le 2026-12-22).
  const [documents, trashed, imports] = await Promise.all([
    allRows((from, to) => supabase.from('documents').select('storage_path').eq('chatbot_id', chatbot.id).order('id').range(from, to)),
    allRows((from, to) => supabase.from('document_trash').select('document').eq('chatbot_id', chatbot.id).order('id').range(from, to)),
    allRows((from, to) => supabase.from('import_jobs').select('storage_path').eq('chatbot_id', chatbot.id).order('id').range(from, to)),
  ]);

  const storagePaths = [
    ...documents.rows.map((d) => d.storage_path),
    ...trashed.rows.map((t) => t.document.storage_path),
    ...imports.rows.map((j) => j.storage_path),
  ].filter((p): p is string => !!p);

  try {
    await deleteChatbotChunks(chatbot.id);
  } catch (err) {
    // Don't block the deletion on an ES hiccup — better to finish removing
    // the chatbot than leave it half-deleted. Logged so orphaned chunks
    // (now unreachable — no chatbot left to scope a search to) can be
    // traced and cleaned up later if it ever matters.
    logError('chatbot.delete_es_failed', {
      chatbotId: chatbot.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  if (storagePaths.length > 0) {
    const { failed, error: storageError } = await removeStorageFiles(supabase, 'documents', storagePaths);
    if (storageError) {
      logError('chatbot.delete_storage_failed', {
        chatbotId: chatbot.id,
        error: storageError,
        fileCount: failed,
      });
    }
  }

  // Files visitors sent in chats (roadmap item 48) live in their own bucket
  // and their paths cascade away with the chatbot — remove them first.
  await removeConversationFiles(supabase, { chatbotIds: [chatbot.id] });
  await removeChatbotLogos(getAdminClient(), [chatbot.logo_path, ...(await listCoverFiles(supabase, [chatbot.id]))]);

  const { error: deleteError } = await supabase.from('chatbots').delete().eq('id', chatbot.id);
  if (deleteError) {
    const { message } = reportDbError('chatbot.delete_failed', deleteError, { chatbotId: chatbot.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('chatbot.deleted', {
    chatbotId: chatbot.id,
    organizationId: chatbot.organization_id,
    documentCount: storagePaths.length,
  });
  return NextResponse.json({ ok: true });
}
