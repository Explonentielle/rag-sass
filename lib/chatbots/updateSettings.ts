import type { SupabaseClient } from '@supabase/supabase-js';
import { reportDbError } from '@/lib/reportError';
import { normalizeOrigin } from '@/lib/chat/embedAccess';
import {
  AI_INDEXING_ALLOWED_PLANS,
  GENERATED_DOCS_ALLOWED_PLANS,
  SLOT_SUGGESTION_ALLOWED_PLANS,
  VISITOR_FILE_ANALYSIS_ALLOWED_PLANS,
} from '@/lib/billing/plans';
import { isSourceRefreshFrequency } from '@/lib/connectors/sourceRefreshRules';
import { validateWebhookUrl } from '@/lib/agent/leadWebhook';
import { prepareWebhookUpdate } from '@/lib/agent/leadWebhookConfig';
import type { CalendarProvider, ChatbotUseCase, CorpusTypeId, Database, SourceRefreshFrequency } from '@/types/database';
import { isCorpusVisibility, planVisibilityChange, type CorpusVisibility } from '@/lib/chat/corpusVisibility';
import {
  parseOptionalText,
  parseWidgetColor,
  parseSuggestedQuestions,
  MAX_BOT_NAME_CHARS,
  MAX_WELCOME_MESSAGE_CHARS,
} from '@/lib/chat/widgetAppearance';
import { WIDGET_TEASER_MAX_CHARS } from '@/lib/chat/widgetTeaser';
import { invalidateWidgetConfig } from '@/lib/chat/cachedWidgetConfig';
import { isAgentToolId } from '@/lib/agent/agentTools';
import { parseSections, type KnowledgeSection } from '@/lib/ai/corpusModels';
import { parseAnswerSteps, type AnswerSteps } from '@/lib/chat/answerSteps';
import { CATALOG_PLAN_ERROR, catalogAllowedFor } from '@/lib/catalog/catalogAccess';

// Réglages d'un corpus, partagés par l'onglet du tableau de bord (PATCH
// /api/chatbots/[id], client sous RLS) et le serveur MCP (set_settings, client
// serveur après vérification de la clé) : mêmes contrôles, mêmes paliers.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SettingsResult = { ok: true } | { ok: false; status: number; error: string };

export async function updateCorpusSettings(
  supabase: SupabaseClient<Database>,
  chatbotId: string,
  // JSON non typé, validé champ par champ ci-dessous (comme le corps d'une requête).
  body: any
): Promise<SettingsResult> {
  const params = { id: chatbotId };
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
  // Couleur du widget choisie dans l'onglet Personnaliser (migration 0073).
  const widgetColorInput: unknown = body?.widgetColor;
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
    return { ok: false, status: 400, error: 'Mode de rendez-vous inconnu.' };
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
      return { ok: false, status: 400, error: "Cette adresse email n'est pas valide." };
    }
  }

  // Agenda utilisé pour les demandes de rendez-vous (docs/roadmap.md item 80).
  let calendarProvider: CalendarProvider | null | undefined;
  if (calendarProviderInput !== undefined) {
    if (calendarProviderInput === null || calendarProviderInput === '') calendarProvider = null;
    else if (calendarProviderInput === 'google' || calendarProviderInput === 'microsoft') {
      calendarProvider = calendarProviderInput;
    } else {
      return { ok: false, status: 400, error: 'Agenda inconnu.' };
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
      return { ok: false, status: 400, error: 'La durée doit être comprise entre 15 et 240 minutes.' };
    }
    meetingDurationMinutes = meetingDurationInput;
  }

  // Visibilité public/privé (docs/roadmap.md item 76) : appliquée plus bas,
  // une fois l'état du corpus lu.
  let visibility: CorpusVisibility | undefined;
  if (visibilityInput !== undefined) {
    if (!isCorpusVisibility(visibilityInput)) {
      return { ok: false, status: 400, error: 'visibility doit valoir public ou private.' };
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
        return { ok: false, status: 400, error: "Cette adresse email n'est pas valide." };
      } else taskReminderEmail = trimmed;
    } else {
      return { ok: false, status: 400, error: 'taskReminderEmail doit être une chaîne (ou null).' };
    }
  }

  // Outgoing lead webhook (docs/roadmap.md item 62): shape check here, plan
  // entitlement / public address / secret generation in prepareWebhookUpdate.
  let leadWebhookUrl: string | null | undefined;
  if (leadWebhookUrlInput !== undefined) {
    const parsed = validateWebhookUrl(leadWebhookUrlInput);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    leadWebhookUrl = parsed.value;
  }

  // Automatic refresh of web pages (docs/roadmap.md item 61).
  let sourceRefresh: SourceRefreshFrequency | undefined;
  if (sourceRefreshInput !== undefined) {
    if (!isSourceRefreshFrequency(sourceRefreshInput)) {
      return { ok: false, status: 400, error: 'sourceRefresh doit valoir off, daily ou weekly.' };
    }
    sourceRefresh = sourceRefreshInput;
  }

  // Widget appearance (docs/roadmap.md item 60) — plain display text shown to
  // visitors; null or empty clears it.
  let botName: string | null | undefined;
  if (botNameInput !== undefined) {
    const parsed = parseOptionalText(botNameInput, 'Le nom du bot', MAX_BOT_NAME_CHARS);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    botName = parsed.value;
  }
  let widgetTeaserText: string | null | undefined;
  if (widgetTeaserTextInput !== undefined) {
    const parsed = parseOptionalText(widgetTeaserTextInput, "Le texte de l'invitation", WIDGET_TEASER_MAX_CHARS);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    widgetTeaserText = parsed.value;
  }
  let widgetColor: string | null | undefined;
  if (widgetColorInput !== undefined) {
    const parsed = parseWidgetColor(widgetColorInput);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    widgetColor = parsed.value;
  }
  let welcomeMessage: string | null | undefined;
  if (welcomeMessageInput !== undefined) {
    const parsed = parseOptionalText(welcomeMessageInput, "Le message d'accueil", MAX_WELCOME_MESSAGE_CHARS);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    welcomeMessage = parsed.value;
  }
  let suggestedQuestions: string[] | null | undefined;
  if (suggestedQuestionsInput !== undefined) {
    const parsed = parseSuggestedQuestions(suggestedQuestionsInput);
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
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
        return { ok: false, status: 400, error: "Cette adresse email n'est pas valide." };
      } else {
        notificationEmail = trimmed;
      }
    } else {
      return { ok: false, status: 400, error: 'notificationEmail doit être une chaîne (ou null).' };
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
      return { ok: false, status: 400, error: 'loadingMessages doit être un tableau de chaînes (ou null).' };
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
      return { ok: false, status: 400, error: 'leadQualificationCriteria doit être une chaîne (ou null).' };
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
          return { ok: false, status: 400, error: "Le lien de rendez-vous doit être une URL valide (http:// ou https://)." };
        }
      }
    } else {
      return { ok: false, status: 400, error: 'meetingLink doit être une chaîne (ou null).' };
    }
  }

  let allowedOrigins: string[] | undefined;
  if (allowedOriginsInput !== undefined) {
    if (!Array.isArray(allowedOriginsInput) || !allowedOriginsInput.every((o) => typeof o === 'string')) {
      return { ok: false, status: 400, error: 'allowedOrigins doit être un tableau de chaînes.' };
    }
    const normalized = allowedOriginsInput.map(normalizeOrigin);
    if (normalized.some((o) => o === null)) {
      return { ok: false, status: 400, error: "Un des domaines n'est pas une URL valide (ex. https://exemple.com)." };
    }
    allowedOrigins = Array.from(new Set(normalized as string[]));
  }

  const webhookChange = await prepareWebhookUpdate(supabase, params.id, {
    url: leadWebhookUrl,
    regenerate: regenerateWebhookSecret,
  });
  if (!webhookChange.ok) {
    return { ok: false, status: webhookChange.status, error: webhookChange.error };
  }

  // Documents générés : à partir de Solo, vérifié seulement à l'activation (comme ci-dessous).
  if (allowDocumentGeneration) {
    const { data: owner } = await supabase.from('chatbots').select('organization_id').eq('id', params.id).single();
    const { data: ownerOrg } = owner
      ? await supabase.from('organizations').select('plan').eq('id', owner.organization_id).single()
      : { data: null };
    if (!ownerOrg || !GENERATED_DOCS_ALLOWED_PLANS.includes(ownerOrg.plan)) {
      return { ok: false, status: 403, error: 'Les documents générés sont inclus à partir du palier Solo.' };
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
      return { ok: false, status: 404, error: 'Corpus introuvable.' };
    }

    const { data: org } = await supabase
      .from('organizations')
      .select('plan')
      .eq('id', chatbot.organization_id)
      .single();

    if (!org || !AI_INDEXING_ALLOWED_PLANS.includes(org.plan)) {
      return { ok: false, status: 403, error: "La lecture approfondie par l’IA nécessite le palier PME ou Métier." };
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
      return { ok: false, status: 404, error: 'Corpus introuvable.' };
    }

    const { data: org } = await supabase
      .from('organizations')
      .select('plan')
      .eq('id', chatbot.organization_id)
      .single();

    if (!org || !VISITOR_FILE_ANALYSIS_ALLOWED_PLANS.includes(org.plan)) {
      return { ok: false, status: 403, error: 'La lecture des fichiers envoyés par les visiteurs nécessite le palier PME ou Métier.' };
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
      return { ok: false, status: 404, error: 'Corpus introuvable.' };
    }
    if (chatbot.use_case !== 'site_widget') {
      return { ok: false, status: 403, error: 'Ce corpus est privé : rendez-le d’abord public (onglet Paramètres, Visibilité) pour publier son widget.' };
    }
  }

  if (calendarSuggestSlots) {
    const { data: owner } = await supabase.from('chatbots').select('organization_id').eq('id', params.id).single();
    const { data: org } = owner
      ? await supabase.from('organizations').select('plan').eq('id', owner.organization_id).single()
      : { data: null };
    if (!org || !SLOT_SUGGESTION_ALLOWED_PLANS.includes(org.plan)) {
      return { ok: false, status: 403, error: 'Les propositions de créneaux par le widget nécessitent le palier PME ou Métier.' };
    }
  }

  let visibilityUpdate: { use_case: ChatbotUseCase; is_public: boolean } | null = null;
  if (visibility) {
    const { data: current } = await supabase.from('chatbots').select('use_case').eq('id', params.id).single();
    if (!current) {
      return { ok: false, status: 404, error: 'Corpus introuvable.' };
    }
    const { count, error: countError } = await supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('chatbot_id', params.id)
      .eq('file_type', 'audio');
    if (countError) {
      const { message } = reportDbError('chatbot.audio_count_failed', countError, { chatbotId: params.id });
      return { ok: false, status: 400, error: message };
    }
    const change = planVisibilityChange({ useCase: current.use_case, audioDocuments: count ?? 0 }, visibility);
    if (!change.ok) {
      return { ok: false, status: 409, error: change.error };
    }
    visibilityUpdate = change.update;
  }

  // Type de corpus (roadmap V2 P6.1) : change seulement ce que sa page affiche.
  // Un analyseur de documents garde son type, et aucun autre corpus ne le devient.
  const corpusTypeInput: unknown = body?.corpusType;
  let corpusType: CorpusTypeId | undefined;
  if (corpusTypeInput !== undefined) {
    if (corpusTypeInput !== 'catalogue' && corpusTypeInput !== 'site' && corpusTypeInput !== 'equipe') {
      return { ok: false, status: 400, error: 'Type de corpus inconnu.' };
    }
    const { data: current } = await supabase.from('chatbots').select('use_case, organization_id').eq('id', params.id).single();
    if (!current) return { ok: false, status: 404, error: 'Corpus introuvable.' };
    if (corpusTypeInput === 'catalogue' && !(await catalogAllowedFor(supabase, current.organization_id))) {
      return { ok: false, status: 403, error: CATALOG_PLAN_ERROR };
    }
    if (current.use_case === 'paperwork_digitizer') {
      return { ok: false, status: 400, error: 'Un analyseur de documents garde son type.' };
    }
    corpusType = corpusTypeInput;
  }

  // Sections affichées dans l'onglet Connaissances (roadmap V2 P6.3) ; null = celles du type.
  let sections: KnowledgeSection[] | null | undefined;
  if (body?.sections !== undefined) {
    sections = body.sections === null ? null : parseSections(body.sections);
    if (body.sections !== null && sections === null) {
      return { ok: false, status: 400, error: 'Sections invalides.' };
    }
  }

  // Étapes d'IA d'une réponse (migration 0086) ; null = profil Équilibré.
  let answerSteps: AnswerSteps | null | undefined;
  if (body?.answerSteps !== undefined) {
    answerSteps = body.answerSteps === null ? null : parseAnswerSteps(body.answerSteps);
    if (body.answerSteps !== null && answerSteps === null) {
      return { ok: false, status: 400, error: 'Étapes de réponse invalides.' };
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
    ...(widgetColor !== undefined ? { widget_color: widgetColor } : {}),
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
    ...(answerSteps !== undefined ? { answer_steps: answerSteps } : {}),
    ...webhookChange.update,
    // En dernier : un changement de visibilité impose is_public.
    ...(visibilityUpdate ?? {}),
  };
  if (Object.keys(update).length === 0) {
    return { ok: false, status: 400, error: 'Rien à mettre à jour.' };
  }

  const { error } = await supabase.from('chatbots').update(update).eq('id', params.id);

  if (error) {
    const { message } = reportDbError('chatbot.update_failed', error, { chatbotId: params.id });
    return { ok: false, status: 400, error: message };
  }

  invalidateWidgetConfig(params.id);
  return { ok: true };
}
