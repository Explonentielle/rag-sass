import { getAdminClient } from '@/lib/supabase/admin';
import { refuseForeignOrigin } from '@/lib/landing/customDemoAccess';
import { DEMO_CODE_ATTEMPTS, DEMO_CODE_LENGTH, DEMO_CODE_MINUTES } from '@/lib/landing/customDemoRules';
import { demoChallengeId, exchangeDemoCode } from '@/lib/landing/demoEmailCheck';
import { sharedRateHit } from '@/lib/chat/sharedRateLimit';

// Code de la démo sur mesure échangé contre un laissez-passer (roadmap V2 P6.41).
export async function POST(request: Request) {
  const foreign = refuseForeignOrigin(request);
  if (foreign) return foreign;

  const body = await request.json().catch(() => null);
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (code.length !== DEMO_CODE_LENGTH) return new Response(`Saisissez les ${DEMO_CODE_LENGTH} chiffres reçus par email.`, { status: 400 });
  const id = demoChallengeId(body?.challenge);
  if (!id) return new Response('Ce code a expiré. Demandez-en un nouveau.', { status: 410 });

  // Compteur illisible : refus, sinon les essais ne seraient plus limités.
  const attempt = await sharedRateHit(getAdminClient(), `custom-demo:verify:${id}`, DEMO_CODE_ATTEMPTS, DEMO_CODE_MINUTES * 60);
  if (!attempt?.allowed) return new Response('Trop d’essais avec ce code. Demandez-en un nouveau.', { status: 429 });

  const pass = exchangeDemoCode(body?.challenge, code);
  if (!pass) return new Response('Ce code n’est pas le bon. Vérifiez le dernier email reçu.', { status: 400 });
  return Response.json({ pass });
}
