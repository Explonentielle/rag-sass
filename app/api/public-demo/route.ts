import { getAdminClient } from '@/lib/supabase/admin';
import { createCustomDemo, DEMO_ORG_ID, generateCustomDemo } from '@/lib/landing/customDemo';
import { refuseCustomDemo } from '@/lib/landing/customDemoAccess';
import { DEMO_DESCRIPTION_MAX, DEMO_DESCRIPTION_MIN, DEMO_PER_DAY, DEMO_PER_IP_PER_DAY } from '@/lib/landing/customDemoRules';
import { loadPublicWidgetConfig } from '@/lib/chat/publicWidgetConfig';
import { recordUsageEvent } from '@/lib/billing/usage';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { reportError } from '@/lib/reportError';
import { logInfo } from '@/lib/logger';

// Démo « Décrivez votre métier » (roadmap V2 P2.5) : sans compte, limitée par adresse IP, par jour et par quota.
export const maxDuration = 120;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (description.length < DEMO_DESCRIPTION_MIN) return new Response('Décrivez votre métier en une ou deux phrases.', { status: 400 });
  if (description.length > DEMO_DESCRIPTION_MAX) return new Response(`${DEMO_DESCRIPTION_MAX} caractères au plus.`, { status: 400 });

  const admin = getAdminClient();
  const refused = await refuseCustomDemo(admin, request, 'create', { perIp: DEMO_PER_IP_PER_DAY, total: DEMO_PER_DAY });
  if (refused) return refused;

  const started = Date.now();
  try {
    return await withUsageMeter(async () => {
      const demo = await generateCustomDemo(description);
      await recordUsageEvent({ organizationId: DEMO_ORG_ID, chatbotId: null, kind: 'question', usage: currentUsage() });
      const generatedMs = Date.now() - started;
      if (!demo) {
        logInfo('custom_demo.declined', { descriptionLength: description.length, generatedMs });
        return new Response('Nous n’avons pas pu créer de démo pour cette description. Précisez ce que vous vendez et à qui.', { status: 422 });
      }
      const chatbotId = await createCustomDemo(admin, demo, new URL(request.url).origin);
      // Longueur et compteurs, jamais la description (lib/logger.ts, RGPD).
      logInfo('custom_demo.created', { chatbotId, descriptionLength: description.length, products: demo.products.length, generatedMs, totalMs: Date.now() - started });
      return Response.json({
        chatbotId,
        companyName: demo.companyName,
        products: demo.products.map((p) => p.title),
        criteria: demo.fields.map((f) => f.label),
        config: await loadPublicWidgetConfig(admin, chatbotId),
      });
    });
  } catch (err) {
    const { message } = reportError('custom_demo.failed', err, { descriptionLength: description.length });
    return new Response(message, { status: 500 });
  }
}
