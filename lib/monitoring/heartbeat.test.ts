// Tests du battement de cœur du travailleur (roadmap V2 P6.16) : écriture, table absente sans plantage, journal unique.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const logs = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logInfo: logs.info, logWarn: logs.warn, logError: logs.error }));

const { createHeartbeat, startHeartbeat, WORKER_HEARTBEAT_NAME } = await import('./heartbeat');

const upsert = vi.fn();
const admin = { from: vi.fn(() => ({ upsert })) } as unknown as SupabaseClient<Database>;

beforeEach(() => {
  upsert.mockReset().mockResolvedValue({ error: null });
  logs.info.mockReset();
  logs.warn.mockReset();
});

afterEach(() => vi.useRealTimers());

describe('createHeartbeat', () => {
  it('writes the service name and the current time', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-23T12:00:00Z') });
    await createHeartbeat(admin, WORKER_HEARTBEAT_NAME)();
    expect(admin.from).toHaveBeenCalledWith('service_heartbeats');
    expect(upsert).toHaveBeenCalledWith({ name: 'import-worker', seen_at: '2026-12-23T12:00:00.000Z' });
    expect(logs.warn).not.toHaveBeenCalled();
  });

  it('does not throw when the table is missing, and logs it only once', async () => {
    upsert.mockResolvedValue({ error: { code: 'PGRST205', message: 'not found' } });
    const beat = createHeartbeat(admin, WORKER_HEARTBEAT_NAME);
    await expect(beat()).resolves.toBeUndefined();
    await beat();
    await beat();
    expect(logs.warn).toHaveBeenCalledTimes(1);
    expect(logs.warn).toHaveBeenCalledWith('heartbeat.write_failed', { name: 'import-worker', code: 'PGRST205', missingTable: true });
  });

  it('does not throw when the client itself throws, and logs the recovery', async () => {
    upsert.mockRejectedValueOnce(new TypeError('fetch failed'));
    const beat = createHeartbeat(admin, WORKER_HEARTBEAT_NAME);
    await expect(beat()).resolves.toBeUndefined();
    await beat();
    expect(logs.warn).toHaveBeenCalledWith('heartbeat.write_failed', { name: 'import-worker', code: null, missingTable: false });
    expect(logs.info).toHaveBeenCalledWith('heartbeat.write_restored', { name: 'import-worker' });
  });
});

describe('startHeartbeat', () => {
  it('beats at once, then every interval, until stopped', async () => {
    vi.useFakeTimers();
    const stop = startHeartbeat(admin, WORKER_HEARTBEAT_NAME, 60_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(upsert).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(upsert).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(upsert).toHaveBeenCalledTimes(3);
  });
});
