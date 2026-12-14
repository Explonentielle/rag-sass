import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import type { OrgPlan } from '@/types/database';
import { VISITOR_FILE_ANALYSIS_ALLOWED_PLANS } from '@/lib/billing/plans';
import { createConversation, getConversationForIdentity } from '@/lib/chat/conversations';
import { countConversationFiles, saveFileExtraction, storeVisitorFile } from '@/lib/chat/conversationFiles';
import { analyzeVisitorFile } from '@/lib/chat/visitorFileAnalysis';
import { validateVisitorFile, MAX_FILES_PER_CONVERSATION, MAX_VISITOR_FILE_BYTES } from '@/lib/chat/visitorFileRules';
import { logInfo, logWarn } from '@/lib/logger';
import { reportError } from '@/lib/reportError';

// Fichier joint depuis le test d'un corpus public dans le tableau de bord :
// même traitement que /api/public-chat/files, pour un membre connecté au lieu
// d'un visiteur, afin de vérifier l'envoi de fichiers avant de publier.
const MAX_BODY_BYTES = MAX_VISITOR_FILE_BYTES + 64 * 1024;

export async function POST(request: Request) {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return new Response('Fichier trop volumineux.', { status: 413 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response('Non authentifié.', { status: 401 });

  const form = await request.formData().catch(() => null);
  const chatbotId = form?.get('chatbotId');
  const requestedConversationId = form?.get('conversationId');
  const file = form?.get('file');
  if (typeof chatbotId !== 'string' || !chatbotId || !(file instanceof File)) {
    return new Response('chatbotId et file sont requis.', { status: 400 });
  }

  // RLS : un corpus d'une autre organisation n'est jamais trouvé.
  const { data: chatbot } = await supabase
    .from('chatbots')
    .select('id, organization_id, use_case, allow_visitor_uploads, analyze_visitor_files, organizations!inner(plan)')
    .eq('id', chatbotId)
    .maybeSingle();
  if (!chatbot) return new Response('Corpus introuvable.', { status: 404 });
  if (chatbot.use_case !== 'site_widget' || !chatbot.allow_visitor_uploads) {
    return new Response("L'envoi de fichiers n'est pas activé sur ce corpus.", { status: 403 });
  }
  const org = Array.isArray(chatbot.organizations) ? chatbot.organizations[0] : chatbot.organizations;
  const plan: OrgPlan | undefined = org?.plan;

  const validation = validateVisitorFile(file.name, file.size);
  if (!validation.ok) return new Response(validation.error, { status: 400 });

  const admin = getAdminClient();
  const logCtx = { chatbotId: chatbot.id, organizationId: chatbot.organization_id, userId: user.id };

  try {
    let conversationId = typeof requestedConversationId === 'string' && requestedConversationId ? requestedConversationId : undefined;
    let createdConversation = false;
    if (conversationId) {
      const owned = await getConversationForIdentity(admin, conversationId, { chatbotId: chatbot.id, userId: user.id });
      if (!owned) return new Response('Conversation introuvable.', { status: 404 });
      if ((await countConversationFiles(admin, conversationId)) >= MAX_FILES_PER_CONVERSATION) {
        return new Response(`Nombre maximum de fichiers atteint pour cette conversation (${MAX_FILES_PER_CONVERSATION}).`, {
          status: 400,
        });
      }
    } else {
      conversationId = await createConversation(admin, { chatbotId: chatbot.id, userId: user.id });
      createdConversation = true;
    }

    const data = Buffer.from(await file.arrayBuffer());
    let stored;
    try {
      stored = await storeVisitorFile(admin, {
        organizationId: chatbot.organization_id,
        chatbotId: chatbot.id,
        conversationId,
        filename: file.name,
        contentType: validation.contentType,
        data,
      });
    } catch (err) {
      if (createdConversation) await admin.from('conversations').delete().eq('id', conversationId);
      throw err;
    }

    let readable: boolean | undefined;
    if (chatbot.analyze_visitor_files && !!plan && VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(plan)) {
      try {
        const extraction = await analyzeVisitorFile(data, file.name, logCtx);
        await saveFileExtraction(admin, stored.file.id, extraction);
        readable = extraction.status === 'ok';
      } catch (err) {
        logWarn('chat-files.analysis_failed', { ...logCtx, conversationId, error: err instanceof Error ? err.message : String(err) });
        readable = false;
      }
    }

    // Taille seulement, jamais le nom ni le contenu (RGPD, lib/logger.ts).
    logInfo('chat-files.stored', { ...logCtx, conversationId, sizeBytes: file.size, readable });
    return Response.json({ conversationId, attachment: stored.file, content: stored.content, readable });
  } catch (err) {
    const { message } = reportError('chat-files.failed', err, logCtx);
    return new Response(message, { status: 500 });
  }
}
