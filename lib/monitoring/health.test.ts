// Tests de la surveillance (roadmap V2 P6.16) : chaque vérification (succès, panne, délai), agrégation, travailleur.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const logs = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logInfo: logs.info, logWarn: logs.warn, logError: logs.error }));

const es = vi.hoisted(() => ({ ping: vi.fn() }));
vi.mock('@/lib/rag/elasticsearch', () => ({ getEsClient: () => ({ ping: es.ping }) }));

vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => fakeAdmin() }));

const { runHealthChecks, getHealthReport, resetHealthState, CHECK_TIMEOUT_MS, HEARTBEAT_MAX_AGE_MS, QUEUED_MAX_AGE_MS, BACKUP_MAX_AGE_MS } =
  await import('./health');

type Res = { data: unknown; error: { code?: string; message?: string } | null };
const NOW = Date.parse('2026-12-23T12:00:00Z');
const never = () => new Promise<never>(() => undefined);

const db = {
  organizations: { data: [{ id: 'o1' }], error: null } as Res | 'hang',
  heartbeat: { data: { seen_at: new Date(NOW - 30_000).toISOString() }, error: null } as Res,
  backup: { data: { seen_at: new Date(NOW - 3_600_000).toISOString() }, error: null } as Res,
  queued: { data: [], error: null } as Res,
  running: { data: [], error: null } as Res,
  calls: [] as { table: string; filters: Record<string, unknown> }[],
};

function fakeAdmin() {
  return {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const resolve = (): Promise<Res> => {
        db.calls.push({ table, filters });
        if (table === 'organizations') return db.organizations === 'hang' ? never() : Promise.resolve(db.organizations);
        if (table === 'service_heartbeats') return Promise.resolve(filters.name === 'backup' ? db.backup : db.heartbeat);
        return Promise.resolve(filters.status === 'queued' ? db.queued : db.running);
      };
      const chain = {
        select: () => chain,
        eq: (column: string, value: unknown) => ((filters[column] = value), chain),
        lt: (column: string, value: unknown) => ((filters[`${column}<`] = value), chain),
        gt: (column: string, value: unknown) => ((filters[`${column}>`] = value), chain),
        limit: () => chain,
        maybeSingle: resolve,
        then: (ok: (r: Res) => unknown, ko?: (e: unknown) => unknown) => resolve().then(ok, ko),
      };
      return chain;
    },
  } as unknown as SupabaseClient<Database>;
}

const fetchMock = vi.fn();

beforeEach(() => {
  resetHealthState();
  db.organizations = { data: [{ id: 'o1' }], error: null };
  db.heartbeat = { data: { seen_at: new Date(NOW - 30_000).toISOString() }, error: null };
  db.backup = { data: { seen_at: new Date(NOW - 3_600_000).toISOString() }, error: null };
  db.queued = { data: [], error: null };
  db.running = { data: [], error: null };
  db.calls.length = 0;
  es.ping.mockReset().mockResolvedValue(true);
  fetchMock.mockReset().mockResolvedValue(new Response('{"error":"Not found"}', { status: 404 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('OCR_SERVICE_URL', 'https://vps.example.test:8443');
  logs.info.mockReset();
  logs.warn.mockReset();
  logs.error.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const run = () => runHealthChecks(fakeAdmin(), NOW);

describe('runHealthChecks', () => {
  it('reports ok when every service answers', async () => {
    expect(await run()).toEqual({ ok: true, checks: { supabase: 'ok', elasticsearch: 'ok', ocr: 'ok', worker: 'ok', backup: 'ok' } });
  });

  it('pings Elasticsearch with the short timeout and no retry', async () => {
    await run();
    expect(es.ping).toHaveBeenCalledWith(undefined, { requestTimeout: CHECK_TIMEOUT_MS, maxRetries: 0 });
  });

  it('marks Supabase ko on a query error, and the whole report ko', async () => {
    db.organizations = { data: null, error: { code: 'PGRST301', message: 'boom' } };
    const report = await run();
    expect(report.ok).toBe(false);
    expect(report.checks.supabase).toBe('ko');
    expect(logs.warn).toHaveBeenCalledWith('health.check_failed', { check: 'supabase', reason: 'query', code: 'PGRST301' });
  });

  it('marks Elasticsearch ko when the ping fails or answers false', async () => {
    es.ping.mockRejectedValueOnce(Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:9200'), { name: 'ConnectionError' }));
    expect((await run()).checks.elasticsearch).toBe('ko');
    resetHealthState();
    es.ping.mockResolvedValueOnce(false);
    expect((await run()).checks.elasticsearch).toBe('ko');
  });

  it('never logs an error message, which may carry an address', async () => {
    es.ping.mockRejectedValueOnce(Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:9200'), { name: 'ConnectionError' }));
    fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }));
    await run();
    const logged = JSON.stringify(logs.warn.mock.calls);
    expect(logged).not.toContain('10.0.0.1');
    expect(logged).not.toContain('vps.example.test');
    expect(logs.warn).toHaveBeenCalledWith('health.check_failed', { check: 'ocr', reason: 'network', error: 'TypeError', code: 'ENOTFOUND' });
  });

  it('counts any HTTP answer of the OCR service as reachable, even 401 or 404', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 401 }));
    expect((await run()).checks.ocr).toBe('ok');
    expect(fetchMock).toHaveBeenCalledWith('https://vps.example.test:8443', expect.objectContaining({ method: 'GET' }));
  });

  it('marks the OCR service ko on a network error or a Caddy gateway error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect((await run()).checks.ocr).toBe('ko');
    fetchMock.mockResolvedValueOnce(new Response('', { status: 502 }));
    expect((await run()).checks.ocr).toBe('ko');
  });

  it('keeps the OCR check ok when the service is not configured', async () => {
    vi.stubEnv('OCR_SERVICE_URL', '');
    expect((await run()).checks.ocr).toBe('ok');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('marks a check ko after the timeout, without waiting for the service', async () => {
    vi.useFakeTimers();
    db.organizations = 'hang';
    es.ping.mockImplementationOnce(never);
    fetchMock.mockImplementationOnce(never);
    const pending = run();
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS);
    const report = await pending;
    expect(report.checks).toEqual({ supabase: 'ko', elasticsearch: 'ko', ocr: 'ko', worker: 'ok', backup: 'ok' });
    expect(logs.warn).toHaveBeenCalledWith('health.check_failed', { check: 'elasticsearch', reason: 'timeout' });
  });
});

describe('worker check', () => {
  it('is ko when the heartbeat is older than 5 minutes', async () => {
    db.heartbeat = { data: { seen_at: new Date(NOW - HEARTBEAT_MAX_AGE_MS - 1_000).toISOString() }, error: null };
    const report = await run();
    expect(report.checks.worker).toBe('ko');
    expect(logs.warn).toHaveBeenCalledWith('health.check_failed', { check: 'worker', reason: 'heartbeat_stale', ageSeconds: 301 });
  });

  it('is ok without the table (migration 0072 not applied), and logs it once', async () => {
    db.heartbeat = { data: null, error: { code: 'PGRST205', message: 'relation not found' } };
    expect((await run()).checks.worker).toBe('ok');
    resetHealthState();
    await run();
    await run();
    expect(logs.info.mock.calls.filter(([event]) => event === 'health.heartbeat_table_missing')).toHaveLength(2);
  });

  it('is ok when the table exists but the worker has not written yet', async () => {
    db.heartbeat = { data: null, error: null };
    expect((await run()).checks.worker).toBe('ok');
    expect(logs.info).toHaveBeenCalledWith('health.heartbeat_never_seen', {});
  });

  it('is ko when a job waits in queue for over 15 minutes and no running job is alive, even without heartbeat', async () => {
    db.heartbeat = { data: null, error: { code: '42P01' } };
    db.queued = { data: [{ id: 'j1' }], error: null };
    expect((await run()).checks.worker).toBe('ko');
    const queuedCall = db.calls.find((c) => c.table === 'import_jobs' && c.filters.status === 'queued');
    expect(queuedCall?.filters['created_at<']).toBe(new Date(NOW - QUEUED_MAX_AGE_MS).toISOString());
  });

  it('is ko when the heartbeat is recent but the queue is stuck', async () => {
    db.queued = { data: [{ id: 'j1' }], error: null };
    expect((await run()).checks.worker).toBe('ko');
  });

  it('stays ok when a job waits behind a long running job that is still alive', async () => {
    db.queued = { data: [{ id: 'j1' }], error: null };
    db.running = { data: [{ id: 'j0' }], error: null };
    expect((await run()).checks.worker).toBe('ok');
  });

  it('is ko on any other heartbeat query error', async () => {
    db.heartbeat = { data: null, error: { code: 'XX000' } };
    expect((await run()).checks.worker).toBe('ko');
  });
});

describe('backup check (roadmap V2 P6.17)', () => {
  it('is ok when the last backup succeeded less than 26 hours ago', async () => {
    db.backup = { data: { seen_at: new Date(NOW - BACKUP_MAX_AGE_MS + 60_000).toISOString() }, error: null };
    expect((await run()).checks.backup).toBe('ok');
    expect(db.calls.some((c) => c.table === 'service_heartbeats' && c.filters.name === 'backup')).toBe(true);
  });

  it('is ko when the last backup is older than 26 hours, and the whole report ko', async () => {
    db.backup = { data: { seen_at: new Date(NOW - BACKUP_MAX_AGE_MS - 3_600_000).toISOString() }, error: null };
    const report = await run();
    expect(report.ok).toBe(false);
    expect(report.checks).toEqual({ supabase: 'ok', elasticsearch: 'ok', ocr: 'ok', worker: 'ok', backup: 'ko' });
    expect(logs.warn).toHaveBeenCalledWith('health.check_failed', { check: 'backup', reason: 'backup_stale', ageHours: 27 });
  });

  it('is ok when no backup ever ran (service not deployed yet), and logs it once', async () => {
    db.backup = { data: null, error: null };
    expect((await run()).checks.backup).toBe('ok');
    await run();
    expect(logs.info.mock.calls.filter(([event]) => event === 'health.backup_never_seen')).toHaveLength(1);
  });

  it('is ok without the heartbeat table, ko on any other query error', async () => {
    db.backup = { data: null, error: { code: 'PGRST205' } };
    expect((await run()).checks.backup).toBe('ok');
    db.backup = { data: null, error: { code: 'XX000' } };
    expect((await run()).checks.backup).toBe('ko');
  });
});

describe('getHealthReport', () => {
  it('reuses a recent result instead of checking the services again', async () => {
    await getHealthReport(NOW);
    await getHealthReport(NOW + 5_000);
    expect(es.ping).toHaveBeenCalledTimes(1);
    await getHealthReport(NOW + 11_000);
    expect(es.ping).toHaveBeenCalledTimes(2);
  });
});
