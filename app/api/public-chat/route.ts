import { getAdminClient } from '@/lib/supabase/admin';
import { streamAnswer } from '@/lib/ai/openai';
import { loadAnswerSteps, type ThinkStep } from '@/lib/chat/answerSteps';
import { answerSources, earlyCardSources, retrievalNote, retrieveForQuestion } from '@/lib/rag/retrieve';
import {
  createNotifyOwnerOfLeadTool,
  NOTIFY_OWNER_PROMPT_NOTE,
  createLeadQualificationTool,
  HOT_LEAD_SENT_NOTE,
  buildLeadQualificationPromptNote,
} from '@/lib/agent/agenticTools';
import type { RetrievedChunk } from '@/lib/rag/elasticsearch';
import { buildSystemPrompt, buildUserMessage } from '@/lib/ai/prompts';
import { logInfo, logWarn } from '@/lib/logger';
import { reportDbError, reportError } from '@/lib/reportError';
import { checkPublicChatRateLimit, checkRateLimit, getClientIp } from '@/lib/chat/rateLimit';
import { checkPublicQuestionRate, ipFingerprint } from '@/lib/chat/sharedRateLimit';
import { isUuid, parseFeedbackValue, setAssistantMessageFeedback } from '@/lib/chat/feedback';
import { createLeadWebhookNotifier, resolveWebhookTarget } from '@/lib/agent/leadWebhook';
import { completePendingLeadContact, hasQualifiedLead, recordPendingLead, withLeadRecording } from '@/lib/agent/leadRecords';
import { botAskedForContact, hasContactDetails, volunteersContact } from '@/lib/agent/toolGuards';
import { recordProductStats } from '@/lib/chat/productStats';
import { createProductCardsSender, productCards, productCardsEnabled } from '@/lib/chat/productCards';
import { checkPublicLimits, checkQuota, recordUsageEvent } from '@/lib/billing/usage';
import { buildCalendarPromptNote, createCalendarTools } from '@/lib/calendar/calendarTools';
import {
  CONNECTORS_ALLOWED_PLANS,
  LEAD_WEBHOOK_ALLOWED_PLANS,
  PRODUCT_CARDS_ALLOWED_PLANS,
  SLOT_SUGGESTION_ALLOWED_PLANS,
  VISITOR_FILE_ANALYSIS_ALLOWED_PLANS,
} from '@/lib/billing/plans';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { getAccessibleChatbot, isValidVisitorId } from '@/lib/chat/publicChatAccess';
import {
  loadConversationAttachments,
  loadConversationFileContents,
  removeConversationFiles,
  visitorFilesNote,
} from '@/lib/chat/conversationFiles';
import { buildFileContextBlock, hasReadableText } from '@/lib/rag/fileContext';
import {
  createConversation,
  listConversations,
  getConversationForIdentity,
  loadHistory,
  toChatTurns,
  appendTurn,
} from '@/lib/chat/conversations';

// No cap on answer length (see lib/ai/openai.ts) means a genuinely long answer
// can take a while to stream — give it more room than a typical short reply
// would need, so the platform doesn't kill the invocation mid-stream.
export const maxDuration = 120;

// Public, unauthenticated chat endpoint for the floating widget and iframe
// embeds. No login required by design (that's the point of an embeddable
// widget) — access control is: knowing the chatbotId, the chatbot's
// `is_public` flag, and (if the owner configured any) `allowed_origins`
// (see getAccessibleChatbot below and docs/integration.md). Rate-limited
// per chatbot+visitor, with auto-blacklist of IPs that exhaust the window
// twice in a row (see lib/chat/rateLimit.ts).
//
// Conversation history is keyed by a client-generated visitorId (UUID kept
// in the widget's localStorage, see components/ChatWidget.tsx) instead of
// a user_id — there's no Supabase session for an anonymous visitor. This is
// a persistence key, not an auth credential: anyone holding that UUID can
// read that visitor's chat history for this chatbot, same trust model as
// most anonymous embeddable widgets (e.g. Intercom).

function sseEvent(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

// With no conversationId: lists this visitor's saved conversations for the
// switcher. With one: replays its messages, after verifying ownership.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const chatbotId = url.searchParams.get('chatbotId');
  const visitorId = url.searchParams.get('visitorId');
  const conversationId = url.searchParams.get('conversationId');

  if (!chatbotId || !isValidVisitorId(visitorId)) {
    return new Response('chatbotId et visitorId sont requis.', { status: 400 });
  }

  const admin = getAdminClient();
  const access = await getAccessibleChatbot(admin, chatbotId, request);
  if (!access.ok) {
    logWarn('public-chat.get_blocked', { chatbotId, reason: access.reason });
    return new Response('Chatbot introuvable.', { status: 404 });
  }

  try {
    if (!conversationId) {
      const conversations = await listConversations(admin, { chatbotId, visitorId });
      // Dernière conversation jointe à la liste : un seul aller-retour à l'ouverture du chat.
      const messages = conversations.length > 0 ? await loadHistory(admin, conversations[0].id) : [];
      return Response.json({ conversations, messages });
    }

    const owned = await getConversationForIdentity(admin, conversationId, { chatbotId, visitorId });
    if (!owned) {
      return new Response('Conversation introuvable.', { status: 404 });
    }
    const history = await loadHistory(admin, conversationId);
    return Response.json({ messages: history });
  } catch (err) {
    const { message } = reportError('public-chat.history_failed', err, { chatbotId, conversationId });
    return new Response(message, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const chatbotId = url.searchParams.get('chatbotId');
  const visitorId = url.searchParams.get('visitorId');
  const conversationId = url.searchParams.get('conversationId');

  if (!chatbotId || !isValidVisitorId(visitorId) || !conversationId) {
    return new Response('chatbotId, visitorId et conversationId sont requis.', { status: 400 });
  }

  const admin = getAdminClient();
  const access = await getAccessibleChatbot(admin, chatbotId, request);
  if (!access.ok) {
    logWarn('public-chat.delete_blocked', { chatbotId, reason: access.reason });
    return new Response('Chatbot introuvable.', { status: 404 });
  }

  // Ownership first: removing the stored files below must only happen for
  // the visitor's own conversation, not for any (chatbotId, conversationId)
  // pair a caller can guess.
  const owned = await getConversationForIdentity(admin, conversationId, { chatbotId, visitorId });
  if (!owned) {
    return new Response('Conversation introuvable.', { status: 404 });
  }
  await removeConversationFiles(admin, { conversationId });

  const { error } = await admin
    .from('conversations')
    .delete()
    .eq('id', conversationId)
    .eq('chatbot_id', chatbotId)
    .eq('visitor_id', visitorId);

  if (error) {
    const { message } = reportDbError('public-chat.delete_failed', error, { chatbotId, conversationId });
    return new Response(message, { status: 400 });
  }
  return Response.json({ ok: true });
}

// Rates one answer 👍/👎 (roadmap item 59). Same access and ownership checks
// as the other visitor endpoints: the conversation must belong to this visitor.
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const chatbotId: unknown = body?.chatbotId;
  const visitorId: unknown = body?.visitorId;
  const conversationId: unknown = body?.conversationId;
  const messageId: unknown = body?.messageId;
  const value = parseFeedbackValue(body?.value);

  if (
    !isUuid(chatbotId) ||
    !isUuid(conversationId) ||
    !isUuid(messageId) ||
    !isValidVisitorId(visitorId) ||
    value === undefined
  ) {
    return new Response('chatbotId, visitorId, conversationId, messageId et value sont requis.', { status: 400 });
  }

  const rateLimit = checkRateLimit(`feedback:${chatbotId}:${getClientIp(request)}`);
  if (!rateLimit.allowed) {
    return new Response('Trop de requêtes, réessayez dans un instant.', { status: 429 });
  }

  const admin = getAdminClient();
  const access = await getAccessibleChatbot(admin, chatbotId, request);
  if (!access.ok) {
    logWarn('public-chat.feedback_blocked', { chatbotId, reason: access.reason });
    return new Response('Chatbot introuvable.', { status: 404 });
  }

  try {
    const owned = await getConversationForIdentity(admin, conversationId, {
      chatbotId: access.chatbot.id,
      visitorId,
    });
    if (!owned) return new Response('Conversation introuvable.', { status: 404 });

    const updated = await setAssistantMessageFeedback(admin, { conversationId, messageId, value });
    if (!updated) return new Response('Message introuvable.', { status: 404 });
    return Response.json({ ok: true });
  } catch (err) {
    const { message } = reportError('public-chat.feedback_failed', err, { chatbotId, conversationId });
    return new Response(message, { status: 500 });
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const chatbotId: string | undefined = body?.chatbotId;
  const question: string | undefined = body?.question?.trim();
  const visitorId: unknown = body?.visitorId;
  const requestedConversationId: string | undefined = body?.conversationId;

  if (!chatbotId || !question || !isValidVisitorId(visitorId)) {
    return new Response('chatbotId, question et visitorId sont requis.', { status: 400 });
  }

  const ip = getClientIp(request);
  const rateLimit = checkPublicChatRateLimit(chatbotId, ip);
  if (!rateLimit.allowed) {
    if (rateLimit.blacklisted) {
      logWarn('public-chat.blacklisted_ip_blocked', { chatbotId, ip: ipFingerprint(ip) });
      return new Response('Accès bloqué.', { status: 403 });
    }
    logWarn('public-chat.rate_limited', { chatbotId, ip: ipFingerprint(ip) });
    return new Response('Trop de requêtes, réessayez dans un instant.', {
      status: 429,
      headers: rateLimit.retryAfterSeconds
        ? { 'Retry-After': String(rateLimit.retryAfterSeconds) }
        : undefined,
    });
  }

  const admin = getAdminClient();
  // Limite partagée par toutes les instances du serveur (audit du 2026-12-22, migration 0068).
  const shared = await checkPublicQuestionRate(admin, chatbotId, ip);
  if (!shared.allowed) {
    logWarn('public-chat.rate_limited_shared', { chatbotId, ip: ipFingerprint(ip), scope: shared.scope });
    return new Response(
      shared.scope === 'day' ? 'Limite de questions atteinte pour aujourd’hui, réessayez demain.' : 'Trop de requêtes, réessayez dans un instant.',
      { status: 429, headers: shared.retryAfterSeconds ? { 'Retry-After': String(shared.retryAfterSeconds) } : undefined }
    );
  }
  const access = await getAccessibleChatbot(admin, chatbotId, request);
  if (!access.ok) {
    logWarn('public-chat.post_blocked', { chatbotId, reason: access.reason });
    return new Response('Chatbot introuvable.', { status: 404 });
  }
  const { chatbot } = access;

  const { blocked } = await checkQuota(admin, {
    organizationId: chatbot.organization_id,
    plan: chatbot.plan,
    overageMode: chatbot.overage_mode,
  });
  if (blocked) {
    logWarn('public-chat.quota_blocked', { chatbotId: chatbot.id });
    return new Response(
      "Ce chatbot a atteint son quota pour ce mois. Merci de réessayer plus tard.",
      { status: 402 }
    );
  }

  const limits = await checkPublicLimits({
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    visitorId,
    plan: chatbot.plan,
  });
  if (!limits.allowed) {
    logWarn('public-chat.daily_limit', { chatbotId: chatbot.id, reason: limits.reason });
    return new Response(
      limits.reason === 'visitor_daily'
        ? "Vous avez atteint le nombre de questions possibles aujourd'hui. Revenez demain, ou contactez-nous directement."
        : "Ce chatbot a atteint son nombre de réponses pour aujourd'hui. Revenez demain, ou contactez-nous directement.",
      { status: 429 }
    );
  }

  if (requestedConversationId) {
    const owned = await getConversationForIdentity(admin, requestedConversationId, {
      chatbotId: chatbot.id,
      visitorId,
    });
    if (!owned) {
      return new Response('Conversation introuvable.', { status: 404 });
    }
  }

  const logCtx = { chatbotId: chatbot.id, organizationId: chatbot.organization_id, public: true };
  // Length, not content — see the GDPR note in lib/logger.ts.
  logInfo('public-chat.request', { ...logCtx, questionLength: question.length });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Compte les tokens de tous les appels au modèle de cette question
      // (docs/roadmap.md item 81).
      return withUsageMeter(async () => {
        try {
          const conversationId =
            requestedConversationId ??
            (await createConversation(admin, { chatbotId: chatbot.id, visitorId }));
          controller.enqueue(encoder.encode(sseEvent('conversation', { conversationId })));

          const history = requestedConversationId
            ? toChatTurns(await loadHistory(admin, conversationId))
            : [];

          // Prompt-only chatbots (docs/roadmap.md item 32) skip retrieval
          // entirely; see the matching comment in app/api/chat/route.ts.
          let chunks: RetrievedChunk[] = [];
          let isSmallTalk = false;
          let note: string | null = null;
          let referencedIds: string[] = [];
          let earlyCards: string[] = [];
          let think: ThinkStep;
          if (chatbot.use_documents) {
            const retrieval = await retrieveForQuestion({
              client: admin,
              organizationId: chatbot.organization_id,
              chatbotId: chatbot.id,
              question,
              history,
              // Real progress for widgets that show steps instead of rotating
              // messages (docs/roadmap.md item 51).
              onSearching: (topic) =>
                controller.enqueue(encoder.encode(sseEvent('status', { step: 'searching', topic }))),
            });
            chunks = retrieval.chunks;
            isSmallTalk = retrieval.rewritten.isSmallTalk;
            note = retrievalNote(retrieval);
            referencedIds = retrieval.referencedIds;
            earlyCards = earlyCardSources(retrieval);
            think = retrieval.steps.think;
          } else {
            think = (await loadAnswerSteps(admin, chatbot.id)).think;
          }

          let sources = answerSources(chunks, referencedIds, null);
          controller.enqueue(encoder.encode(sseEvent('sources', { sources })));

          // Cartes affichées avant le texte (roadmap V2 P3.31), remises dans l'ordre de la réponse à la fin.
          const sendProducts = createProductCardsSender(
            () => productCardsEnabled(admin, chatbot.id),
            (products) => controller.enqueue(encoder.encode(sseEvent('products', { products })))
          );
          if (PRODUCT_CARDS_ALLOWED_PLANS.includes(chatbot.plan)) await sendProducts(productCards(chunks, earlyCards));

          const notifyEmail = chatbot.allow_email_tool ? chatbot.notification_email : null;
          // Sans adresse de notification, le prospect est quand même gardé dans la liste (P6.35).
          const qualifiesLead =
            chatbot.allow_lead_qualification && !(await hasQualifiedLead(admin, chatbot.id, conversationId));
          // Outgoing webhook (docs/roadmap.md item 62) — real visitors only: the
          // dashboard test chat (app/api/chat/route.ts) never fires it, so a
          // team member trying the lead flow doesn't push fake leads into a CRM.
          // Chaque prospect est aussi enregistré pour la liste de l'onglet « Leads et intégrations ».
          const leadWebhook = createLeadWebhookNotifier(
            // Palier revérifié à l'envoi : le réglage peut dater d'un palier supérieur.
            LEAD_WEBHOOK_ALLOWED_PLANS.includes(chatbot.plan)
              ? resolveWebhookTarget(chatbot.lead_webhook_url, chatbot.lead_webhook_secret)
              : null,
            { chatbot: { id: chatbot.id, name: chatbot.name }, conversationId },
            { ...logCtx, conversationId }
          );
          const notifyWebhook = withLeadRecording(admin, { chatbotId: chatbot.id, conversationId }, leadWebhook, { ...logCtx, conversationId });
          // Lead chaud en attente de coordonnées : transmis par le serveur dès que le visiteur les écrit (H26).
          const pendingLeadSent =
            chatbot.allow_lead_qualification && requestedConversationId
              ? await completePendingLeadContact(admin, {
                  chatbotId: chatbot.id,
                  conversationId,
                  visitorMessage: question,
                  ownerEmail: chatbot.notification_email,
                  notifyWebhook: leadWebhook,
                  logCtx: { ...logCtx, conversationId },
                })
              : false;
          // Demandes de rendez-vous (docs/roadmap.md item 80) : agenda connecté au corpus.
          const calendarEnabled = !!chatbot.calendar_provider && CONNECTORS_ALLOWED_PLANS.includes(chatbot.plan);
          const calendarSettings = {
            durationMinutes: chatbot.meeting_duration_minutes,
            suggestSlots: chatbot.calendar_suggest_slots && SLOT_SUGGESTION_ALLOWED_PLANS.includes(chatbot.plan),
            booking: chatbot.calendar_booking,
          };
          const visitorMessages = [...history.filter((t) => t.role === 'user').map((t) => t.content), question];
          const botMessages = history.filter((t) => t.role === 'assistant').map((t) => t.content);
          // Coordonnées écrites après la question du bot, sans lead encore transmis : qualification appelée d'office (J6, le modèle l'oubliait).
          const forceQualification =
            qualifiesLead && (volunteersContact(question) || (hasContactDetails(question) && botAskedForContact(botMessages)));
          // Lead transmis dans ce tour (par le serveur ou d'office) : pas d'outil de rappel, qui redemanderait une confirmation (doublon).
          const callbackEmail = pendingLeadSent || forceQualification ? null : notifyEmail;
          const calendarTools =
            calendarEnabled && chatbot.calendar_provider
              ? createCalendarTools({
                  admin,
                  organizationId: chatbot.organization_id,
                  chatbotId: chatbot.id,
                  chatbotName: chatbot.name,
                  provider: chatbot.calendar_provider,
                  ownerEmail: chatbot.notification_email,
                  logCtx: { ...logCtx, conversationId },
                  visitorMessages,
                  ...calendarSettings,
                })
              : [];
          const combinedTools = [
            ...(callbackEmail
              ? [
                  createNotifyOwnerOfLeadTool(
                    callbackEmail,
                    visitorMessages,
                    { ...logCtx, conversationId },
                    chatbot.allow_visitor_uploads
                      ? () => loadConversationAttachments(admin, conversationId)
                      : undefined,
                    notifyWebhook
                  ),
                ]
              : []),
            ...(qualifiesLead
              ? [createLeadQualificationTool(
                  chatbot.notification_email,
                  visitorMessages,
                  botMessages,
                  { ...logCtx, conversationId },
                  notifyWebhook,
                  (summary, score) => recordPendingLead(admin, { chatbotId: chatbot.id, conversationId }, { summary, score }, { ...logCtx, conversationId })
                ),
              ]
              : []),
            ...calendarTools,
          ];
          const tools = combinedTools.length ? combinedTools : undefined;

          const toolsNote = [
            callbackEmail ? NOTIFY_OWNER_PROMPT_NOTE : null,
            qualifiesLead
              ? buildLeadQualificationPromptNote(chatbot.lead_qualification_criteria, chatbot.meeting_link, botAskedForContact(botMessages))
              : null,
            calendarTools.length ? buildCalendarPromptNote(calendarSettings, new Date()) : null,
            pendingLeadSent ? HOT_LEAD_SENT_NOTE : null,
          ]
            .filter(Boolean)
            .join('\n\n');

          // Files the visitor sent, read for the model (docs/roadmap.md item 63).
          // A brand-new conversation can't have any yet.
          const readsFiles =
            chatbot.allow_visitor_uploads &&
            chatbot.analyze_visitor_files &&
            VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(chatbot.plan);
          const fileEntries =
            readsFiles && requestedConversationId ? await loadConversationFileContents(admin, conversationId) : [];
          const fileContextBlock = buildFileContextBlock(fileEntries);
          const hasReadableFile = fileEntries.some(hasReadableText);

          const filesNote = visitorFilesNote({
            allowUploads: chatbot.allow_visitor_uploads,
            readsFiles,
            history,
            fileCount: fileEntries.length,
            publicScope: true,
          });

          const systemPrompt = buildSystemPrompt({
            systemPromptTemplate: chatbot.system_prompt_template,
            useDocuments: chatbot.use_documents,
            toolsNote: toolsNote || undefined,
            filesNote,
            publicScope: true,
          });
          // Extraits et texte des fichiers dans le dernier message, pas dans les instructions (item 92).
          const userMessage = buildUserMessage({
            question,
            contextChunks: chunks,
            useDocuments: chatbot.use_documents,
            filesBlock: readsFiles ? fileContextBlock : undefined,
            catalogNote: note,
          });

          controller.enqueue(encoder.encode(sseEvent('status', { step: 'writing' })));
          let answer = '';
          const gen = streamAnswer({
            systemPrompt,
            history,
            question: userMessage,
            tools,
            ...(forceQualification ? { forceToolFirst: 'score_and_route_lead' } : {}),
            cacheKey: `chatbot:${chatbot.id}`,
            think,
          });
          let step = await gen.next();
          while (!step.done) {
            answer += step.value;
            controller.enqueue(encoder.encode(sseEvent('token', { text: step.value })));
            step = await gen.next();
          }
          const { truncated } = step.value;
          // Fiches des références d'un guide : listées seulement si la réponse les cite (roadmap V2 P3.7).
          const cited = answerSources(chunks, referencedIds, answer);
          if (cited.length !== sources.length) {
            sources = cited;
            controller.enqueue(encoder.encode(sseEvent('sources', { sources })));
          }
          // Cartes produit sous la réponse (migration 0062), palier vérifié ici.
          let shownProducts: string[] = [];
          if (PRODUCT_CARDS_ALLOWED_PLANS.includes(chatbot.plan)) {
            shownProducts = (await sendProducts(productCards(chunks, sources, answer))).map((p) => p.title);
          }

          const { assistantMessageId } = await appendTurn(admin, conversationId, {
            question,
            answer,
            sources,
            // A question about the visitor's own file is answered from that file,
            // not from the documents: it isn't a gap in the knowledge base.
            // "Bonjour" or "merci" find nothing in the documents and shouldn't:
            // not a gap in the knowledge base either (see rewriteQuery).
            noContext: chatbot.use_documents && chunks.length === 0 && !hasReadableFile && !isSmallTalk,
          });

          if (truncated) {
            controller.enqueue(encoder.encode(sseEvent('truncated', {})));
            logWarn('public-chat.answer_truncated', logCtx);
          }
          controller.enqueue(encoder.encode(sseEvent('done', { messageId: assistantMessageId })));
          await recordProductStats(admin, chatbot.id, shownProducts, 'shown');
          await recordUsageEvent({
            organizationId: chatbot.organization_id,
            chatbotId: chatbot.id,
            kind: 'question',
            usage: currentUsage(),
            visitorId,
          });
          const usage = currentUsage();
          logInfo('public-chat.success', {
            ...logCtx,
            chunkCount: chunks.length,
            sourceCount: sources.length,
            inputTokens: usage?.inputTokens,
            cachedInputTokens: usage?.cachedInputTokens,
            cacheWriteTokens: usage?.cacheWriteTokens,
          });
        } catch (err) {
          // Never the raw exception text (a Postgres or OpenAI message) — the
          // visitor gets a plain sentence plus a reference found in the logs.
          const { message } = reportError('public-chat.failed', err, logCtx);
          controller.enqueue(encoder.encode(sseEvent('error', { message })));
        } finally {
          controller.close();
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
