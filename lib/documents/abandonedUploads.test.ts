// Tests pour lib/documents/abandonedUploads.ts : purge des envois directs MCP jamais terminés.

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/documents/deleteDocuments', () => ({
  deleteDocuments: vi.fn(async (_s: unknown, docs: { id: string }[]) => ({
    deleted: docs.filter((d) => d.id !== 'bad').map((d) => d.id),
    failed: docs.filter((d) => d.id === 'bad').map((d) => d.id),
  })),
}));

const { purgeAbandonedUploads } = await import('./abandonedUploads');
const { deleteDocuments } = await import('@/lib/documents/deleteDocuments');

function fakeAdmin(rows: unknown[] | null, error: { message: string } | null = null) {
  const calls: [string, ...unknown[]][] = [];
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'not', 'lt', 'order']) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return query;
    };
  }
  query.limit = async (n: number) => {
    calls.push(['limit', n]);
    return { data: rows, error };
  };
  return { admin: { from: (table: string) => (calls.push(['from', table]), query) } as never, calls };
}

describe('purgeAbandonedUploads', () => {
  const now = new Date('2026-12-22T12:00:00Z');

  it('only selects pending MCP uploads without content hash older than 2 days', async () => {
    const { admin, calls } = fakeAdmin([]);
    expect(await purgeAbandonedUploads(admin, now)).toEqual({ removed: 0, failed: 0 });
    expect(calls).toContainEqual(['from', 'documents']);
    expect(calls).toContainEqual(['eq', 'source_provider', 'mcp']);
    expect(calls).toContainEqual(['eq', 'status', 'pending']);
    expect(calls).toContainEqual(['is', 'content_hash', null]);
    expect(calls).toContainEqual(['not', 'storage_path', 'is', null]);
    expect(calls).toContainEqual(['lt', 'uploaded_at', '2026-12-20T12:00:00.000Z']);
    expect(deleteDocuments).not.toHaveBeenCalled();
  });

  it('deletes the abandoned uploads and counts failures', async () => {
    const rows = [
      { id: 'd1', storage_path: 'o1/c1/a.pdf', chatbot_id: 'c1' },
      { id: 'bad', storage_path: 'o1/c1/b.pdf', chatbot_id: 'c1' },
    ];
    const { admin } = fakeAdmin(rows);
    expect(await purgeAbandonedUploads(admin, now)).toEqual({ removed: 1, failed: 1 });
    expect(deleteDocuments).toHaveBeenCalledWith(admin, rows);
  });

  it('throws when the read fails so the cron step reports it', async () => {
    const { admin } = fakeAdmin(null, { message: 'boom' });
    await expect(purgeAbandonedUploads(admin, now)).rejects.toThrow('boom');
  });
});
