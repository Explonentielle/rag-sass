import { NextResponse } from 'next/server';
import { checkDocumentCap } from '@/lib/rag/documentCaps';
import { waitUntil } from '@vercel/functions';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { processUrlDocument } from '@/lib/rag/ingest';
import { logWarn, logError } from '@/lib/logger';
import { reportError } from '@/lib/reportError';

// Same reasoning as app/api/documents/upload/route.ts: ingestion runs in
// the background (waitUntil below), this only bounds that background work.
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const chatbotId: string | undefined = body?.chatbotId;
    const url: string | undefined = body?.url?.trim();

    if (!chatbotId || !url) {
      return NextResponse.json({ error: 'chatbotId et url sont requis.' }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return NextResponse.json({ error: 'URL invalide.' }, { status: 400 });
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return NextResponse.json({ error: 'Seules les URL http/https sont autorisées.' }, { status: 400 });
    }

    // RLS scopes this select to chatbots the user's org owns; a chatbotId
    // from another tenant simply won't be found.
    const { data: chatbot, error: chatbotError } = await supabase
      .from('chatbots')
      .select('id, organization_id, use_ai_indexing')
      .eq('id', chatbotId)
      .single();

    if (chatbotError || !chatbot) {
      logWarn('upload_url.chatbot_not_found', { userId: user.id, chatbotId, error: chatbotError?.message });
      return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
    }

    const cap = await checkDocumentCap(supabase, chatbot.organization_id);
    if (!cap.ok) return NextResponse.json({ error: cap.error }, { status: 403 });

    // The URL itself is stored as the filename (shown in the documents
    // table and cited as the source in chat answers): more useful here
    // than a scraped page title, and known upfront unlike the title
    // (which only exists after extraction). storage_path is set after
    // indexing, to the HTML snapshot of the page (item 100).
    const { data: document, error: insertError } = await supabase
      .from('documents')
      .insert({
        chatbot_id: chatbot.id,
        filename: url,
        file_type: 'url',
        source_url: url,
        status: 'pending',
      })
      .select()
      .single();

    if (insertError || !document) {
      logError('upload_url.insert_failed', {
        userId: user.id,
        chatbotId,
        url,
        error: insertError?.message,
      });
      return NextResponse.json(
        { error: reportError('upload_url.insert_error_response', insertError ?? new Error('insert sans résultat')).message },
        { status: 500 }
      );
    }

    // Client serveur : l'instantané de la page est déposé dans Storage (migration 0061 : pas de dépôt direct).
    waitUntil(
      processUrlDocument(getAdminClient(), {
        documentId: document.id,
        chatbotId: chatbot.id,
        organizationId: chatbot.organization_id,
        url,
        useAiIndexing: chatbot.use_ai_indexing,
      }).catch((err) => {
        logError('upload_url.background_processing_uncaught', {
          documentId: document.id,
          error: err instanceof Error ? err.message : String(err),
        });
      })
    );

    return NextResponse.json({ document });
  } catch (err) {
    const { message } = reportError('upload_url.uncaught_exception', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
