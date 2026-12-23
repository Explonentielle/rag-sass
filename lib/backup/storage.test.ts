// Tests de la copie des fichiers Storage (roadmap V2 P6.17) : choix incrémental, objets supprimés gardés 30 jours, chemins sûrs.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { backupStorage, isSafeKey, localPathFor, planStorageSync, restoreStorage, type IndexEntry, type RemoteObject } from './storage';

const NOW = Date.parse('2026-12-23T02:15:00Z');
const DAY = 24 * 3600_000;
const obj = (p: string, size = 10, updatedAt = '2026-12-01T00:00:00Z'): RemoteObject => ({ bucket: 'documents', path: p, size, updatedAt, mimetype: 'application/pdf' });
const entry = (size = 10, updatedAt = '2026-12-01T00:00:00Z', deletedAt?: string): IndexEntry => ({ size, updatedAt, mimetype: 'application/pdf', ...(deletedAt && { deletedAt }) });

describe('planStorageSync', () => {
  it('downloads new objects, and objects whose size or date changed', () => {
    const index = { 'documents/a.pdf': entry(), 'documents/b.pdf': entry(), 'documents/c.pdf': entry() };
    const plan = planStorageSync(index, [obj('a.pdf'), obj('b.pdf', 11), obj('c.pdf', 10, '2026-12-20T00:00:00Z'), obj('d.pdf')], NOW, () => true);
    expect(plan.unchanged).toEqual(['documents/a.pdf']);
    expect(plan.download.map((o) => o.path)).toEqual(['b.pdf', 'c.pdf', 'd.pdf']);
  });

  it('downloads again an unchanged object whose local file disappeared', () => {
    const plan = planStorageSync({ 'documents/a.pdf': entry() }, [obj('a.pdf')], NOW, () => false);
    expect(plan.download).toHaveLength(1);
  });

  it('marks a vanished object deleted once, keeps it 30 days, then purges it', () => {
    const index = {
      'documents/new-gone.pdf': entry(),
      'documents/recent-gone.pdf': entry(10, '2026-12-01T00:00:00Z', new Date(NOW - 29 * DAY).toISOString()),
      'documents/old-gone.pdf': entry(10, '2026-12-01T00:00:00Z', new Date(NOW - 31 * DAY).toISOString()),
    };
    const plan = planStorageSync(index, [], NOW, () => true);
    expect(plan.newlyDeleted).toEqual(['documents/new-gone.pdf']);
    expect(plan.purge).toEqual(['documents/old-gone.pdf']);
    expect(plan.download).toHaveLength(0);
  });

  it('treats a reappeared object as unchanged when it is identical', () => {
    const index = { 'documents/a.pdf': entry(10, '2026-12-01T00:00:00Z', new Date(NOW - DAY).toISOString()) };
    const plan = planStorageSync(index, [obj('a.pdf')], NOW, () => true);
    expect(plan.unchanged).toEqual(['documents/a.pdf']);
    expect(plan.newlyDeleted).toHaveLength(0);
  });
});

describe('safe local paths', () => {
  it('refuses object names that would leave the copy folder', () => {
    expect(isSafeKey('documents/org/corpus/file.pdf')).toBe(true);
    expect(isSafeKey('documents/../../etc/passwd')).toBe(false);
    expect(isSafeKey('documents//x')).toBe(false);
    expect(isSafeKey('documents/./x')).toBe(false);
    expect(() => localPathFor('/backups/storage/files', 'documents/../x')).toThrow();
    expect(localPathFor('/backups/storage/files', 'documents/a.pdf')).toBe(path.resolve('/backups/storage/files', 'documents/a.pdf'));
  });
});

/** Faux client Storage : compartiments et objets en mémoire, dossiers simulés comme l'API (id null). */
function fakeStorage(files: Record<string, Record<string, { body: string; updatedAt: string }>>, options: { failList?: boolean } = {}) {
  const downloads: string[] = [];
  const uploads: string[] = [];
  const created: string[] = [];
  const admin = {
    storage: {
      listBuckets: async () => ({ data: Object.keys(files).map((id) => ({ id, name: id, public: id === 'chatbot-logos' })), error: null }),
      createBucket: async (id: string) => {
        created.push(id);
        files[id] = {};
        return { data: { name: id }, error: null };
      },
      from: (bucket: string) => ({
        list: async (prefix: string, opts: { limit: number; offset: number }) => {
          if (options.failList) return { data: null, error: { message: 'boom' } };
          const names = new Map<string, { id: string | null; updated_at?: string; metadata?: Record<string, unknown> }>();
          for (const [p, f] of Object.entries(files[bucket] ?? {})) {
            if (prefix && !p.startsWith(`${prefix}/`)) continue;
            const rest = prefix ? p.slice(prefix.length + 1) : p;
            const [head, ...tail] = rest.split('/');
            if (tail.length) names.set(head, { id: null });
            else names.set(head, { id: `id-${p}`, updated_at: f.updatedAt, metadata: { size: f.body.length, mimetype: 'text/plain' } });
          }
          const all = [...names.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, e]) => ({ name, ...e }));
          return { data: all.slice(opts.offset, opts.offset + opts.limit), error: null };
        },
        download: async (p: string) => {
          downloads.push(`${bucket}/${p}`);
          return { data: new Blob([files[bucket][p].body]), error: null };
        },
        upload: async (p: string, body: Buffer) => {
          uploads.push(`${bucket}/${p}`);
          files[bucket][p] = { body: body.toString('utf-8'), updatedAt: '2026-12-24T00:00:00Z' };
          return { data: { path: p }, error: null };
        },
      }),
    },
  };
  return { admin: admin as unknown as SupabaseClient<Database>, downloads, uploads, created };
}

describe('backupStorage', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'backup-storage-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('copies every bucket recursively, then only what changed on the next run', async () => {
    const files = {
      documents: {
        'org1/corpus1/a.pdf': { body: 'AAAA', updatedAt: '2026-12-01T00:00:00Z' },
        'org1/corpus1/sub/b.pdf': { body: 'BB', updatedAt: '2026-12-01T00:00:00Z' },
      },
      'chatbot-logos': { 'org1/logo.png': { body: 'PNG', updatedAt: '2026-12-01T00:00:00Z' } },
    };
    const fake = fakeStorage(files);
    const first = await backupStorage(fake.admin, root, new Date(NOW));
    expect(first).toMatchObject({ buckets: 2, objects: 3, downloaded: 3, downloadedBytes: 9, failed: 0 });
    expect(await readFile(path.join(root, 'files/documents/org1/corpus1/sub/b.pdf'), 'utf-8')).toBe('BB');

    fake.downloads.length = 0;
    files.documents['org1/corpus1/a.pdf'] = { body: 'AAAAA', updatedAt: '2026-12-22T00:00:00Z' };
    const second = await backupStorage(fake.admin, root, new Date(NOW + DAY));
    expect(second.downloaded).toBe(1);
    expect(fake.downloads).toEqual(['documents/org1/corpus1/a.pdf']);
  });

  it('keeps a file deleted in Supabase for 30 days, then removes it from the copy', async () => {
    const files: Record<string, Record<string, { body: string; updatedAt: string }>> = {
      documents: { 'org1/gone.pdf': { body: 'X', updatedAt: '2026-12-01T00:00:00Z' } },
    };
    const fake = fakeStorage(files);
    await backupStorage(fake.admin, root, new Date(NOW));
    delete files.documents['org1/gone.pdf'];
    const local = path.join(root, 'files/documents/org1/gone.pdf');

    expect((await backupStorage(fake.admin, root, new Date(NOW + DAY))).markedDeleted).toBe(1);
    expect(existsSync(local)).toBe(true);
    expect((await backupStorage(fake.admin, root, new Date(NOW + 20 * DAY))).purged).toBe(0);
    expect(existsSync(local)).toBe(true);
    expect((await backupStorage(fake.admin, root, new Date(NOW + 32 * DAY))).purged).toBe(1);
    expect(existsSync(local)).toBe(false);
  });

  it('stops without marking anything deleted when a listing fails', async () => {
    const files = { documents: { 'org1/a.pdf': { body: 'A', updatedAt: '2026-12-01T00:00:00Z' } } };
    await backupStorage(fakeStorage(files).admin, root, new Date(NOW));
    await expect(backupStorage(fakeStorage(files, { failList: true }).admin, root, new Date(NOW + DAY))).rejects.toMatchObject({
      reason: 'storage_list_failed',
    });
    const index = JSON.parse(await readFile(path.join(root, 'index.json'), 'utf-8'));
    expect(index.objects['documents/org1/a.pdf'].deletedAt).toBeUndefined();
  });
});

describe('restoreStorage', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'backup-restore-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('creates missing buckets and uploads only missing files, never deleted ones', async () => {
    await mkdir(path.join(root, 'files/documents/org1'), { recursive: true });
    await writeFile(path.join(root, 'files/documents/org1/a.pdf'), 'AAAA');
    await writeFile(path.join(root, 'files/documents/org1/b.pdf'), 'BB');
    await writeFile(path.join(root, 'files/documents/org1/gone.pdf'), 'G');
    await writeFile(
      path.join(root, 'index.json'),
      JSON.stringify({
        version: 1,
        buckets: { documents: { public: false, fileSizeLimit: null, allowedMimeTypes: null } },
        objects: {
          'documents/org1/a.pdf': entry(4),
          'documents/org1/b.pdf': entry(2),
          'documents/org1/gone.pdf': entry(1, '2026-12-01T00:00:00Z', '2026-12-20T00:00:00Z'),
        },
      })
    );
    const target = fakeStorage({});
    const first = await restoreStorage(target.admin, root, { overwrite: false });
    expect(target.created).toEqual(['documents']);
    expect(first).toEqual({ buckets: 1, uploaded: 2, skipped: 0, failed: 0 });
    expect(target.uploads.sort()).toEqual(['documents/org1/a.pdf', 'documents/org1/b.pdf']);

    const again = await restoreStorage(target.admin, root, { overwrite: false });
    expect(again).toEqual({ buckets: 1, uploaded: 0, skipped: 2, failed: 0 });
  });
});
