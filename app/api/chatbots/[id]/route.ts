import { NextResponse } from 'next/server';
import { reportDbError } from '@/lib/reportError';
import { createClient } from '@/lib/supabase/server';
import { normalizeOrigin } from '@/lib/chat/embedAccess';
import { deleteChatbotChunks } from '@/lib/rag/elasticsearch';
import { removeConversationFiles } from '@/lib/chat/conversationFiles';
import {
  AI_INDEXING_ALLOWED_PLANS,
  GENERATED_DOCS_ALLOWED_PLANS,
  SLOT_SUGGESTION_ALLOWED_PLANS,
  VISITOR_FILE_ANALYSIS_ALLOWED_PLANS,
} from '@/lib/billing/plans';
import { getAdminClient } from '@/lib/supabase/admin';
import { removeChatbotLogos } from '@/lib/chat/chatbotLogo';
import { isSourceRefreshFrequency } from '@/lib/connectors/sourceRefreshRules';
import { validateWebhookUrl } from '@/lib/agent/leadWebhook';
import { prepareWebhookUpdate } from '@/lib/agent/leadWebhookConfig';
import type { CalendarProvider, ChatbotUseCase, CorpusTypeId, SourceRefreshFrequency } from '@/types/database';
import { isCorpusVisibility, planVisibilityChange, type CorpusVisibility } from '@/lib/chat/corpusVisibility';
import {
  parseOptionalText,
  parseSuggestedQuestions,
  MAX_BOT_NAME_CHARS,
  MAX_WELCOME_MESSAGE_CHARS,
} from '@/lib/chat/widgetAppearance';
import { logInfo, logError } from '@/lib/logger';
import { WIDGET_TEASER_MAX_CHARS } from '@/lib/chat/widgetTeaser';
import { invalidateWidgetConfig } from '@/lib/chat/cachedWidgetConfig';
import { isAgentToolId } from '@/lib/agent/agentTools';
import { parseSections, type KnowledgeSection } from '@/lib/ai/corpusModels';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const systemPromptTemplate: string | undefined = body?.systemPromptTemplate;
  const name: string | undefined = body?.name?.trim();
  const isPublic: boolean | undefined = body?.isPublic;
  const allowedOriginsInput: unknown = body?.allowedOrigins;
  const useDocuments: boolean | undefined = body?.useDocuments;
  const useAiIndexing: boolean | undefined = body?.useAiIndexing;
  const allowEmailTool: boolean | undefined = body?.allowEmailTool;
  const allowVisitorUploads: boolean | undefined = body?.allowVisitorUploads;
  const analyzeVisitorFiles: boolean | undefined = body?.analyzeVisitorFiles;
  const allowVisitorDictation: boolean | undefined =
    typeof body?.allowVisitorDictation === 'boolean' ? body.allowVisitorDictation : undefined;
  // Cartes produit (migration 0062) : le palier est vérifié au moment de répondre, pas ici.
  const showProductCards: boolean | undefined =
    typeof body?.showProductCards === 'boolean' ? body.showProductCards : undefined;
  // Bulle d'invitation du widget (migration 0064).
  const widgetTeaserEnabled: boolean | undefined =
    typeof body?.widgetTeaserEnabled === 'boolean' ? body.widgetTeaserEnabled : undefined;
  const widgetTeaserTextInput: unknown = body?.widgetTeaserText;
  const allowLeadQualification: boolean | undefined = body?.allowLeadQualification;
  const showLoadingSteps: boolean | undefined = body?.showLoadingSteps;
  const loadingMessagesInput: unknown = body?.loadingMessages;
  const notificationEmailInput: unknown = body?.notificationEmail;
  const leadQualificationCriteriaInput: unknown = body?.leadQualificationCriteria;
  const meetingLinkInput: unknown = body?.meetingLink;
  const botNameInput: unknown = body?.botName;
  const welcomeMessageInput: unknown = body?.welcomeMessage;
  const suggestedQuestionsInput: unknown = body?.suggestedQuestions;
  const sourceRefreshInput: unknown = body?.sourceRefresh;
  const leadWebhookUrlInput: unknown = body?.leadWebhookUrl;
  const regenerateWebhookSecret = body?.regenerateWebhookSecret === true;
  const allowTaskCreation: boolean | undefined =
    typeof body?.allowTaskCreation === 'boolean' ? body.allowTaskCreation : undefined;
  const taskReminderEmailInput: unknown = body?.taskReminderEmail;
  const visibilityInput: unknown = body?.visibility;
  const allowDocumentGeneration: boolean | undefined =
    typeof body?.allowDocumentGeneration === 'boolean' ? body.allowDocumentGeneration : undefined;
  // Outils de l'agent désactivés (docs/roadmap.md item 85) : identifiants inconnus ignorés.
  const agentToolsDisabled: string[] | undefined = Array.isArray(body?.agentToolsDisabled)
    ? Array.from(new Set((body.agentToolsDisabled as unknown[]).filter(isAgentToolId)))
    : undefined;
  const generatedAutoMemory: boolean | undefined =
    typeof body?.generatedAutoMemory === 'boolean' ? body.generatedAutoMemory : undefined;
  const generatedAutoEmailInput: unknown = body?.generatedAutoEmail;
  const calendarProviderInput: unknown = body?.calendarProvider;
  const calendarSuggestSlots: boolean | undefined =
    typeof body?.calendarSuggestSlots === 'boolean' ? body.calendarSuggestSlots : undefined;
  const meetingDurationInput: unknown = body?.meetingDurationMinutes;
  // Demande transmise ou réservation directe (docs/roadmap.md item 83).
  const calendarBookingInput: unknown = body?.calendarBooking;
  if (calendarBookingInput !== undefined && calendarBookingInput !== 'request' && calendarBookingInput !== 'book') {
    return NextResponse.json({ error: 'Mode de rendez-vous inconnu.' }, { status: 400 });
  }
  const calendarBooking = calendarBookingInput as 'request' | 'book' | undefined;

  // Envoi automatique des documents générés (docs/roadmap.md item 74).
  let generatedAutoEmail: string | null | undefined;
  if (generatedAutoEmailInput !== undefined) {
    if (generatedAutoEmailInput === null || generatedAutoEmailInput === '') generatedAutoEmail = null;
    else if (
      typeof generatedAutoEmailInput === 'string' &&
      generatedAutoEmailInput.trim().length <= 254 &&
      EMAIL_RE.test(generatedAutoEmailInput.trim())
    ) {
      generatedAutoEmail = generatedAutoEmailInput.trim();
    } else {
      return NextResponse.json({ error: "Cette adresse email n'est pas valide." }, { status: 400 });
    }
  }

  // Agenda utilisé pour les demandes de rendez-vous (docs/roadmap.md item 80).
  let calendarProvider: CalendarProvider | null | undefined;
  if (calendarProviderInput !== undefined) {
    if (calendarProviderInput === null || calendarProviderInput === '') calendarProvider = null;
    else if (calendarProviderInput === 'google' || calendarProviderInput === 'microsoft') {
      calendarProvider = calendarProviderInput;
    } else {
      return NextResponse.json({ error: 'Agenda inconnu.' }, { status: 400 });
    }
  }
  let meetingDurationMinutes: number | undefined;
  if (meetingDurationInput !== undefined) {
    if (
      typeof meetingDurationInput !== 'number' ||
      !Number.isInteger(meetingDurationInput) ||
      meetingDurationInput < 15 ||
      meetingDurationInput > 240
    ) {
      return NextResponse.json({ error: 'La durée doit être comprise entre 15 et 240 minutes.' }, { status: 400 });
    }
    meetingDurationMinutes = meetingDurationInput;
  }

  // Visibilité public/privé (docs/roadmap.md item 76) : appliquée plus bas,
  // une fois l'état du corpus lu.
  let visibility: CorpusVisibility | undefined;
  if (visibilityInput !== undefined) {
    if (!isCorpusVisibility(visibilityInput)) {
      return NextResponse.json({ error: 'visibility doit valoir public ou private.' }, { status: 400 });
    }
    visibility = visibilityInput;
  }

  // Adresse des rappels de tâches : vide = le créateur de chaque tâche.
  let taskReminderEmail: string | null | undefined;
  if (taskReminderEmailInput !== undefined) {
    if (taskReminderEmailInput === null || taskReminderEmailInput === '') {
      taskReminderEmail = null;
    } else if (typeof taskReminderEmailInput === 'string') {
      const trimmed = taskReminderEmailInput.trim();
      if (trimmed === '') taskReminderEmail = null;
      else if (trimmed.length > 254 || !EMAIL_RE.test(trimmed)) {
        return NextResponse.json({ error: "Cette adresse email n'est pas valide." }, { status: 400 });
      } else taskReminderEmail = trimmed;
    } else {
      return NextResponse.json({ error: 'taskReminderEmail doit être une chaîne (ou null).' }, { status: 400 });
    }
  }

  // Outgoing lead webhook (docs/roadmap.md item 62): shape check here, plan
  // entitlement / public address / secret generation in prepareWebhookUpdate.
  let leadWebhookUrl: string | null | undefined;
  if (leadWebhookUrlInput !== undefined) {
    const parsed = validateWebhookUrl(leadWebhookUrlInput);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    leadWebhookUrl = parsed.value;
  }

  // Automatic refresh of web pages (docs/roadmap.md item 61).
  let sourceRefresh: SourceRefreshFrequency | undefined;
  if (sourceRefreshInput !== undefined) {
    if (!isSourceRefreshFrequency(sourceRefreshInput)) {
      return NextResponse.json({ error: 'sourceRefresh doit valoir off, daily ou weekly.' }, { status: 400 });
    }
    sourceRefresh = sourceRefreshInput;
  }

  // Widget appearance (docs/roadmap.md item 60) — plain display text shown to
  // visitors; null or empty clears it.
  let botName: string | null | undefined;
  if (botNameInput !== undefined) {
    const parsed = parseOptionalText(botNameInput, 'Le nom du bot', MAX_BOT_NAME_CHARS);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    botName = parsed.value;
  }
  let widgetTeaserText: string | null | undefined;
  if (widgetTeaserTextInput !== undefined) {
    const parsed = parseOptionalText(widgetTeaserTextInput, "Le texte de l'invitation", WIDGET_TEASER_MAX_CHARS);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    widgetTeaserText = parsed.value;
  }
  let welcomeMessage: string | null | undefined;
  if (welcomeMessageInput !== undefined) {
    const parsed = parseOptionalText(welcomeMessageInput, "Le message d'accueil", MAX_WELCOME_MESSAGE_CHARS);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    welcomeMessage = parsed.value;
  }
  let suggestedQuestions: string[] | null | undefined;
  if (suggestedQuestionsInput !== undefined) {
    const parsed = parseSuggestedQuestions(suggestedQuestionsInput);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    suggestedQuestions = parsed.value;
  }

  // null or empty string clears it; anything else must look like an email.
  let notificationEmail: string | null | undefined;
  if (notificationEmailInput !== undefined) {
    if (notificationEmailInput === null) {
      notificationEmail = null;
    } else if (typeof notificationEmailInput === 'string') {
      const trimmed = notificationEmailInput.trim();
      if (trimmed === '') {
        notificationEmail = null;
      } else if (trimmed.length > 254 || !EMAIL_RE.test(trimmed)) {
        return NextResponse.json({ error: "Cette adresse email n'est pas valide." }, { status: 400 });
      } else {
        notificationEmail = trimmed;
      }
    } else {
      return NextResponse.json({ error: 'notificationEmail doit être une chaîne (ou null).' }, { status: 400 });
    }
  }

  // null (explicit reset to the app default) or a non-empty array of
  // trimmed, non-empty strings — docs/roadmap.md item 47.
  let loadingMessages: string[] | null | undefined;
  if (loadingMessagesInput !== undefined) {
    if (loadingMessagesInput === null) {
      loadingMessages = null;
    } else if (
      Array.isArray(loadingMessagesInput) &&
      loadingMessagesInput.every((m) => typeof m === 'string')
    ) {
      loadingMessages = loadingMessagesInput.map((m) => m.trim()).filter(Boolean);
      if (loadingMessages.length === 0) loadingMessages = null;
    } else {
      return NextResponse.json(
        { error: 'loadingMessages doit être un tableau de chaînes (ou null).' },
        { status: 400 }
      );
    }
  }

  // null or empty string clears it (as for notificationEmail above); any
  // other value must be a http(s) URL — this is shared directly in chat
  // answers (lib/agent/agenticTools.ts buildLeadQualificationPromptNote), not
  // just stored, so a garbage value would leak straight to visitors.
  let leadQualificationCriteria: string | null | undefined;
  if (leadQualificationCriteriaInput !== undefined) {
    if (leadQualificationCriteriaInput === null) {
      leadQualificationCriteria = null;
    } else if (typeof leadQualificationCriteriaInput === 'string') {
      const trimmed = leadQualificationCriteriaInput.trim();
      leadQualificationCriteria = trimmed === '' ? null : trimmed;
    } else {
      return NextResponse.json(
        { error: 'leadQualificationCriteria doit être une chaîne (ou null).' },
        { status: 400 }
      );
    }
  }

  let meetingLink: string | null | undefined;
  if (meetingLinkInput !== undefined) {
    if (meetingLinkInput === null) {
      meetingLink = null;
    } else if (typeof meetingLinkInput === 'string') {
      const trimmed = meetingLinkInput.trim();
      if (trimmed === '') {
        meetingLink = null;
      } else {
        try {
          const url = new URL(trimmed);
          if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('bad protocol');
          meetingLink = trimmed;
        } catch {
          return NextResponse.json(
            { error: "Le lien de rendez-vous doit être une URL valide (http:// ou https://)." },
            { status: 400 }
          );
        }
      }
    } else {
      return NextResponse.json({ error: 'meetingLink doit être une chaîne (ou null).' }, { status: 400 });
    }
  }

  let allowedOrigins: string[] | undefined;
  if (allowedOriginsInput !== undefined) {
    if (!Array.isArray(allowedOriginsInput) || !allowedOriginsInput.every((o) => typeof o === 'string')) {
      return NextResponse.json({ error: 'allowedOrigins doit être un tableau de chaînes.' }, { status: 400 });
    }
    const normalized = allowedOriginsInput.map(normalizeOrigin);
    if (normalized.some((o) => o === null)) {
      return NextResponse.json(
        { error: "Un des domaines n'est pas une URL valide (ex. https://exemple.com)." },
        { status: 400 }
      );
    }
    allowedOrigins = Array.from(new Set(normalized as string[]));
  }

  const webhookChange = await prepareWebhookUpdate(supabase, params.id, {
    url: leadWebhookUrl,
    regenerate: regenerateWebhookSecret,
  });
  if (!webhookChange.ok) {
    return NextResponse.json({ error: webhookChange.error }, { status: webhookChange.status });
  }

  // Documents générés : à partir de Solo, vérifié seulement à l'activation (comme ci-dessous).
  if (allowDocumentGeneration) {
    const { data: owner } = await supabase.from('chatbots').select('organization_id').eq('id', params.id).single();
    const { data: ownerOrg } = owner
      ? await supabase.from('organizations').select('plan').eq('id', owner.organization_id).single()
      : { data: null };
    if (!ownerOrg || !GENERATED_DOCS_ALLOWED_PLANS.includes(ownerOrg.plan)) {
      return NextResponse.json({ error: 'Les documents générés sont inclus à partir du palier Solo.' }, { status: 403 });
    }
  }

  // Premium entitlement (docs/roadmap.md item 18) — only check when
  // actually turning it on, not when leaving/turning it off, so a
  // downgraded org isn't blocked from disabling what it can no longer use.
  if (useAiIndexing) {
    const { data: chatbot } = await supabase
      .from('chatbots')
      .select('organization_id')
      .eq('id', params.id)
      .single();

    if (!chatbot) {
      return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
    }

    const { data: org } = await supabase
      .from('organizations')
      .select('plan')
      .eq('id', chatbot.organization_id)
      .single();

    if (!org || !AI_INDEXING_ALLOWED_PLANS.includes(org.plan)) {
      return NextResponse.json(
        { error: "L'indexation assistée par IA nécessite le plan PME ou Métier." },
        { status: 403 }
      );
    }
  }

  // Reading visitor files (docs/roadmap.md item 63) is premium — same shape
  // as the AI indexing check above: only checked when turning it on.
  if (analyzeVisitorFiles) {
    const { data: chatbot } = await supabase
      .from('chatbots')
      .select('organization_id')
      .eq('id', params.id)
      .single();

    if (!chatbot) {
      return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
    }

    const { data: org } = await supabase
      .from('organizations')
      .select('plan')
      .eq('id', chatbot.organization_id)
      .single();

    if (!org || !VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(org.plan)) {
      return NextResponse.json(
        { error: 'La lecture des fichiers envoyés par les visiteurs nécessite le plan PME ou Métier.' },
        { status: 403 }
      );
    }
  }

  // A 'second_cerveau' or 'paperwork_digitizer' chatbot can never be made
  // public from here — their dashboard UI has no "Widget" section to
  // reach this in the first place (a defense-in-depth check: the real
  // gate anonymous requests go through is lib/chat/publicChatAccess.ts
  // getAccessibleChatbot, which ignores is_public entirely for any
  // use_case other than 'site_widget').
  if (isPublic) {
    const { data: chatbot } = await supabase
      .from('chatbots')
      .select('use_case')
      .eq('id', params.id)
      .single();

    if (!chatbot) {
      return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
    }
    if (chatbot.use_case !== 'site_widget') {
      return NextResponse.json(
        { error: 'Ce corpus est privé : rendez-le d’abord public (onglet Paramètres, Visibilité) pour publier son widget.' },
        { status: 403 }
      );
    }
  }

  if (calendarSuggestSlots) {
    const { data: owner } = await supabase.from('chatbots').select('organization_id').eq('id', params.id).single();
    const { data: org } = owner
      ? await supabase.from('organizations').select('plan').eq('id', owner.organization_id).single()
      : { data: null };
    if (!org || !SLOT_SUGGESTION_ALLOWED_PLANS.includes(org.plan)) {
      return NextResponse.json(
        { error: 'Les propositions de créneaux par le widget nécessitent le palier PME ou Métier.' },
        { status: 403 }
      );
    }
  }

  let visibilityUpdate: { use_case: ChatbotUseCase; is_public: boolean } | null = null;
  if (visibility) {
    const { data: current } = await supabase.from('chatbots').select('use_case').eq('id', params.id).single();
    if (!current) {
      return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
    }
    const { count, error: countError } = await supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('chatbot_id', params.id)
      .eq('file_type', 'audio');
    if (countError) {
      const { message } = reportDbError('chatbot.audio_count_failed', countError, { chatbotId: params.id });
      return NextResponse.json({ error: message }, { status: 400 });
    }
    const change = planVisibilityChange({ useCase: current.use_case, audioDocuments: count ?? 0 }, visibility);
    if (!change.ok) {
      return NextResponse.json({ error: change.error }, { status: 409 });
    }
    visibilityUpdate = change.update;
  }

  // Type de corpus (roadmap V2 P6.1) : change seulement ce que sa page affiche.
  // Un analyseur de documents garde son type, et aucun autre corpus ne le devient.
  const corpusTypeInput: unknown = body?.corpusType;
  let corpusType: CorpusTypeId | undefined;
  if (corpusTypeInput !== undefined) {
    if (corpusTypeInput !== 'catalogue' && corpusTypeInput !== 'site' && corpusTypeInput !== 'equipe') {
      return NextResponse.json({ error: 'Type de corpus inconnu.' }, { status: 400 });
    }
    const { data: current } = await supabase.from('chatbots').select('use_case').eq('id', params.id).single();
    if (!current) return NextResponse.json({ error: 'Corpus introuvable.' }, { status: 404 });
    if (current.use_case === 'paperwork_digitizer') {
      return NextResponse.json({ error: 'Un analyseur de documents garde son type.' }, { status: 400 });
    }
    corpusType = corpusTypeInput;
  }

  // Sections affichées dans l'onglet Connaissances (roadmap V2 P6.3) ; null = celles du type.
  let sections: KnowledgeSection[] | null | undefined;
  if (body?.sections !== undefined) {
    sections = body.sections === null ? null : parseSections(body.sections);
    if (body.sections !== null && sections === null) {
      return NextResponse.json({ error: 'Sections invalides.' }, { status: 400 });
    }
  }

  // RLS (chatbots_update: is_org_member) enforces tenant scoping.
  // Ce qui est réellement écrit : un réglage oublié dans une liste à part ne peut plus être refusé.
  const update = {
    ...(allowTaskCreation !== undefined ? { allow_task_creation: allowTaskCreation } : {}),
    ...(taskReminderEmail !== undefined ? { task_reminder_email: taskReminderEmail } : {}),
    ...(generatedAutoMemory !== undefined ? { generated_auto_memory: generatedAutoMemory } : {}),
    ...(allowDocumentGeneration !== undefined ? { allow_document_generation: allowDocumentGeneration } : {}),
    ...(agentToolsDisabled !== undefined ? { agent_tools_disabled: agentToolsDisabled } : {}),
    ...(generatedAutoEmail !== undefined ? { generated_auto_email: generatedAutoEmail } : {}),
    ...(calendarProvider !== undefined ? { calendar_provider: calendarProvider } : {}),
    ...(calendarSuggestSlots !== undefined ? { calendar_suggest_slots: calendarSuggestSlots } : {}),
    ...(calendarBooking !== undefined ? { calendar_booking: calendarBooking } : {}),
    ...(meetingDurationMinutes !== undefined ? { meeting_duration_minutes: meetingDurationMinutes } : {}),
    ...(systemPromptTemplate !== undefined ? { system_prompt_template: systemPromptTemplate } : {}),
    ...(name ? { name } : {}),
    ...(isPublic !== undefined ? { is_public: isPublic } : {}),
    ...(allowedOrigins !== undefined ? { allowed_origins: allowedOrigins } : {}),
    ...(useDocuments !== undefined ? { use_documents: useDocuments } : {}),
    ...(useAiIndexing !== undefined ? { use_ai_indexing: useAiIndexing } : {}),
    ...(allowEmailTool !== undefined ? { allow_email_tool: allowEmailTool } : {}),
    ...(allowVisitorUploads !== undefined ? { allow_visitor_uploads: allowVisitorUploads } : {}),
    ...(analyzeVisitorFiles !== undefined ? { analyze_visitor_files: analyzeVisitorFiles } : {}),
    ...(allowVisitorDictation !== undefined ? { allow_visitor_dictation: allowVisitorDictation } : {}),
    ...(showProductCards !== undefined ? { show_product_cards: showProductCards } : {}),
    ...(widgetTeaserEnabled !== undefined ? { widget_teaser_enabled: widgetTeaserEnabled } : {}),
    ...(widgetTeaserText !== undefined ? { widget_teaser_text: widgetTeaserText } : {}),
    ...(allowLeadQualification !== undefined ? { allow_lead_qualification: allowLeadQualification } : {}),
    ...(showLoadingSteps !== undefined ? { show_loading_steps: showLoadingSteps } : {}),
    ...(notificationEmail !== undefined ? { notification_email: notificationEmail } : {}),
    ...(loadingMessages !== undefined ? { loading_messages: loadingMessages } : {}),
    ...(leadQualificationCriteria !== undefined
      ? { lead_qualification_criteria: leadQualificationCriteria }
      : {}),
    ...(meetingLink !== undefined ? { meeting_link: meetingLink } : {}),
    ...(botName !== undefined ? { bot_name: botName } : {}),
    ...(welcomeMessage !== undefined ? { welcome_message: welcomeMessage } : {}),
    ...(suggestedQuestions !== undefined ? { suggested_questions: suggestedQuestions } : {}),
    ...(sourceRefresh !== undefined ? { source_refresh: sourceRefresh } : {}),
    ...(corpusType !== undefined ? { corpus_type: corpusType } : {}),
    ...(sections !== undefined ? { sections } : {}),
    ...webhookChange.update,
    // En dernier : un changement de visibilité impose is_public.
    ...(visibilityUpdate ?? {}),
  };
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'Rien à mettre à jour.' }, { status: 400 });
  }

  const { error } = await supabase.from('chatbots').update(update).eq('id', params.id);

  if (error) {
    const { message } = reportDbError('chatbot.update_failed', error, { chatbotId: params.id });
    return NextResponse.json({ error: message }, { status: 400 });
  }

  invalidateWidgetConfig(params.id);
  return NextResponse.json({ ok: true });
}

/**
 * Deletes a chatbot and everything scoped to it — documents, conversations
 * and messages cascade at the DB level (`on delete cascade`, migration
 * 0001/0004). Two things that cascade does *not* reach, cleaned up
 * explicitly first: the Elasticsearch chunks and the Storage files, both
 * keyed separately from Postgres. `custom_templates` are org-level, not
 * chatbot-level — untouched. RLS (`chatbots_delete`: `is_org_admin`) is the
 * only authorization check — unlike organization deletion, this isn't
 * destructive enough to warrant a stricter owner-only bar on top of it.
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

  const [{ data: documents }, { data: trashed }] = await Promise.all([
    supabase.from('documents').select('storage_path').eq('chatbot_id', chatbot.id),
    supabase.from('document_trash').select('document').eq('chatbot_id', chatbot.id),
  ]);

  const storagePaths = [
    ...(documents ?? []).map((d) => d.storage_path),
    ...(trashed ?? []).map((t) => t.document.storage_path),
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
    const { error: storageError } = await supabase.storage.from('documents').remove(storagePaths);
    if (storageError) {
      logError('chatbot.delete_storage_failed', {
        chatbotId: chatbot.id,
        error: storageError.message,
        fileCount: storagePaths.length,
      });
    }
  }

  // Files visitors sent in chats (roadmap item 48) live in their own bucket
  // and their paths cascade away with the chatbot — remove them first.
  await removeConversationFiles(supabase, { chatbotIds: [chatbot.id] });
  await removeChatbotLogos(getAdminClient(), [chatbot.logo_path]);

  // RLS (chatbots_delete: is_org_admin) enforces that only an org
  // admin/owner can reach this — a plain member's request fails here.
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
