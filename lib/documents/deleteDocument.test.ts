// Tests pour lib/documents/deleteDocument.ts : suppression partagée par l'application et le serveur MCP (item 104).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/rag/elasticsearch', () => ({ deleteDocumentChunks: vi.fn(async () => {}) }));
vi.mock('@/lib/logger', () => ({ logError: vi.fn(), logInfo: vi.fn() }));

const { deleteDocument } = await import('./deleteDocument');
const { deleteDocumentChunks } = await import('@/lib/rag/elasticsearch');

function fakeSupabase(deleteError: { message: string } | null = null) {
  const removed: string[][] = [];
  const deleted: unknown[] = [];
  const client = {
    storage: { from: () => ({ remove: async (paths: string[]) => (removed.push(paths), { error: null }) }) },
    from: () => ({ delete: () => ({ eq: async (_c: string, id: unknown) => (deleted.push(id), { error: deleteError }) }) }),
  };
  return { client: client as never, removed, deleted };
}

describe('deleteDocument', () => {
  const doc = { id: 'd1', storage_path: 'org1/c1/a.pdf', chatbot_id: 'c1' };

  it('removes the segments, the original and the row', async () => {
    const { client, removed, deleted } = fakeSupabase();
    expect(await deleteDocument(client, doc)).toEqual({ ok: true });
    expect(deleteDocumentChunks).toHaveBeenCalledWith('d1');
    expect(removed).toEqual([['org1/c1/a.pdf']]);
    expect(deleted).toEqual(['d1']);
  });

  it('still deletes the row when Elasticsearch fails, and skips Storage without an original', async () => {
    vi.mocked(deleteDocumentChunks).mockRejectedValueOnce(new Error('es down'));
    const { client, removed, deleted } = fakeSupabase();
    expect(await deleteDocument(client, { ...doc, storage_path: null })).toEqual({ ok: true });
    expect(removed).toEqual([]);
    expect(deleted).toEqual(['d1']);
  });

  it('returns the database error when the row cannot be deleted', async () => {
    const { client } = fakeSupabase({ message: 'refusé' });
    const res = await deleteDocument(client, doc);
    expect(res).toMatchObject({ ok: false, error: { message: 'refusé' } });
  });
});
