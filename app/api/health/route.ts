import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/chat/rateLimit';
import { getHealthReport } from '@/lib/monitoring/health';

// Route publique de surveillance (roadmap V2 P6.16), appelée toutes les 5 minutes par un moniteur externe
// (docs/deployment.md, section Surveillance) : 200 si tout répond, 503 sinon, sans aucun détail dans la réponse.
export const dynamic = 'force-dynamic';

/** Large pour un moniteur (un appel toutes les 5 minutes), bloquant pour un robot ; le cache borne le reste. */
const HEALTH_REQUESTS_PER_MINUTE = 30;
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const limit = checkRateLimit(`health:${getClientIp(request)}`, HEALTH_REQUESTS_PER_MINUTE);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Trop de requêtes.' },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(limit.retryAfterSeconds ?? 60) } }
    );
  }
  const { ok, checks } = await getHealthReport();
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503, headers: NO_STORE });
}
