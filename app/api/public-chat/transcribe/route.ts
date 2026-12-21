import { isValidVisitorId } from '@/lib/chat/publicChatAccess';
import { checkVisitorDictation } from '@/lib/chat/visitorDictation';
import { recordUsageEvent } from '@/lib/billing/usage';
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

  const check = await checkVisitorDictation(request, chatbotId, visitorId);
  if (!check.ok) return check.response;
  const { chatbot } = check;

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
