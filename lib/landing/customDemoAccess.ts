import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { getRequestOrigin } from '@/lib/chat/embedAccess';
import { getClientIp } from '@/lib/chat/rateLimit';
import { ipFingerprint, sharedRateHit } from '@/lib/chat/sharedRateLimit';
import { checkQuota } from '@/lib/billing/usage';
import { DEMO_ORG_ID } from '@/lib/landing/customDemo';
import { logWarn } from '@/lib/logger';

const BUSY = 'Trop de démos ont été créées aujourd’hui. Essayez les deux démos ci-dessous, ou revenez demain.';

/** Accès anonyme à la démo sur mesure ; null si la demande peut continuer. Compteur illisible : refus, chaque création coûte. */
export async function refuseCustomDemo(
  admin: SupabaseClient<Database>,
  request: Request,
  action: 'create' | 'dictation',
  limits: { perIp: number; total: number }
): Promise<Response | null> {
  if (getRequestOrigin(request) !== new URL(request.url).origin) return new Response('Accès refusé.', { status: 403 });

  const { data: org } = await admin.from('organizations').select('plan, overage_mode').eq('id', DEMO_ORG_ID).maybeSingle();
  if (!org) return new Response('Cette démo n’est pas encore ouverte.', { status: 404 });

  const mine = await sharedRateHit(admin, `custom-demo:${action}:${ipFingerprint(getClientIp(request))}`, limits.perIp, 86_400);
  if (!mine?.allowed) {
    logWarn('custom_demo.refused', { action, reason: mine ? 'ip' : 'counter' });
    return new Response('Vous avez atteint le nombre d’essais possibles aujourd’hui. Revenez demain, ou créez votre compte gratuit.', { status: 429 });
  }
  const all = await sharedRateHit(admin, `custom-demo:${action}:all`, limits.total, 86_400);
  const quota = all?.allowed ? await checkQuota(admin, { organizationId: DEMO_ORG_ID, plan: org.plan, overageMode: org.overage_mode }) : null;
  if (!quota || quota.blocked) {
    logWarn('custom_demo.refused', { action, reason: quota ? 'quota' : 'total' });
    return new Response(BUSY, { status: 429 });
  }
  return null;
}
