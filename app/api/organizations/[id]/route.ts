import { cancelSubscription, getStripeClient } from '@/lib/billing/stripe';
import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { deleteOrganizationChunks } from '@/lib/rag/elasticsearch';
import { removeConversationFiles } from '@/lib/chat/conversationFiles';
import { getAdminClient } from '@/lib/supabase/admin';
import { removeChatbotLogos } from '@/lib/chat/chatbotLogo';
import { listCoverFiles } from '@/lib/dashboard/corpusCoverStore';
import { loadOrgBrand, ownBrandLogo } from '@/lib/chat/orgBrand';
import { logInfo, logError } from '@/lib/logger';
import { removeStorageFiles } from '@/lib/storageRemove';
import { allRows } from '@/lib/supabase/allRows';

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
    .select('id, name, stripe_subscription_id')
    .eq('id', params.id)
    .single();

  if (!org) {
    return NextResponse.json({ error: 'Organisation introuvable.' }, { status: 404 });
  }

  // Avant tout effacement : une organisation supprimée ne doit plus jamais être prélevée.
  if (org.stripe_subscription_id) {
    try {
      await cancelSubscription(getStripeClient(), org.stripe_subscription_id);
      logInfo('organization.subscription_cancelled', { organizationId: org.id });
    } catch (err) {
      logError('organization.subscription_cancel_failed', {
        organizationId: org.id,
        error: err instanceof Error ? err.message : String(err),
      });
      return NextResponse.json(
        { error: 'L’abonnement n’a pas pu être résilié, rien n’a été supprimé. Réessayez dans un instant, ou contactez le support.' },
        { status: 502 }
      );
    }
  }

  // Fichiers de catalogue importés compris (oubli constaté le 2026-12-22).
  const [documents, trashed, imports, versions] = await Promise.all([
    allRows((from, to) =>
      supabase.from('documents').select('storage_path, chatbots!inner(organization_id)').eq('chatbots.organization_id', params.id).order('id').range(from, to)
    ),
    allRows((from, to) =>
      supabase.from('document_trash').select('document, chatbots!inner(organization_id)').eq('chatbots.organization_id', params.id).order('id').range(from, to)
    ),
    allRows((from, to) => supabase.from('import_jobs').select('storage_path').eq('organization_id', params.id).order('id').range(from, to)),
    // Anciennes versions gardées par le journal MCP : il part avec l'organisation, pas leurs fichiers.
    allRows((from, to) =>
      getAdminClient().from('mcp_writes').select('previous').eq('organization_id', params.id).eq('tool', 'update_document').order('id').range(from, to)
    ),
  ]);

  const storagePaths = [
    ...documents.rows.map((d) => d.storage_path),
    ...trashed.rows.map((t) => t.document.storage_path),
    ...imports.rows.map((j) => j.storage_path),
    ...versions.rows.map((v) => (v.previous?.kind === 'document' ? v.previous.path : null)),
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
    const { failed, error: storageError } = await removeStorageFiles(supabase, 'documents', storagePaths);
    if (storageError) {
      logError('organization.delete_storage_failed', {
        organizationId: params.id,
        error: storageError,
        fileCount: failed,
      });
    }
  }

  // Files visitors sent in chats (roadmap item 48) live in their own bucket.
  const { data: orgChatbots } = await supabase
    .from('chatbots')
    .select('id, logo_path')
    .eq('organization_id', params.id);
  await removeConversationFiles(supabase, { chatbotIds: (orgChatbots ?? []).map((c) => c.id) });
  const brandLogo = ownBrandLogo(params.id, (await loadOrgBrand(supabase, params.id)).logoPath);
  const covers = await listCoverFiles(supabase, (orgChatbots ?? []).map((c) => c.id));
  await removeChatbotLogos(getAdminClient(), [...(orgChatbots ?? []).map((c) => c.logo_path), ...covers, brandLogo]);

  const { error: deleteError } = await supabase.from('organizations').delete().eq('id', params.id);
  if (deleteError) {
    const { message } = reportDbError('organization.delete_failed', deleteError, { organizationId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  logInfo('organization.deleted', { organizationId: params.id, documentCount: storagePaths.length });
  return NextResponse.json({ ok: true });
}
