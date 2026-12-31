// Tests pour lib/retentionPurge.ts — la purge Storage-aware qui a remplacé
// l'ancien job pg_cron SQL-only (migration 0018, docs/roadmap.md item 48).

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const removeConversationFilesMock = vi.fn();
vi.mock('@/lib/chat/conversationFiles', () => ({
  removeConversationFiles: (...args: unknown[]) => removeConversationFilesMock(...args),
}));

const { purgeExpiredConversations, purgeOldLeadCards, purgeOldUsage } = await import('./retentionPurge');

// Fausse chaîne Supabase : `.from('conversations').select('id').lt(...)`
// pour trouver les conversations expirées, puis `.delete().in('id', ...)`
// pour les supprimer — les deux appellent `.from('conversations')`, donc
// l'objet renvoyé doit offrir les deux chemins.
function fakeSupabase(selectResult: { data: unknown; error: unknown }, deleteError: unknown = null) {
  const deleteCalls: string[][] = [];
  const client = {
    from: () => ({
      select: () => ({ or: () => ({ limit: async () => selectResult }) }),
      update: () => ({ in: () => ({ in: async () => ({ error: null }) }) }),
      delete: () => ({
        in: async (_col: string, ids: string[]) => {
          deleteCalls.push(ids);
          return { error: deleteError };
        },
      }),
    }),
  };
  return { client: client as any, deleteCalls };
}

beforeEach(() => {
  removeConversationFilesMock.mockReset();
});

describe('purgeExpiredConversations', () => {
  it('does nothing and skips Storage cleanup when nothing is expired', async () => {
    const { client, deleteCalls } = fakeSupabase({ data: [], error: null });

    const result = await purgeExpiredConversations(client);

    expect(result).toEqual({ purged: 0 });
    expect(removeConversationFilesMock).not.toHaveBeenCalled();
    expect(deleteCalls).toHaveLength(0);
  });

  it('cleans Storage BEFORE deleting the conversations, for all expired ids', async () => {
    removeConversationFilesMock.mockResolvedValueOnce(undefined);
    const { client, deleteCalls } = fakeSupabase({
      data: [{ id: 'conv-1' }, { id: 'conv-2' }],
      error: null,
    });

    const callOrder: string[] = [];
    removeConversationFilesMock.mockImplementationOnce(async () => {
      callOrder.push('remove-files');
    });

    const result = await purgeExpiredConversations(client);

    expect(result).toEqual({ purged: 2 });
    expect(removeConversationFilesMock).toHaveBeenCalledWith(client, {
      conversationIds: ['conv-1', 'conv-2'],
    });
    expect(deleteCalls[0]).toEqual(['conv-1', 'conv-2']);
  });

  it('throws if the expired-conversations query fails, without touching Storage', async () => {
    const { client } = fakeSupabase({ data: null, error: { message: 'boom' } });

    await expect(purgeExpiredConversations(client)).rejects.toThrow('Échec de la requête de purge');
    expect(removeConversationFilesMock).not.toHaveBeenCalled();
  });

  it('throws if the delete fails (Storage was already cleaned up by then)', async () => {
    removeConversationFilesMock.mockResolvedValueOnce(undefined);
    const { client } = fakeSupabase({ data: [{ id: 'conv-1' }], error: null }, { message: 'db down' });

    await expect(purgeExpiredConversations(client)).rejects.toThrow('Échec de la suppression');
    expect(removeConversationFilesMock).toHaveBeenCalledTimes(1);
  });
});

describe('trash purge (roadmap V2 P6.7)', () => {
  it('also purges the conversations in the trash for 30 days', async () => {
    let filter = '';
    const client = {
      from: () => ({
        select: () => ({ or: (f: string) => ({ limit: async () => ((filter = f), { data: [], error: null }) }) }),
      }),
    };
    await purgeExpiredConversations(client as never);
    expect(filter).toMatch(/^updated_at\.lt\..+,deleted_at\.lt\..+$/);
  });
});

describe('followed leads (roadmap V2 P6.38)', () => {
  const rows = [{ id: 'conv-1', deleted_at: null }, { id: 'conv-2', deleted_at: '2026-01-01T00:00:00Z' }];
  function client(keepError: { code: string; message: string } | null) {
    const calls: unknown[][] = [];
    const db = {
      from: (table: string) => ({
        select: () => ({ or: () => ({ limit: async () => ({ data: rows, error: null }) }) }),
        update: (values: unknown) => ({ in: (_c: string, ids: string[]) => ({ in: async (_s: string, statuses: string[]) => (calls.push(['keep', table, values, ids, statuses]), { error: keepError }) }) }),
        delete: () => ({ in: async (_c: string, ids: string[]) => (calls.push(['delete', table, ids]), { error: null }) }),
      }),
    };
    return { db: db as never, calls };
  }

  it('detaches the followed leads before deleting, not those a member put in the trash', async () => {
    const { db, calls } = client(null);
    await purgeExpiredConversations(db);
    expect(calls).toEqual([
      ['keep', 'leads', { conversation_id: null }, ['conv-1'], ['contacte', 'client']],
      ['delete', 'conversations', ['conv-1', 'conv-2']],
    ]);
  });

  it('deletes nothing when the leads could not be kept, but goes on without the migration', async () => {
    const down = client({ code: '08006', message: 'down' });
    await expect(purgeExpiredConversations(down.db)).rejects.toThrow('fiches');
    expect(down.calls.some((c) => c[0] === 'delete')).toBe(false);
    expect(await purgeExpiredConversations(client({ code: 'PGRST204', message: 'status' }).db)).toEqual({ purged: 2 });
  });

  it('erases a kept card three years after its last change', async () => {
    const calls: unknown[] = [];
    const db = { from: () => ({ delete: () => ({ is: (...a: unknown[]) => (calls.push(a), { lt: async (...b: unknown[]) => (calls.push(b), { error: null }) }) }) }) };
    await purgeOldLeadCards(db as never, new Date('2029-12-31T00:00:00Z'));
    expect(calls).toEqual([['conversation_id', null], ['card_updated_at', '2026-12-31T00:00:00.000Z']]);
  });
});

describe('purgeOldUsage', () => {
  const client = (result: unknown, calls: unknown[][]) =>
    ({ from: (table: string) => ({ delete: () => ({ lt: async (col: string, v: string) => (calls.push([table, col, v]), result) }) }) }) as any;

  it('keeps 13 full months of usage', async () => {
    const calls: unknown[][] = [];
    expect(await purgeOldUsage(client({ count: 4, error: null }, calls), new Date('2028-01-31T10:00:00Z'))).toEqual({ purged: 4 });
    expect(calls).toEqual([['usage_events', 'created_at', '2026-12-01T00:00:00.000Z']]);
  });

  it('reports a failure to the daily job', async () => {
    await expect(purgeOldUsage(client({ count: null, error: { message: 'down' } }, []))).rejects.toThrow('down');
  });
});
