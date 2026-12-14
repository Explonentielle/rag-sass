import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessibleChatbot, isValidVisitorId } from '@/lib/chat/publicChatAccess';
import { checkPublicChatRateLimit, getClientIp } from '@/lib/chat/rateLimit';
import { checkPublicLimits, checkQuota, recordUsageEvent, visitorCanDictate } from '@/lib/billing/usage';
import { transcribeAudio } from '@/lib/ai/openai';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { MAX_VISITOR_DICTATION_BYTES } from '@/lib/chat/dictationRules';
import { logInfo, logWarn } from '@/lib/logger';

// Dictée vocale d'un visiteur dans le widget public (roadmap V2 P6.10). Même
// modèle de confiance anonyme que ../files/route.ts. Option par assistant,
// désactivée par défaut ; l'audio est transcrit puis jeté, jamais stocké, et
// les crédits sont décomptés à l'organisation propriétaire de l'assistant.

const MAX_BODY_BYTES = MAX_VISITOR_DICTATION_BYTES + 64 * 1024;

export async function POST(request: Request) {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return new Response('Enregistrement trop long.', { status: 413 });
  }

  const form = await request.formData().catch(() => null);
  const chatbotId = form?.get('chatbotId');
  const visitorId = form?.get('visitorId');
  const file = form?.get('file');
  if (typeof chatbotId !== 'string' || !chatbotId || !isValidVisitorId(visitorId) || !(file instanceof Blob)) {
    return new Response('chatbotId, visitorId et file sont requis.', { status: 400 });
  }
  if (file.size === 0) return new Response('Enregistrement vide.', { status: 400 });
  if (file.size > MAX_VISITOR_DICTATION_BYTES) return new Response('Enregistrement trop long.', { status: 413 });

  const ip = getClientIp(request);
  const rateLimit = checkPublicChatRateLimit(chatbotId, ip);
  if (!rateLimit.allowed) {
    if (rateLimit.blacklisted) {
      logWarn('public-transcribe.blacklisted_ip_blocked', { chatbotId, ip });
      return new Response('Accès bloqué.', { status: 403 });
    }
    logWarn('public-transcribe.rate_limited', { chatbotId, ip });
    return new Response('Trop de requêtes, réessayez dans un instant.', {
      status: 429,
      headers: rateLimit.retryAfterSeconds ? { 'Retry-After': String(rateLimit.retryAfterSeconds) } : undefined,
    });
  }

  const admin = getAdminClient();
  const access = await getAccessibleChatbot(admin, chatbotId, request);
  if (!access.ok) {
    logWarn('public-transcribe.blocked', { chatbotId, reason: access.reason });
    return new Response('Chatbot introuvable.', { status: 404 });
  }
  const { chatbot } = access;
  if (!chatbot.allow_visitor_dictation) {
    return new Response("La dictée vocale n'est pas activée sur ce chatbot.", { status: 403 });
  }

  const { blocked } = await checkQuota(admin, {
    organizationId: chatbot.organization_id,
    plan: chatbot.plan,
    overageMode: chatbot.overage_mode,
  });
  if (blocked) {
    logWarn('public-transcribe.quota_blocked', { chatbotId: chatbot.id });
    return new Response('Ce chatbot a atteint son quota pour ce mois. Écrivez votre question au clavier.', { status: 402 });
  }
  const limits = await checkPublicLimits({
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    visitorId: null,
    plan: chatbot.plan,
  });
  if (!limits.allowed || !(await visitorCanDictate({ chatbotId: chatbot.id, visitorId }))) {
    logWarn('public-transcribe.daily_limit', { chatbotId: chatbot.id });
    return new Response("Dictée indisponible pour aujourd'hui. Écrivez votre question au clavier.", { status: 429 });
  }

  const logCtx = { chatbotId: chatbot.id, organizationId: chatbot.organization_id, public: true };
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { text, usage } = await withUsageMeter(async () => ({
      text: await transcribeAudio(buffer, 'dictation.webm'),
      usage: currentUsage(),
    }));
    await recordUsageEvent({
      organizationId: chatbot.organization_id,
      chatbotId: chatbot.id,
      kind: 'dictation',
      usage,
      visitorId,
    });
    // Taille et longueur, jamais le texte dicté (lib/logger.ts, RGPD).
    logInfo('public-transcribe.done', { ...logCtx, sizeBytes: file.size, textLength: text.length });
    return Response.json({ text });
  } catch (err) {
    logWarn('public-transcribe.failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
    return new Response('La transcription a échoué. Réessayez ou écrivez votre question.', { status: 500 });
  }
}
