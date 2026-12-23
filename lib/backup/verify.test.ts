// Tests du mode verify (roadmap V2 P6.17) : inventaire lisible, âges, lecture seule (aucune écriture, aucun appel modifiant).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Client } from '@elastic/elasticsearch';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { collectInventory, formatInventory, formatAge } = await import('./verify');
const { backupPaths } = await import('./run');

const NOW = Date.parse('2026-12-23T10:00:00Z');
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'backup-verify-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** Seule la lecture de la liste des instantanés existe : tout autre appel ferait échouer le test. */
function readOnlyEs(get: () => Promise<unknown>) {
  return new Proxy(
    { snapshot: { get } },
    {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target];
        throw new Error(`appel inattendu : ${String(prop)}`);
      },
    }
  ) as unknown as Client;
}

async function snapshotTree(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const name of await readdir(dir, { recursive: true })) {
    const info = await stat(path.join(dir, name));
    out.push(`${name}:${info.size}:${info.mtimeMs}`);
  }
  return out.sort();
}

describe('verify', () => {
  it('lists snapshots, dumps and the storage copy with their age, without changing anything', async () => {
    await mkdir(path.join(root, 'postgres/2026-12-23T021500Z'), { recursive: true });
    await writeFile(path.join(root, 'postgres/2026-12-23T021500Z/public.dump'), 'x'.repeat(2048));
    await writeFile(path.join(root, 'postgres/2026-12-23T021500Z/auth.dump'), 'x'.repeat(10));
    await mkdir(path.join(root, 'postgres/2026-12-22T021500Z.partial'), { recursive: true });
    await mkdir(path.join(root, 'storage'), { recursive: true });
    await writeFile(
      path.join(root, 'storage/index.json'),
      JSON.stringify({
        version: 1,
        buckets: { documents: {}, 'chatbot-logos': {} },
        objects: { 'documents/a': { size: 1000, updatedAt: '' }, 'documents/b': { size: 24, updatedAt: '', deletedAt: '2026-12-20T00:00:00Z' } },
      })
    );
    await writeFile(path.join(root, 'status.json'), JSON.stringify({ lastSuccessAt: '2026-12-23T02:40:00.000Z', lastRun: null }));
    const before = await snapshotTree(root);

    const get = vi.fn().mockResolvedValue({
      snapshots: [
        { snapshot: 'auto-2026-12-23t021500z', start_time_in_millis: Date.parse('2026-12-23T02:15:00Z'), state: 'SUCCESS', indices: ['documents_chunks-000001'] },
        { snapshot: 'before-migration', start_time_in_millis: Date.parse('2026-12-01T10:00:00Z'), state: 'SUCCESS', indices: ['a', 'b'] },
      ],
    });
    const inventory = await collectInventory(readOnlyEs(get), backupPaths(root), { status: 'disabled' });
    const text = formatInventory(inventory, NOW).join('\n');

    expect(text).toContain('Dernière sauvegarde complète réussie : il y a 7 h');
    expect(text).toContain('auto-2026-12-23t021500z  SUCCESS  1 index  il y a 8 h');
    expect(text).toContain('before-migration  SUCCESS  2 index  il y a 22 j (manuel)');
    expect(text).toContain('2026-12-23T021500Z  il y a 8 h  auth.dump 10 o, public.dump 2.0 Ko');
    expect(text).not.toContain('.partial');
    expect(text).toContain('2 compartiments, 1 fichiers, 1 supprimés');
    expect(text).toContain('NON configurée');
    expect(await snapshotTree(root)).toEqual(before);
  });

  it('reports "never" and empty sections on a fresh VPS, and survives an unreachable Elasticsearch', async () => {
    const get = vi.fn().mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED 10.0.0.5:9200'), { name: 'ConnectionError' }));
    const text = formatInventory(await collectInventory(readOnlyEs(get), backupPaths(root), { status: 'disabled' }), NOW).join('\n');
    expect(text).toContain('réussie : jamais');
    expect(text).toContain('illisibles ({"error":"ConnectionError"})');
    expect(text).not.toContain('10.0.0.5');
    expect(text).toContain('aucune copie');
    expect(await readdir(root)).toEqual([]);
  });

  it('shows the failed steps of the last run and the off-site status', () => {
    const text = formatInventory(
      {
        snapshots: [],
        pgRuns: [],
        storage: { live: 0, deleted: 0, bytes: 0, buckets: 0, indexed: false },
        status: {
          lastSuccessAt: null,
          lastRun: {
            startedAt: '',
            finishedAt: '2026-12-23T02:20:00.000Z',
            ok: false,
            steps: [
              { step: 'postgres', ok: false, durationMs: 1, fields: {} },
              { step: 'offsite', ok: true, durationMs: 1, fields: {} },
            ],
          },
        },
        offsite: 'ok',
      },
      NOW
    ).join('\n');
    expect(text).toContain('Dernier passage en échec (2026-12-23T02:20:00.000Z) : postgres');
    expect(text).toContain('configurée ; dernier envoi : réussi');
  });

  it('formats ages in minutes, hours, then days', () => {
    expect(formatAge(5 * 60_000)).toBe('5 min');
    expect(formatAge(30 * 3600_000)).toBe('30 h');
    expect(formatAge(72 * 3600_000)).toBe('3 j');
  });
});
