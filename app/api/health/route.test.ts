// Tests de GET /api/health (roadmap V2 P6.16) : 200 ou 503, réponse minimale sans détail, limite de débit.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const state = vi.hoisted(() => ({ dbError: null as { code: string; message: string } | null, ping: vi.fn() }));

vi.mock('@/lib/rag/elasticsearch', () => ({ getEsClient: () => ({ ping: state.ping }) }));
vi.mock('@/lib/supabase/admin', () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      const result = () =>
        Promise.resolve(
          table === 'service_heartbeats'
            ? { data: { seen_at: new Date().toISOString() }, error: null }
            : table === 'organizations'
              ? { data: state.dbError ? null : [{ id: 'o1' }], error: state.dbError }
              : { data: [], error: null }
        );
      const chain = {
        select: () => chain,
        eq: () => chain,
        lt: () => chain,
        gt: () => chain,
        limit: () => chain,
        maybeSingle: result,
        then: (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => result().then(ok, ko),
      };
      return chain;
    },
  }),
}));

const { GET } = await import('./route');
const { resetHealthState } = await import('@/lib/monitoring/health');

let ipCounter = 0;
const call = (ip = `203.0.113.${++ipCounter}`) =>
  GET(new Request('http://localhost/api/health', { headers: { 'x-forwarded-for': ip } }));

beforeEach(() => {
  resetHealthState();
  state.dbError = null;
  state.ping.mockReset().mockResolvedValue(true);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
  vi.stubEnv('OCR_SERVICE_URL', 'https://secret-host.example.test:8443');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('GET /api/health', () => {
  it('answers 200 with the minimal body when everything is up, never cached', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: true, checks: { supabase: 'ok', elasticsearch: 'ok', ocr: 'ok', worker: 'ok', backup: 'ok' } });
  });

  it('answers 503 with only "ko" values, without any message, address or code', async () => {
    state.dbError = { code: 'PGRST301', message: 'JWT secret mismatch for https://db.example.test' };
    state.ping.mockRejectedValue(new Error('connect ECONNREFUSED https://secret-host.example.test:9200'));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed secret-host.example.test')));
    const res = await call();
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: false, checks: { supabase: 'ko', elasticsearch: 'ko', ocr: 'ko', worker: 'ok', backup: 'ok' } });
    expect(text).not.toMatch(/example\.test|PGRST|ECONNREFUSED|JWT|fetch/);
  });

  it('limits the calls per address, and close calls share a single check of the services', async () => {
    const ip = '198.51.100.7';
    for (let i = 0; i < 30; i += 1) expect((await call(ip)).status).toBe(200);
    const res = await call(ip);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
    expect(state.ping).toHaveBeenCalledTimes(1);
  });
});
