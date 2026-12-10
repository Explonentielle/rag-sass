import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  listAllConversationsForChatbot,
  deleteConversationForChatbot,
  deleteConversationsForChatbot,
  loadHistoryForChatbot,
  setConversationsTrashed,
  CONVERSATIONS_BULK_MAX,
} from '@/lib/chat/conversations';
import { logInfo } from '@/lib/logger';
import { reportError } from '@/lib/reportError';

// Dashboard admin tool (roadmap.md item 20-B): lists and deletes any
// conversation on a chatbot, across every identity (org test-chat users and
// anonymous widget visitors alike) — not just the caller's own. Lets a
// member handle a GDPR erasure request from a visitor who no longer has
// their localStorage visitorId. RLS still scopes everything to the caller's
// org (transitively via chatbots.organization_id), same trust model as
// documents/chatbots: any org member can manage any conversation on their
// org's chatbots.

export async function GET(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  // Optional: ?conversationId=... returns that one conversation's full
  // message thread instead of the list — the dashboard's expandable row
  // detail (roadmap.md item 48).
  const conversationId = new URL(request.url).searchParams.get('conversationId');
  if (conversationId) {
    try {
      const messages = await loadHistoryForChatbot(supabase, conversationId, params.id);
      if (!messages) {
        return NextResponse.json({ error: 'Conversation introuvable.' }, { status: 404 });
      }
      return NextResponse.json({ messages });
    } catch (err) {
      const { message } = reportError('admin_conversations.load_history_failed', err, {
        userId: user.id,
        chatbotId: params.id,
        conversationId,
      });
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  try {
    const trashed = new URL(request.url).searchParams.get('trash') === '1';
    const conversations = await listAllConversationsForChatbot(supabase, params.id, { trashed });
    return NextResponse.json({ conversations });
  } catch (err) {
    const { message } = reportError('admin_conversations.list_failed', err, {
      userId: user.id,
      chatbotId: params.id,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  }

  const conversationId = new URL(request.url).searchParams.get('conversationId');
  if (!conversationId) {
    return NextResponse.json({ error: 'conversationId est requis.' }, { status: 400 });
  }

  try {
    await deleteConversationForChatbot(supabase, conversationId, params.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const { message } = reportError('admin_conversations.delete_failed', err, {
      userId: user.id,
      chatbotId: params.id,
      conversationId,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Actions groupées du tableau de bord (roadmap V2 P6.7, P6.8) : mettre à la
 * corbeille, restaurer, supprimer définitivement (demande RGPD). 200
 * conversations au plus par demande ; RLS limite à l'organisation.
 */
export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const action = body?.action;
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((v: unknown): v is string => typeof v === 'string') : [];
  if (!['trash', 'restore', 'delete'].includes(action) || ids.length === 0) {
    return NextResponse.json({ error: 'Action ou conversations manquantes.' }, { status: 400 });
  }
  if (ids.length > CONVERSATIONS_BULK_MAX) {
    return NextResponse.json({ error: `${CONVERSATIONS_BULK_MAX} conversations au plus par action.` }, { status: 400 });
  }

  try {
    const count =
      action === 'delete'
        ? await deleteConversationsForChatbot(supabase, params.id, ids)
        : await setConversationsTrashed(supabase, { chatbotId: params.id, conversationIds: ids, trashed: action === 'trash', userId: user.id });
    logInfo('admin_conversations.bulk', { userId: user.id, chatbotId: params.id, action, count });
    return NextResponse.json({ count });
  } catch (err) {
    const { message } = reportError('admin_conversations.bulk_failed', err, { userId: user.id, chatbotId: params.id, action });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
