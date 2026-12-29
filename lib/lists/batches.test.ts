import { describe, expect, it, vi } from 'vitest';
import { BULK_BATCH_MAX, parseBulkIds, runInBatches } from './batches';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

describe('runInBatches', () => {
  it('découpe 1 000 lignes en lots de 200 et annonce l’avancement', async () => {
    const send = vi.fn(async (batch: string[]) => ({ ok: true, count: batch.length }));
    const progress: number[] = [];
    const result = await runInBatches(ids(1000), send, { onProgress: (done) => progress.push(done) });
    expect(send.mock.calls.map(([b]) => b.length)).toEqual([200, 200, 200, 200, 200]);
    expect(progress).toEqual([200, 400, 600, 800, 1000]);
    expect(result).toMatchObject({ count: 1000, failed: 0, error: null });
    expect(new Set(result.doneIds).size).toBe(1000);
  });

  it('s’arrête au premier lot refusé et ne compte que ce qui est fait', async () => {
    const send = vi.fn(async (batch: string[]) => (batch.includes('id-200') ? { ok: false, error: 'Refusé.' } : { ok: true, count: batch.length }));
    const result = await runInBatches(ids(500), send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ count: 200, error: 'Refusé.' });
    expect(result.doneIds).toHaveLength(200);
  });

  it('rend une erreur lisible quand le réseau coupe, et compte les échecs partiels', async () => {
    expect(await runInBatches(ids(3), async () => Promise.reject(new Error('réseau')))).toMatchObject({ count: 0, error: 'Impossible de contacter le serveur.' });
    expect(await runInBatches(ids(3), async () => ({ ok: true, failed: 1 }))).toMatchObject({ count: 2, failed: 1 });
  });
});

describe('parseBulkIds', () => {
  const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  it('accepte 200 identifiants uniques, refuse le reste', () => {
    expect(parseBulkIds([uuid(1), uuid(1)])).toEqual({ ids: [uuid(1)] });
    expect(parseBulkIds(Array.from({ length: BULK_BATCH_MAX + 1 }, (_, i) => uuid(i)))).toHaveProperty('error');
    for (const bad of [null, [], ['x'], [1], 'id']) expect(parseBulkIds(bad)).toHaveProperty('error');
  });
});
