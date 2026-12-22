import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/rag/elasticsearch', () => ({ listIndexedChatbotIds: vi.fn(), deleteChatbotChunks: vi.fn(async () => {}) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { orphanIds, sweepOrphans } = await import('./orphanSweep');
const { listIndexedChatbotIds, deleteChatbotChunks } = await import('@/lib/rag/elasticsearch');

const ORG = '11111111-1111-4111-8111-111111111111';
const KEPT = '22222222-2222-4222-8222-222222222222';
const GONE = '33333333-3333-4333-8333-333333333333';

// Stockage simulé : dossiers (id null) et fichiers (id renseigné).
const TREE: Record<string, { name: string; id: string | null }[]> = {
  '': [{ name: ORG, id: null }],
  [ORG]: [{ name: KEPT, id: null }, { name: GONE, id: null }, { name: 'imports', id: null }],
  [`${ORG}/${GONE}`]: [{ name: 'a.pdf', id: 'f1' }, { name: 'imports', id: null }],
  [`${ORG}/${GONE}/imports`]: [{ name: 'j1.csv', id: 'f2' }],
};

function admin(chatbots: { id: string }[] | null) {
  const removed: string[][] = [];
  const client = {
    from: () => ({ select: () => ({ range: async () => (chatbots ? { data: chatbots, error: null } : { data: null, error: { message: 'down' } }) }) }),
    storage: {
      from: () => ({
        list: async (prefix: string) => ({ data: TREE[prefix] ?? [], error: null }),
        remove: async (paths: string[]) => (removed.push(paths), { error: null }),
      }),
    },
  } as never;
  return { client, removed };
}

beforeEach(() => {
  vi.mocked(listIndexedChatbotIds).mockReset().mockResolvedValue([KEPT, GONE]);
  vi.mocked(deleteChatbotChunks).mockClear();
});

describe('orphanIds', () => {
  it('keeps only corpus identifiers missing from the database', () => {
    expect(orphanIds([KEPT, GONE, GONE, 'imports'], new Set([KEPT]))).toEqual([GONE]);
  });
});

describe('sweepOrphans', () => {
  it('removes the stored files and index chunks of a deleted corpus only, subfolders included', async () => {
    const { client, removed } = admin([{ id: KEPT }]);
    expect(await sweepOrphans(client)).toEqual({ storageFiles: 2, indexedCorpora: 1 });
    expect(removed).toEqual([[`${ORG}/${GONE}/a.pdf`, `${ORG}/${GONE}/imports/j1.csv`]]);
    expect(deleteChatbotChunks).toHaveBeenCalledTimes(1);
    expect(deleteChatbotChunks).toHaveBeenCalledWith(GONE);
  });

  it('removes nothing when the corpus list cannot be read or comes back empty', async () => {
    for (const chatbots of [null, []]) {
      const { client, removed } = admin(chatbots);
      expect(await sweepOrphans(client)).toMatchObject({ storageFiles: 0, indexedCorpora: 0, skipped: 'corpus' });
      expect(removed).toEqual([]);
    }
    expect(deleteChatbotChunks).not.toHaveBeenCalled();
  });

  it('still cleans the stored files when the index does not answer', async () => {
    vi.mocked(listIndexedChatbotIds).mockRejectedValueOnce(new Error('es down'));
    const { client } = admin([{ id: KEPT }]);
    expect(await sweepOrphans(client)).toEqual({ storageFiles: 2, indexedCorpora: 0 });
  });
});
