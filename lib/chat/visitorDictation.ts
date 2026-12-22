import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessibleChatbot, type ChatbotAccessResult } from '@/lib/chat/publicChatAccess';
import { checkPublicChatRateLimit, getClientIp } from '@/lib/chat/rateLimit';
import { checkPublicLimits, checkQuota, visitorCanDictate } from '@/lib/billing/usage';
import { logWarn } from '@/lib/logger';
import { ipFingerprint } from '@/lib/chat/sharedRateLimit';

type AccessibleChatbot = Extract<ChatbotAccessResult, { ok: true }>['chatbot'];

// Contrôles communs aux deux dictées des visiteurs (enregistrement puis transcription, ou en direct) : débit, accès, réglage, quota, plafond du jour.
export async function checkVisitorDictation(
  request: Request,
  chatbotId: string,
  visitorId: string
): Promise<{ ok: true; chatbot: AccessibleChatbot } | { ok: false; response: Response }> {
  const ip = getClientIp(request);
  const rateLimit = checkPublicChatRateLimit(chatbotId, ip);
  if (!rateLimit.allowed) {
    if (rateLimit.blacklisted) {
      logWarn('public-transcribe.blacklisted_ip_blocked', { chatbotId, ip: ipFingerprint(ip) });
      return { ok: false, response: new Response('Accès bloqué.', { status: 403 }) };
    }
    logWarn('public-transcribe.rate_limited', { chatbotId, ip: ipFingerprint(ip) });
    return {
      ok: false,
      response: new Response('Trop de requêtes, réessayez dans un instant.', {
        status: 429,
        headers: rateLimit.retryAfterSeconds ? { 'Retry-After': String(rateLimit.retryAfterSeconds) } : undefined,
      }),
    };
  }

  const admin = getAdminClient();
  const access = await getAccessibleChatbot(admin, chatbotId, request);
  if (!access.ok) {
    logWarn('public-transcribe.blocked', { chatbotId, reason: access.reason });
    return { ok: false, response: new Response('Chatbot introuvable.', { status: 404 }) };
  }
  const { chatbot } = access;
  if (!chatbot.allow_visitor_dictation) {
    return { ok: false, response: new Response("La dictée vocale n'est pas activée sur ce chatbot.", { status: 403 }) };
  }

  const { blocked } = await checkQuota(admin, {
    organizationId: chatbot.organization_id,
    plan: chatbot.plan,
    overageMode: chatbot.overage_mode,
  });
  if (blocked) {
    logWarn('public-transcribe.quota_blocked', { chatbotId: chatbot.id });
    return {
      ok: false,
      response: new Response('Ce chatbot a atteint son quota pour ce mois. Écrivez votre question au clavier.', { status: 402 }),
    };
  }
  const limits = await checkPublicLimits({
    organizationId: chatbot.organization_id,
    chatbotId: chatbot.id,
    visitorId: null,
    plan: chatbot.plan,
  });
  if (!limits.allowed || !(await visitorCanDictate({ chatbotId: chatbot.id, visitorId }))) {
    logWarn('public-transcribe.daily_limit', { chatbotId: chatbot.id });
    return {
      ok: false,
      response: new Response("Dictée indisponible pour aujourd'hui. Écrivez votre question au clavier.", { status: 429 }),
    };
  }

  return { ok: true, chatbot };
}
