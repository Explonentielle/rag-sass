// Tests de la copie de la base (roadmap V2 P6.17) : commandes pg_dump sans secret, diagnostic expurgé, dossier par passage.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const command = vi.hoisted(() => ({ runCommand: vi.fn() }));
vi.mock('@/lib/backup/command', () => ({ runCommand: command.runCommand }));

const { backupPostgres, pgConnectionFromUrl, pgDumpArgs, PG_DUMPS } = await import('./postgres');
const { diagnosticLine, redact } = await import('./errors');

const URL_WITH_SECRET = 'postgresql://postgres.abcdefghijklmnop:S3cr%40tPass@aws-0-eu-west-3.pooler.supabase.com:5432/postgres';
const NOW = new Date('2026-12-23T02:15:00Z');

describe('pgConnectionFromUrl', () => {
  it('splits the connection string into PG* variables, password decoded', () => {
    const { env } = pgConnectionFromUrl(URL_WITH_SECRET);
    expect(env).toEqual({
      PGHOST: 'aws-0-eu-west-3.pooler.supabase.com',
      PGPORT: '5432',
      PGUSER: 'postgres.abcdefghijklmnop',
      PGPASSWORD: 'S3cr@tPass',
      PGDATABASE: 'postgres',
      PGSSLMODE: 'require',
    });
  });

  it('rejects a missing or malformed string without ever echoing it', () => {
    expect(() => pgConnectionFromUrl(undefined)).toThrowError('db_url_missing');
    for (const bad of ['not a url S3cr@tPass', 'https://user:S3cr@tPass@host/db', 'postgresql://host-only/db']) {
      try {
        pgConnectionFromUrl(bad);
        expect.unreachable();
      } catch (err) {
        expect((err as { reason: string }).reason).toBe('db_url_invalid');
        expect(JSON.stringify({ message: (err as Error).message, fields: (err as { fields: unknown }).fields })).not.toContain('S3cr');
      }
    }
  });
});

describe('pgDumpArgs', () => {
  it('builds custom-format commands with no secret, address or user in the arguments', () => {
    for (const spec of PG_DUMPS) {
      const args = pgDumpArgs(spec, '/backups/postgres/x.partial/public.dump');
      const joined = args.join(' ');
      expect(args).toContain('--format=custom');
      expect(args).toContain('--no-password');
      expect(joined).not.toMatch(/S3cr|pooler|abcdefghijklmnop|postgresql:/);
    }
    expect(pgDumpArgs(PG_DUMPS[0], 'f')).toEqual(['--format=custom', '--no-password', '--file=f', '--schema=public', '--no-owner']);
    expect(pgDumpArgs(PG_DUMPS[1], 'f')).toContain('--data-only');
    expect(pgDumpArgs(PG_DUMPS[1], 'f')).toContain('--schema=auth');
  });
});

describe('redact', () => {
  it('removes known secrets and any connection string from a diagnostic', () => {
    const { secrets } = pgConnectionFromUrl(URL_WITH_SECRET);
    const stderr = `pg_dump: error: connection to server at "aws-0-eu-west-3.pooler.supabase.com" (1.2.3.4), port 5432 failed: FATAL: password authentication failed for user "postgres.abcdefghijklmnop"\n`;
    const line = diagnosticLine(stderr, secrets);
    expect(line).toContain('password authentication failed');
    expect(line).not.toMatch(/pooler|abcdefghijklmnop/);
    expect(redact(`retry with ${URL_WITH_SECRET} now`, [])).toBe('retry with *** now');
  });
});

describe('backupPostgres', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'backup-pg-'));
    command.runCommand.mockReset().mockImplementation(async (_cmd: string, args: string[]) => {
      const file = args.find((a) => a.startsWith('--file='))!.slice('--file='.length);
      await writeFile(file, 'PGDMP');
      return { exitCode: 0, stdout: '', stderr: '' };
    });
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('writes public.dump and auth.dump in a dated folder, secrets only in the child environment', async () => {
    const result = await backupPostgres(dir, URL_WITH_SECRET, NOW);
    expect(result).toEqual({ stamp: '2026-12-23T021500Z', bytes: 10, files: 2, removed: 0 });
    expect((await readdir(path.join(dir, '2026-12-23T021500Z'))).sort()).toEqual(['auth.dump', 'public.dump']);
    for (const [cmd, args, options] of command.runCommand.mock.calls) {
      expect(cmd).toBe('pg_dump');
      expect(JSON.stringify(args)).not.toMatch(/S3cr|pooler/);
      expect(options.env.PGPASSWORD).toBe('S3cr@tPass');
    }
  });

  it('removes the partial folder and reports a redacted diagnostic when pg_dump fails', async () => {
    command.runCommand.mockResolvedValueOnce({
      exitCode: 1,
      stdout: '',
      stderr: 'pg_dump: error: connection to server at "aws-0-eu-west-3.pooler.supabase.com" failed: server version mismatch\n',
    });
    const failure = await backupPostgres(dir, URL_WITH_SECRET, NOW).catch((err) => err);
    expect(failure.reason).toBe('pg_dump_failed');
    expect(failure.fields.dump).toBe('public');
    expect(failure.fields.detail).toContain('server version mismatch');
    expect(JSON.stringify(failure.fields)).not.toMatch(/pooler|S3cr/);
    expect(await readdir(dir)).toEqual([]);
  });

  it('applies the retention to dated folders and cleans an interrupted run', async () => {
    for (let i = 1; i <= 10; i += 1) {
      const stamp = new Date(NOW.getTime() - i * 24 * 3600_000).toISOString().replace(/:/g, '').replace(/\.\d{3}Z$/, 'Z');
      await mkdir(path.join(dir, stamp));
    }
    await mkdir(path.join(dir, '2026-12-22T021500Z.partial'));
    const result = await backupPostgres(dir, URL_WITH_SECRET, NOW);
    const left = await readdir(dir);
    expect(left).not.toContain('2026-12-22T021500Z.partial');
    // 11 passages : les 7 derniers jours, plus le dimanche 13/12 (semaine 50) ; les 14, 15 et 16/12 partent.
    expect(result.removed).toBe(3);
    expect(left).toHaveLength(8);
    expect(left).toContain('2026-12-13T021500Z');
  });
});
