import { after } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getAccessibleChatbot, isValidVisitorId } from '@/lib/chat/publicChatAccess';
import { checkVisitorDictation } from '@/lib/chat/visitorDictation';
import { settleLiveDictation, startLiveDictation } from '@/lib/billing/usage';
import { enforceLiveCallLimit, hangUpLiveCall, isSdpOffer, openLiveCall } from '@/lib/chat/liveCall';
import { MAX_VISITOR_DICTATION_SECONDS } from '@/lib/chat/dictationRules';
import { logInfo, logWarn } from '@/lib/logger';

// Dictée en direct d'un visiteur (roadmap V2 P6.14) : contrôles de ../route.ts, puis session OpenAI ouverte et raccrochée par nous ; rien n'est stocké.

// Durée maximale d'une dictée, marge et raccrochage compris (after).
export const maxDuration = 100;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const chatbotId = body?.chatbotId;
  const visitorId = body?.visitorId;
  if (typeof chatbotId !== 'string' || !chatbotId || !isValidVisitorId(visitorId)) {
    return new Response('chatbotId et visitorId sont requis.', { status: 400 });
  }

  // Page ouverte avant la mise à jour : 503 la fait passer à la dictée enregistrée.
  if (!isSdpOffer(body?.sdp)) return new Response('Rechargez la page pour dicter en direct.', { status: 503 });

  const check = await checkVisitorDictation(request, chatbotId, visitorId);
  if (!check.ok) return check.response;
  const { chatbot } = check;

  const logCtx = { chatbotId: chatbot.id, organizationId: chatbot.organization_id, public: true };
  try {
    const call = await openLiveCall({ safetyId: `visitor:${visitorId}`, sdp: body.sdp, maxSeconds: MAX_VISITOR_DICTATION_SECONDS });
    const sessionId = await startLiveDictation({
      organizationId: chatbot.organization_id,
      chatbotId: chatbot.id,
      visitorId,
      maxSeconds: MAX_VISITOR_DICTATION_SECONDS,
    });
    if (!sessionId) {
      await hangUpLiveCall(call);
      return new Response('Dictée indisponible pour le moment. Écrivez votre question au clavier.', { status: 503 });
    }
    after(() => enforceLiveCallLimit(call, MAX_VISITOR_DICTATION_SECONDS, logCtx));
    logInfo('public-transcribe.live_started', logCtx);
    return Response.json(
      { answer: call.answer, sessionId, maxSeconds: MAX_VISITOR_DICTATION_SECONDS },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    logWarn('public-transcribe.live_failed', { ...logCtx, error: err instanceof Error ? err.message : String(err) });
    return new Response('Dictée indisponible pour le moment. Écrivez votre question au clavier.', { status: 502 });
  }
}

// Fin de la dictée : durée réelle, pour ne décompter que ce qui a été dicté.
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const chatbotId = body?.chatbotId;
  const visitorId = body?.visitorId;
  if (typeof chatbotId !== 'string' || !chatbotId || !isValidVisitorId(visitorId)) {
    return new Response('chatbotId et visitorId sont requis.', { status: 400 });
  }

  const access = await getAccessibleChatbot(getAdminClient(), chatbotId, request);
  if (!access.ok) return new Response('Chatbot introuvable.', { status: 404 });

  const settled = await settleLiveDictation({
    eventId: body?.sessionId,
    organizationId: access.chatbot.organization_id,
    chatbotId: access.chatbot.id,
    visitorId,
    maxSeconds: MAX_VISITOR_DICTATION_SECONDS,
    seconds: body?.seconds,
  });
  return new Response(null, { status: settled ? 204 : 404 });
}
