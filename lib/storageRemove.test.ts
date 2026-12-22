import { describe, expect, it, vi } from 'vitest';
import { removeStorageFiles, STORAGE_REMOVE_LIMIT } from './storageRemove';

function fakeClient(failOnCall?: number) {
  const calls: string[][] = [];
  const remove = vi.fn(async (paths: string[]) => {
    calls.push(paths);
    return calls.length === failOnCall ? { data: null, error: { message: 'refusé' } } : { data: [], error: null };
  });
  const client = { storage: { from: vi.fn(() => ({ remove })) } };
  return { client: client as unknown as Parameters<typeof removeStorageFiles>[0], calls };
}

const paths = (n: number) => Array.from({ length: n }, (_, i) => `org/corpus/${i}.pdf`);

describe('removeStorageFiles', () => {
  it('sends nothing when there is no path', async () => {
    const { client, calls } = fakeClient();
    expect(await removeStorageFiles(client, 'documents', [])).toEqual({ failed: 0, error: null });
    expect(calls).toHaveLength(0);
  });

  it('splits more than 1,000 paths into batches the Storage accepts', async () => {
    const { client, calls } = fakeClient();
    const result = await removeStorageFiles(client, 'documents', paths(2 * STORAGE_REMOVE_LIMIT + 5));
    expect(calls.map((c) => c.length)).toEqual([1000, 1000, 5]);
    expect(calls.flat()).toEqual(paths(2005));
    expect(result).toEqual({ failed: 0, error: null });
  });

  it('keeps going after a failed batch and reports how many files were not removed', async () => {
    const { client, calls } = fakeClient(1);
    const result = await removeStorageFiles(client, 'documents', paths(1500));
    expect(calls).toHaveLength(2);
    expect(result).toEqual({ failed: 1000, error: 'refusé' });
  });
});
