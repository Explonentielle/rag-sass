import { getAdminClient } from '@/lib/supabase/admin';
import { countDemoEmail, refuseCustomDemo } from '@/lib/landing/customDemoAccess';
import { DEMO_CODE_MINUTES, DEMO_CODES_PER_DAY, DEMO_CODES_PER_EMAIL_PER_DAY, DEMO_CODES_PER_IP_PER_DAY } from '@/lib/landing/customDemoRules';
import { createDemoCode, normalizeDemoEmail } from '@/lib/landing/demoEmailCheck';
import { sendEmail } from '@/lib/email';
import { logInfo, logWarn } from '@/lib/logger';

// Code envoyé avant une démo sur mesure (roadmap V2 P6.41). L'email ne reprend rien de ce que le visiteur a écrit.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = normalizeDemoEmail(body?.email);
  if (!email) return new Response('Cette adresse email n’est pas valide.', { status: 400 });

  const admin = getAdminClient();
  const refused =
    (await refuseCustomDemo(admin, request, 'code', { perIp: DEMO_CODES_PER_IP_PER_DAY, total: DEMO_CODES_PER_DAY })) ??
    (await countDemoEmail(admin, 'code', email, DEMO_CODES_PER_EMAIL_PER_DAY));
  if (refused) return refused;

  const { code, challenge } = createDemoCode(email);
  try {
    await sendEmail({
      to: email,
      subject: `${code} : votre code Corpus.ai`,
      body: `Bonjour,\n\nVoici votre code pour créer votre démo Corpus.ai : ${code}\n\nIl est valable ${DEMO_CODE_MINUTES} minutes. Saisissez-le sur la page où vous l’avez demandé.\n\nSi vous n’avez rien demandé, ignorez cet email.\n\nCorpus.ai`,
    });
  } catch (err) {
    // Statut seulement : le détail de Resend peut reprendre l'adresse (RGPD).
    logWarn('custom_demo.code_failed', { error: (err instanceof Error ? err.message : String(err)).split(':')[0] });
    return new Response('Le code n’a pas pu être envoyé. Vérifiez l’adresse, ou réessayez dans quelques minutes.', { status: 422 });
  }
  logInfo('custom_demo.code_sent', {});
  return Response.json({ challenge });
}
