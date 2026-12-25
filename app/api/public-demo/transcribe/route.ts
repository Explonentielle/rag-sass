import { getAdminClient } from '@/lib/supabase/admin';
import { DEMO_ORG_ID } from '@/lib/landing/customDemo';
import { refuseCustomDemo } from '@/lib/landing/customDemoAccess';
import { DEMO_DICTATIONS_PER_DAY, DEMO_DICTATIONS_PER_IP_PER_DAY } from '@/lib/landing/customDemoRules';
import { MAX_VISITOR_DICTATION_BYTES } from '@/lib/chat/dictationRules';
import { recordUsageEvent } from '@/lib/billing/usage';
import { transcribeAudio } from '@/lib/ai/openai';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { reportError } from '@/lib/reportError';

// Description du métier dictée (roadmap V2 P2.5) : l'audio est transcrit puis jeté.
export const maxDuration = 60;

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > MAX_VISITOR_DICTATION_BYTES + 64 * 1024) {
    return new Response('Enregistrement trop long.', { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof Blob) || file.size === 0) return new Response('Enregistrement vide.', { status: 400 });
  if (file.size > MAX_VISITOR_DICTATION_BYTES) return new Response('Enregistrement trop long.', { status: 413 });

  const refused = await refuseCustomDemo(getAdminClient(), request, 'dictation', {
    perIp: DEMO_DICTATIONS_PER_IP_PER_DAY,
    total: DEMO_DICTATIONS_PER_DAY,
  });
  if (refused) return refused;

  try {
    return await withUsageMeter(async () => {
      const text = await transcribeAudio(Buffer.from(await file.arrayBuffer()), 'dictation.webm');
      await recordUsageEvent({ organizationId: DEMO_ORG_ID, chatbotId: null, kind: 'dictation', usage: currentUsage() });
      return Response.json({ text });
    });
  } catch (err) {
    const { message } = reportError('custom_demo.transcribe_failed', err, { sizeBytes: file.size });
    return new Response(message, { status: 500 });
  }
}
