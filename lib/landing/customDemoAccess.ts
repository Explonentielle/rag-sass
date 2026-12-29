import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getRequestOrigin } from '@/lib/chat/embedAccess';
import { getClientIp } from '@/lib/chat/rateLimit';
import { ipFingerprint, sharedRateHit } from '@/lib/chat/sharedRateLimit';
import { checkQuota } from '@/lib/billing/usage';
import { DEMO_ORG_ID } from '@/lib/landing/customDemo';
import { demoEmailFingerprint } from '@/lib/landing/demoEmailCheck';
import { logWarn } from '@/lib/logger';

const BUSY = 'Trop de démos ont été créées aujourd’hui. Essayez l’assistant de la page d’accueil, ou revenez demain.';

const LIMIT_REACHED = 'Vous avez atteint le nombre d’essais possibles aujourd’hui. Revenez demain, ou créez votre compte gratuit.';

export function refuseForeignOrigin(request: Request): Response | null {
  return getRequestOrigin(request) === new URL(request.url).origin ? null : new Response('Accès refusé.', { status: 403 });
}

/** Un essai de plus pour cette adresse email ; null si la demande peut continuer. */
export async function countDemoEmail(admin: SupabaseClient<Database>, action: 'code' | 'create', email: string, limit: number): Promise<Response | null> {
  const hit = await sharedRateHit(admin, `custom-demo:${action}:email:${demoEmailFingerprint(email)}`, limit, 86_400);
  if (hit?.allowed) return null;
  logWarn('custom_demo.refused', { action, reason: hit ? 'email' : 'counter' });
  return new Response(LIMIT_REACHED, { status: 429 });
}

/** Accès anonyme à la démo sur mesure ; null si la demande peut continuer. Compteur illisible : refus, chaque création coûte. */
export async function refuseCustomDemo(
  admin: SupabaseClient<Database>,
  request: Request,
  action: 'code' | 'create' | 'dictation',
  limits: { perIp: number; total: number }
): Promise<Response | null> {
  const foreign = refuseForeignOrigin(request);
  if (foreign) return foreign;

  const { data: org } = await admin.from('organizations').select('plan, overage_mode').eq('id', DEMO_ORG_ID).maybeSingle();
  if (!org) return new Response('Cette démo n’est pas encore ouverte.', { status: 404 });

  const mine = await sharedRateHit(admin, `custom-demo:${action}:${ipFingerprint(getClientIp(request))}`, limits.perIp, 86_400);
  if (!mine?.allowed) {
    logWarn('custom_demo.refused', { action, reason: mine ? 'ip' : 'counter' });
    return new Response(LIMIT_REACHED, { status: 429 });
  }
  const all = await sharedRateHit(admin, `custom-demo:${action}:all`, limits.total, 86_400);
  const quota = all?.allowed ? await checkQuota(admin, { organizationId: DEMO_ORG_ID, plan: org.plan, overageMode: org.overage_mode }) : null;
  if (!quota || quota.blocked) {
    logWarn('custom_demo.refused', { action, reason: quota ? 'quota' : 'total' });
    return new Response(BUSY, { status: 429 });
  }
  return null;
}
