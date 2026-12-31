import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { isUuid, parseFeedbackValue, setAssistantMessageFeedback } from '@/lib/chat/feedback';
import { streamAnswer, thinksBeforeWriting, type AgentIntent } from '@/lib/ai/openai';
import { answerSources, earlyCardSources, retrievalNote, retrieveForQuestion } from '@/lib/rag/retrieve';
import {
  createNotifyOwnerOfLeadTool,
  NOTIFY_OWNER_PROMPT_NOTE,
  createLeadQualificationTool,
  createGenerateDocumentTool,
  GENERATE_DOCUMENT_PROMPT_NOTE,
  buildLeadQualificationPromptNote,
} from '@/lib/agent/agenticTools';
import type { RetrievedChunk } from '@/lib/rag/elasticsearch';
import { buildSystemPrompt, buildUserMessage } from '@/lib/ai/prompts';
import { logInfo, logWarn } from '@/lib/logger';
import { reportDbError, reportError } from '@/lib/reportError';
import { checkRateLimit } from '@/lib/chat/rateLimit';
import { checkQuota, recordUsageEvent } from '@/lib/billing/usage';
import { createGeneratedDocument } from '@/lib/documents/generatedDocuments';
import {
  buildAssistantCalendarPromptNote,
  buildCalendarPromptNote,
  createAssistantCalendarTools,
  createCalendarTools,
} from '@/lib/calendar/calendarTools';
import { loadConversationAttachments, loadConversationFileContents, visitorFilesNote } from '@/lib/chat/conversationFiles';
import { buildFileContextBlock } from '@/lib/rag/fileContext';
import { createProductCardsSender, productCards, productCardsEnabled } from '@/lib/chat/productCards';
import { listConnections } from '@/lib/connectors/connections';
import {
  CONNECTORS_ALLOWED_PLANS,
  DOCUMENT_AGENT_ALLOWED_PLANS,
  GENERATED_DOCS_ALLOWED_PLANS,
  PRODUCT_CARDS_ALLOWED_PLANS,
  SLOT_SUGGESTION_ALLOWED_PLANS,
  VISITOR_FILE_ANALYSIS_ALLOWED_PLANS,
} from '@/lib/billing/plans';
import { AGENT_TOOL_ROUNDS, buildAgentPromptNote, createDocumentAgentTools } from '@/lib/agent/documentAgent';
import { enabledAgentTools, intentNeedsTool, type AgentToolId } from '@/lib/agent/agentTools';
import { corpusKind } from '@/lib/ai/corpusModels';
import { reminderInstant } from '@/lib/tasks/taskDates';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { loadAnswerSteps, type ThinkStep } from '@/lib/chat/answerSteps';
import { answerTimings, type SearchTimings } from '@/lib/chat/answerTimings';
import {
  createConversation,
  listConversations,
  getConversationForIdentity,
  loadHistory,
  toChatTurns,
  appendTurn,
  saveWorkingNotes,
  WORKING_NOTES_MAX_CHARS,
} from '@/lib/chat/conversations';

// No cap on answer length (see lib/ai/openai.ts) means a genuinely long answer
// can take a while to stream — give it more room than a typical short reply
// would need, so the platform doesn't kill the invocation mid-stream.
export const maxDuration = 120;

// Outils dont le résultat est gardé avec la réponse (item 86).
const AGENT_NOTED_TOOLS = new Set([
  'lire_dans_documents',
  'lire_champs_extraits',
  'calculer',
  'calculer_par_groupe',
  'calculer_dates',
  'comparer_documents',
]);

function sseEvent(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

// With no conversationId: lists this chatbot's saved conversations for the
// caller (for the conversation switcher). With one: replays its messages,
// after verifying it actually belongs to the caller.
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response('Non authentifié.', { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const chatbotId = params.get('chatbotId');
  const conversationId = params.get('conversationId');
  if (!chatbotId) {
    return new Response('chatbotId est requis.', { status: 400 });
  }

  try {
    if (!conversationId) {
      const conversations = await listConversations(supabase, { chatbotId, userId: user.id });
      // Dernière conversation jointe à la liste : un seul aller-retour à l'ouverture du chat.
      const messages = conversations.length > 0 ? await loadHistory(supabase, conversations[0].id) : [];
      return Response.json({ conversations, messages });
    }

    const owned = await getConversationForIdentity(supabase, conversationId, {
      chatbotId,
      userId: user.id,
    });
    if (!owned) {
      return new Response('Conversation introuvable.', { status: 404 });
    }
    const history = await loadHistory(supabase, conversationId);
    return Response.json({ messages: history });
  } catch (err) {
    const { message } = reportError('chat.history_failed', err, { userId: user.id, chatbotId, conversationId });
    return new Response(message, { status: 500 });
  }
}

// Deletes one conversation (e.g. from a "supprimer" action in the switcher).
export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response('Non authentifié.', { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const chatbotId = params.get('chatbotId');
  const conversationId = params.get('conversationId');
  if (!chatbotId || !conversationId) {
    return new Response('chatbotId et conversationId sont requis.', { status: 400 });
  }

  // RLS (conversations_delete) enforces org ownership; scoping to
  // user_id = caller here on top of that ensures deleting your own
  // conversation can't touch a teammate's for the same chatbot.
  const { error } = await supabase
    .from('conversations')
    .delete()
    .eq('id', conversationId)
    .eq('chatbot_id', chatbotId)
    .eq('user_id', user.id);

  if (error) {
    const { message } = reportDbError('chat.delete_failed', error, { userId: user.id, chatbotId, conversationId });
    return new Response(message, { status: 400 });
  }
  return Response.json({ ok: true });
}

// Rates one answer 👍/👎 (roadmap item 59). Ownership is checked through the
// caller's RLS client; the write itself goes through the admin client because
// `messages` has no update policy (members must not be able to edit content).
export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response('Non authentifié.', { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const chatbotId: unknown = body?.chatbotId;
  const conversationId: unknown = body?.conversationId;
  const messageId: unknown = body?.messageId;
  const value = parseFeedbackValue(body?.value);

  if (!isUuid(chatbotId) || !isUuid(conversationId) || !isUuid(messageId) || value === undefined) {
    return new Response('chatbotId, conversationId, messageId et value sont requis.', { status: 400 });
  }

  try {
    const owned = await getConversationForIdentity(supabase, conversationId, {
      chatbotId,
      userId: user.id,
    });
    if (!owned) return new Response('Conversation introuvable.', { status: 404 });

    const updated = await setAssistantMessageFeedback(getAdminClient(), { conversationId, messageId, value });
    if (!updated) return new Response('Message introuvable.', { status: 404 });
    return Response.json({ ok: true });
  } catch (err) {
    const { message } = reportError('chat.feedback_failed', err, { userId: user.id, chatbotId, conversationId });
    return new Response(message, { status: 500 });
  }
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response('Non authentifié.', { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const chatbotId: string | undefined = body?.chatbotId;
  const question: string | undefined = body?.question?.trim();
  const requestedConversationId: string | undefined = body?.conversationId;

  if (!chatbotId || !question) {
    return new Response('chatbotId et question sont requis.', { status: 400 });
  }

  // Defense in depth — the public endpoint is the real abuse vector (see
  // app/api/public-chat/route.ts), but a sane per-user cap here costs
  // nothing and guards against a runaway client loop.
  const rateLimit = checkRateLimit(`chat:${user.id}`);
  if (!rateLimit.allowed) {
    logWarn('chat.rate_limited', { userId: user.id, chatbotId });
    return new Response('Trop de requêtes, réessayez dans un instant.', {
      status: 429,
      headers: rateLimit.retryAfterSeconds
        ? { 'Retry-After': String(rateLimit.retryAfterSeconds) }
        : undefined,
    });
  }

  // RLS scopes this to chatbots the caller's org owns.
  const { data: chatbot, error: chatbotError } = await supabase
    .from('chatbots')
    .select(
      'id, name, organization_id, use_case, allow_document_generation, calendar_provider, calendar_booking, calendar_suggest_slots, meeting_duration_minutes, allow_visitor_uploads, analyze_visitor_files, system_prompt_template, use_documents, allow_email_tool, notification_email, allow_lead_qualification, lead_qualification_criteria, meeting_link, organizations!inner(plan, overage_mode)'
    )
    .eq('id', chatbotId)
    .single();

  if (chatbotError || !chatbot) {
    logWarn('chat.chatbot_not_found', { userId: user.id, chatbotId, error: chatbotError?.message });
    return new Response('Corpus introuvable.', { status: 404 });
  }

  const org = Array.isArray(chatbot.organizations) ? chatbot.organizations[0] : chatbot.organizations;
  const { blocked } = await checkQuota(supabase, {
    organizationId: chatbot.organization_id,
    plan: org.plan,
    overageMode: org.overage_mode,
  });
  if (blocked) {
    logWarn('chat.quota_blocked', { userId: user.id, chatbotId: chatbot.id });
    return new Response(
      org.plan === 'free'
        ? 'Quota de crédits atteint pour ce mois. Passez à un palier payant pour continuer (page Abonnement).'
        : 'Quota de crédits atteint pour ce mois. Passez à un palier supérieur ou activez le débit automatique dans Paramètres > Organisation.',
      { status: 402 }
    );
  }

  if (requestedConversationId) {
    const owned = await getConversationForIdentity(supabase, requestedConversationId, {
      chatbotId: chatbot.id,
      userId: user.id,
    });
    if (!owned) {
      return new Response('Conversation introuvable.', { status: 404 });
    }
  }

  const logCtx = { chatbotId: chatbot.id, organizationId: chatbot.organization_id, userId: user.id };
  // Un analyseur répond toujours à partir de ses documents, quel que soit
  // l'ancien réglage (il n'est plus proposé pour ce type).
  const useDocuments = chatbot.use_documents || chatbot.use_case === 'paperwork_digitizer';
  // Length, not content — see the GDPR note in lib/logger.ts.
  logInfo('chat.request', { ...logCtx, questionLength: question.length });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Compte les tokens de tous les appels au modèle de cette question
      // (docs/roadmap.md item 81).
      return withUsageMeter(async () => {
        try {
          const conversationId =
            requestedConversationId ??
            (await createConversation(supabase, { chatbotId: chatbot.id, userId: user.id }));
          // Tell the client which conversation this reply belongs to — it
          // needs this to keep sending follow-ups to the same thread,
          // especially the first message of a brand new one.
          controller.enqueue(encoder.encode(sseEvent('conversation', { conversationId })));

          const history = requestedConversationId
            ? toChatTurns(await loadHistory(supabase, conversationId))
            : [];

          // Prompt-only chatbots (docs/roadmap.md item 32) skip retrieval
          // entirely: no documents to search, and forcing the "answer only
          // from documents" instruction with zero chunks would make the model
          // refuse every question instead of using what's in the prompt.
          let chunks: RetrievedChunk[] = [];
          let isSmallTalk = false;
          let agentIntent: AgentIntent = 'aucun';
          let note: string | null = null;
          let referencedIds: string[] = [];
          let earlyCards: string[] = [];
          let searchTimings: SearchTimings | null = null;
          let think: ThinkStep;
          if (useDocuments) {
            const retrieval = await retrieveForQuestion({
              client: supabase,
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
            agentIntent = retrieval.rewritten.agentIntent ?? 'aucun';
            note = retrievalNote(retrieval);
            referencedIds = retrieval.referencedIds;
            earlyCards = earlyCardSources(retrieval);
            searchTimings = retrieval.timings;
            think = retrieval.steps.think;
          } else {
            think = (await loadAnswerSteps(supabase, chatbot.id)).think;
          }

          let sources = answerSources(chunks, referencedIds, null);
          // Documents où l'agent a trouvé l'information (item 84), ajoutés aux sources.
          const agentSources = new Set<string>();
          controller.enqueue(encoder.encode(sseEvent('sources', { sources })));

          // Cartes affichées avant le texte (roadmap V2 P3.31), remises dans l'ordre de la réponse à la fin.
          const sendProducts = createProductCardsSender(
            () => productCardsEnabled(supabase, chatbot.id),
            (products) => controller.enqueue(encoder.encode(sseEvent('products', { products })))
          );
          if (PRODUCT_CARDS_ALLOWED_PLANS.includes(org.plan)) await sendProducts(productCards(chunks, earlyCards));

          const notifyEmail = chatbot.allow_email_tool ? chatbot.notification_email : null;
          const leadQualificationEmail = chatbot.allow_lead_qualification ? chatbot.notification_email : null;
          const canGenerateDocuments =
            chatbot.use_case !== 'site_widget' && chatbot.allow_document_generation && GENERATED_DOCS_ALLOWED_PLANS.includes(org.plan);
          // Agenda d'un assistant privé (docs/roadmap.md item 83) : lecture, et
          // création d'événements si l'administrateur l'a autorisée.
          const calendarProvider =
            chatbot.use_case !== 'site_widget' && CONNECTORS_ALLOWED_PLANS.includes(org.plan) ? chatbot.calendar_provider : null;
          const calendarConnection = calendarProvider
            ? (await listConnections(supabase, chatbot.organization_id)).find(
                (c) => c.provider === calendarProvider && c.permissions.includes('calendar_read')
              )
            : undefined;
          const calendarCanWrite = !!calendarConnection?.permissions.includes('calendar_write');
          // Outils de l'agent (docs/roadmap.md items 84 et 85) : corpus privés,
          // à partir du palier Solo, selon les outils activés dans Capacités.
          // Lu à part : avant la migration 0044, la colonne n'existe pas et le
          // chat doit continuer de répondre (tous les outils actifs).
          let agentTools: Set<AgentToolId> = new Set();
          if (chatbot.use_case !== 'site_widget' && DOCUMENT_AGENT_ALLOWED_PLANS.includes(org.plan)) {
            const { data: agentSettings } = await supabase
              .from('chatbots')
              .select('agent_tools_disabled')
              .eq('id', chatbot.id)
              .maybeSingle();
            agentTools = enabledAgentTools(
              corpusKind(chatbot.use_case),
              agentSettings?.agent_tools_disabled ?? [],
              useDocuments
            );
          }
          const documentAgent = agentTools.size > 0;
          const visitorMessages = [...history.filter((t) => t.role === 'user').map((t) => t.content), question];
          const botMessages = history.filter((t) => t.role === 'assistant').map((t) => t.content);
          // Test d'un corpus public : mêmes outils d'agenda et même lecture des
          // fichiers que le widget, pour tout vérifier avant de publier.
          const isSite = chatbot.use_case === 'site_widget';
          const siteCalendarSettings = {
            durationMinutes: chatbot.meeting_duration_minutes,
            suggestSlots: chatbot.calendar_suggest_slots && SLOT_SUGGESTION_ALLOWED_PLANS.includes(org.plan),
            booking: chatbot.calendar_booking,
          };
          const siteCalendarTools =
            isSite && chatbot.calendar_provider && CONNECTORS_ALLOWED_PLANS.includes(org.plan)
              ? createCalendarTools({
                  admin: getAdminClient(),
                  organizationId: chatbot.organization_id,
                  chatbotId: chatbot.id,
                  chatbotName: chatbot.name,
                  provider: chatbot.calendar_provider,
                  ownerEmail: chatbot.notification_email,
                  logCtx: { ...logCtx, conversationId },
                  visitorMessages,
                  ...siteCalendarSettings,
                })
              : [];
          const readsFiles =
            isSite &&
            chatbot.allow_visitor_uploads &&
            chatbot.analyze_visitor_files &&
            VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(org.plan);
          const fileEntries =
            readsFiles && requestedConversationId ? await loadConversationFileContents(getAdminClient(), conversationId) : [];
          const combinedTools = [
            ...(notifyEmail
              ? [
                  createNotifyOwnerOfLeadTool(
                    notifyEmail,
                    visitorMessages,
                    { ...logCtx, conversationId },
                    isSite && chatbot.allow_visitor_uploads
                      ? () => loadConversationAttachments(getAdminClient(), conversationId)
                      : undefined
                  ),
                ]
              : []),
            ...(leadQualificationEmail
              ? [createLeadQualificationTool(leadQualificationEmail, visitorMessages, botMessages, { ...logCtx, conversationId })]
              : []),
            // Documents générés (docs/roadmap.md item 74) : corpus privés seulement.
            ...(canGenerateDocuments
              ? [
                  createGenerateDocumentTool(
                    (title, content) =>
                      createGeneratedDocument(supabase, {
                        organizationId: chatbot.organization_id,
                        chatbotId: chatbot.id,
                        createdBy: user.id,
                        title,
                        content,
                        origin: 'chat',
                      }),
                    { ...logCtx, conversationId }
                  ),
                ]
              : []),
            ...(calendarProvider && calendarConnection
              ? createAssistantCalendarTools({
                  admin: getAdminClient(),
                  organizationId: chatbot.organization_id,
                  provider: calendarProvider,
                  canWrite: calendarCanWrite,
                  logCtx: { ...logCtx, conversationId },
                })
              : []),
            ...siteCalendarTools,
            ...(documentAgent
              ? createDocumentAgentTools({
                  supabase,
                  chatbotId: chatbot.id,
                  enabled: agentTools,
                  onStatus: (status) => controller.enqueue(encoder.encode(sseEvent('status', status))),
                  onDocumentsUsed: (filenames) => filenames.forEach((f) => agentSources.add(f)),
                  // Un tableau est un document généré : il suit l'interrupteur « Documents générés ».
                  saveDocument: canGenerateDocuments
                    ? (title, content) =>
                        createGeneratedDocument(supabase, {
                          organizationId: chatbot.organization_id,
                          chatbotId: chatbot.id,
                          createdBy: user.id,
                          title,
                          content,
                          origin: 'chat',
                        })
                    : undefined,
                  createTasks: async (tasks) => {
                    const now = Date.now();
                    const { data, error } = await supabase
                      .from('tasks')
                      .insert(
                        tasks.map((t) => {
                          const remindAt = reminderInstant(t.dueDate, t.dueTime, t.remindBeforeMinutes);
                          return {
                            organization_id: chatbot.organization_id,
                            created_by: user.id,
                            chatbot_id: chatbot.id,
                            title: t.title,
                            description: t.description,
                            due_date: t.dueDate,
                            due_time: t.dueTime,
                            priority: t.priority,
                            remind_before_minutes: t.remindBeforeMinutes,
                            reminder_sent_at: remindAt && remindAt.getTime() <= now ? new Date(now).toISOString() : null,
                          };
                        })
                      )
                      .select('id');
                    if (error) throw new Error('Création des actions impossible');
                    return data?.length ?? 0;
                  },
                  logCtx: { ...logCtx, conversationId },
                })
              : []),
          ];
          const tools = combinedTools.length ? combinedTools : undefined;

          const toolsNote = [
            notifyEmail ? NOTIFY_OWNER_PROMPT_NOTE : null,
            leadQualificationEmail
              ? buildLeadQualificationPromptNote(chatbot.lead_qualification_criteria, chatbot.meeting_link)
              : null,
            canGenerateDocuments ? GENERATE_DOCUMENT_PROMPT_NOTE : null,
            calendarConnection ? buildAssistantCalendarPromptNote(calendarCanWrite, new Date()) : null,
            siteCalendarTools.length ? buildCalendarPromptNote(siteCalendarSettings, new Date()) : null,
            documentAgent ? buildAgentPromptNote(agentTools) : null,
          ]
            .filter(Boolean)
            .join('\n\n');

          const systemPrompt = buildSystemPrompt({
            systemPromptTemplate: chatbot.system_prompt_template,
            useDocuments,
            toolsNote: toolsNote || undefined,
            ...(isSite && {
              filesNote: visitorFilesNote({
                allowUploads: chatbot.allow_visitor_uploads,
                readsFiles,
                history,
                fileCount: fileEntries.length,
                // Même règle que le widget pour le test d'un corpus public.
                publicScope: true,
              }),
              // Même périmètre que le widget : le test refuse ce que les visiteurs se verraient refuser.
              publicScope: true,
            }),
          });
          // Extraits dans le dernier message, pas dans les instructions (item 92).
          const userMessage = buildUserMessage({
            question,
            contextChunks: chunks,
            useDocuments,
            catalogNote: note,
            filesBlock: readsFiles ? buildFileContextBlock(fileEntries) : undefined,
          });

          controller.enqueue(encoder.encode(sseEvent('status', { step: 'writing' })));
          const writingAt = performance.now();
          let firstWordAt: number | null = null;
          let toolCalls = 0;
          let answer = '';
          // Données lues par les outils de l'agent (item 86) : gardées avec la
          // réponse pour les tours suivants et affichées en détail sous elle.
          // La liste des documents n'en fait pas partie (longue, et refaite à
          // la demande) : les lignes lues donnent déjà chaque nom.
          const workingNotes: string[] = [];
          const gen = streamAnswer({
            systemPrompt,
            history,
            question: userMessage,
            tools,
            cacheKey: `chatbot:${chatbot.id}`,
            think,
            maxToolRounds: documentAgent ? AGENT_TOOL_ROUNDS : 1,
            // Item 87 : la demande a été classée à part ; si elle appelle un outil
            // actif, le modèle doit en utiliser un au lieu de répondre de tête.
            requireToolFirst: documentAgent && intentNeedsTool(agentIntent, agentTools),
            onToolResult: (name, _args, result) => {
              toolCalls += 1;
              if (AGENT_NOTED_TOOLS.has(name)) workingNotes.push(`▸ ${name}\n${result}`);
            },
          });
          let step = await gen.next();
          while (!step.done) {
            firstWordAt ??= performance.now();
            answer += step.value;
            controller.enqueue(encoder.encode(sseEvent('token', { text: step.value })));
            step = await gen.next();
          }
          const { truncated } = step.value;
          const timings = answerTimings(
            { start: startedAt, writing: writingAt, firstWord: firstWordAt, end: performance.now() },
            searchTimings,
            { thinks: thinksBeforeWriting(tools, think), toolCalls }
          );
          controller.enqueue(encoder.encode(sseEvent('timings', timings)));
          // Fiches des références d'un guide : listées seulement si la réponse les cite (roadmap V2 P3.7).
          const cited = answerSources(chunks, referencedIds, answer);
          if (agentSources.size > 0 || cited.length !== sources.length) {
            sources = Array.from(new Set([...cited, ...agentSources]));
            controller.enqueue(encoder.encode(sseEvent('sources', { sources })));
          }
          // Cartes produit, comme dans le widget (migration 0062).
          if (PRODUCT_CARDS_ALLOWED_PLANS.includes(org.plan)) {
            await sendProducts(productCards(chunks, sources, answer));
          }

          const { assistantMessageId } = await appendTurn(supabase, conversationId, {
            question,
            answer,
            sources,
            noContext: useDocuments && chunks.length === 0 && !isSmallTalk,
          });
          if (workingNotes.length > 0) {
            const notes = workingNotes.join('\n\n').slice(0, WORKING_NOTES_MAX_CHARS);
            controller.enqueue(encoder.encode(sseEvent('notes', { notes })));
            await saveWorkingNotes(getAdminClient(), { conversationId, messageId: assistantMessageId, notes });
          }

          if (truncated) {
            controller.enqueue(encoder.encode(sseEvent('truncated', {})));
            logWarn('chat.answer_truncated', logCtx);
          }
          controller.enqueue(encoder.encode(sseEvent('done', { messageId: assistantMessageId })));
          await recordUsageEvent({
            organizationId: chatbot.organization_id,
            chatbotId: chatbot.id,
            kind: 'question',
            usage: currentUsage(),
          });
          const usage = currentUsage();
          logInfo('chat.success', {
            ...logCtx,
            chunkCount: chunks.length,
            sourceCount: sources.length,
            inputTokens: usage?.inputTokens,
            cachedInputTokens: usage?.cachedInputTokens,
            cacheWriteTokens: usage?.cacheWriteTokens,
          });
        } catch (err) {
          // Never the raw exception text — see lib/userErrors.ts.
          const { message } = reportError('chat.failed', err, logCtx);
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
