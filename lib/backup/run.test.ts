// Tests d'un passage de sauvegarde (roadmap V2 P6.17) : étapes indépendantes, battement seulement après réussite, verrou.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const logs = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logInfo: logs.info, logWarn: logs.warn, logError: logs.error }));

const { runBackup, backupPaths, readStatus, acquireLock, STALE_LOCK_MS } = await import('./run');
const { BackupError } = await import('./errors');
const { createHeartbeat, BACKUP_HEARTBEAT_NAME } = await import('@/lib/monitoring/heartbeat');

const NOW = new Date('2026-12-23T02:15:00Z');
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'backup-run-'));
  logs.info.mockReset();
  logs.warn.mockReset();
  logs.error.mockReset();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const okSteps = () => ({
  elasticsearch: vi.fn().mockResolvedValue({ snapshot: 'auto-x', indices: 1 }),
  postgres: vi.fn().mockResolvedValue({ bytes: 100 }),
  storage: vi.fn().mockResolvedValue({ objects: 3 }),
  offsite: vi.fn().mockResolvedValue({ durationMs: 5 }) as (() => Promise<Record<string, unknown>>) | null,
});

describe('runBackup', () => {
  it('runs every step, records the success and writes the heartbeat', async () => {
    const steps = okSteps();
    const heartbeat = vi.fn().mockResolvedValue(undefined);
    const result = await runBackup({ paths: backupPaths(root), steps, heartbeat, now: () => NOW });
    expect(result.ok).toBe(true);
    expect(result.steps.map((s) => s.step)).toEqual(['elasticsearch', 'postgres', 'storage', 'offsite']);
    expect(heartbeat).toHaveBeenCalledTimes(1);
    expect((await readStatus(path.join(root, 'status.json'))).lastSuccessAt).toBe(NOW.toISOString());
    expect(existsSync(path.join(root, '.lock'))).toBe(false);
  });

  it('still runs the other steps when one fails, without heartbeat, keeping the previous success date', async () => {
    await writeFile(path.join(root, 'status.json'), JSON.stringify({ lastSuccessAt: '2026-12-22T02:20:00.000Z', lastRun: null }));
    const steps = okSteps();
    steps.elasticsearch.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED 10.0.0.5:9200'), { name: 'ConnectionError' }));
    const heartbeat = vi.fn();
    const result = await runBackup({ paths: backupPaths(root), steps, heartbeat, now: () => NOW });
    expect(result.ok).toBe(false);
    expect(steps.postgres).toHaveBeenCalled();
    expect(steps.storage).toHaveBeenCalled();
    expect(steps.offsite).toHaveBeenCalled();
    expect(heartbeat).not.toHaveBeenCalled();
    const status = await readStatus(path.join(root, 'status.json'));
    expect(status.lastSuccessAt).toBe('2026-12-22T02:20:00.000Z');
    expect(status.lastRun?.ok).toBe(false);
    expect(JSON.stringify(logs.error.mock.calls)).not.toContain('10.0.0.5');
    expect(logs.error).toHaveBeenCalledWith('backup.step_failed', expect.objectContaining({ step: 'elasticsearch', error: 'ConnectionError' }));
  });

  it('succeeds with a warning when the off-site copy is not configured', async () => {
    const steps = { ...okSteps(), offsite: null };
    const result = await runBackup({ paths: backupPaths(root), steps, heartbeat: vi.fn(), now: () => NOW });
    expect(result.ok).toBe(true);
    expect(logs.warn).toHaveBeenCalledWith('backup.offsite_disabled', expect.any(Object));
  });

  it('logs the fields of a BackupError, never a raw message', async () => {
    const steps = okSteps();
    steps.postgres.mockRejectedValue(new BackupError('pg_dump_failed', { dump: 'public', exitCode: 1, detail: 'server version mismatch' }));
    await runBackup({ paths: backupPaths(root), steps, heartbeat: vi.fn(), now: () => NOW });
    expect(logs.error).toHaveBeenCalledWith(
      'backup.step_failed',
      expect.objectContaining({ step: 'postgres', reason: 'pg_dump_failed', dump: 'public', detail: 'server version mismatch' })
    );
  });

  it('does not fail nor throw when the heartbeat cannot be written (table missing, base unreachable)', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: { code: 'PGRST205', message: 'not found' } });
    const admin = { from: vi.fn(() => ({ upsert })) } as unknown as SupabaseClient<Database>;
    const result = await runBackup({ paths: backupPaths(root), steps: okSteps(), heartbeat: createHeartbeat(admin, BACKUP_HEARTBEAT_NAME), now: () => NOW });
    expect(result.ok).toBe(true);
    expect(upsert).toHaveBeenCalledWith({ name: 'backup', seen_at: expect.any(String) });
    expect(logs.warn).toHaveBeenCalledWith('heartbeat.write_failed', { name: 'backup', code: 'PGRST205', missingTable: true });

    upsert.mockRejectedValue(new TypeError('fetch failed'));
    const again = await runBackup({ paths: backupPaths(root), steps: okSteps(), heartbeat: createHeartbeat(admin, BACKUP_HEARTBEAT_NAME), now: () => NOW });
    expect(again.ok).toBe(true);
  });
});

describe('acquireLock', () => {
  it('refuses a second run while one is in progress, then accepts after release', async () => {
    const lock = path.join(root, '.lock');
    const release = await acquireLock(lock, NOW.getTime());
    await expect(acquireLock(lock, NOW.getTime())).rejects.toMatchObject({ reason: 'locked' });
    await expect(runBackup({ paths: backupPaths(root), steps: okSteps(), heartbeat: vi.fn(), now: () => NOW })).rejects.toMatchObject({ reason: 'locked' });
    release();
    const again = await acquireLock(lock, NOW.getTime());
    again();
  });

  it('replaces a lock left by a killed run after 6 hours', async () => {
    const lock = path.join(root, '.lock');
    await writeFile(lock, '{}');
    const old = (Date.now() - STALE_LOCK_MS - 60_000) / 1000;
    await utimes(lock, old, old);
    const release = await acquireLock(lock, Date.now());
    expect(logs.warn).toHaveBeenCalledWith('backup.stale_lock_replaced', expect.any(Object));
    expect(JSON.parse(await readFile(lock, 'utf-8')).startedAt).toBeTruthy();
    release();
  });
});
