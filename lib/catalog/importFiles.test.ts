import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
const { purgeImportFiles, removeImportFile } = await import('./importFiles');

function admin(jobs: Record<string, unknown>[], removeError: string | null = null) {
  const removed: string[][] = [];
  const updates: { row: Record<string, unknown>; ids: string[] }[] = [];
  const read = { is: () => read, neq: () => read, or: () => read, order: () => read, limit: async () => ({ data: jobs, error: null }) };
  const client = {
    from: () => ({
      select: () => read,
      update: (row: Record<string, unknown>) => ({ in: async (_c: string, ids: string[]) => (updates.push({ row, ids }), { error: null }) }),
    }),
    storage: { from: () => ({ remove: async (paths: string[]) => (removed.push(paths), { error: removeError ? { message: removeError } : null }) }) },
  } as never;
  return { client, removed, updates };
}

describe('purgeImportFiles', () => {
  it('removes the files of finished imports, and closes abandoned ones first', async () => {
    const { client, removed, updates } = admin([
      { id: 'j1', status: 'done', storage_path: 'o1/c1/imports/a.csv' },
      { id: 'j2', status: 'awaiting_upload', storage_path: 'o1/c1/imports/b.csv' },
    ]);
    expect(await purgeImportFiles(client, new Date('2026-12-22T03:00:00Z'))).toEqual({ removed: 2, abandoned: 1 });
    expect(updates[0]).toMatchObject({ row: { status: 'cancelled' }, ids: ['j2'] });
    expect(removed).toEqual([['o1/c1/imports/a.csv', 'o1/c1/imports/b.csv']]);
    expect(updates[1]).toEqual({ row: { file_removed_at: '2026-12-22T03:00:00.000Z' }, ids: ['j1', 'j2'] });
  });

  it('keeps the marker unset when the Storage refuses, to retry the next night', async () => {
    const { client, updates } = admin([{ id: 'j1', status: 'error', storage_path: 'o1/c1/imports/a.csv' }], 'down');
    expect(await purgeImportFiles(client)).toEqual({ removed: 0, abandoned: 0 });
    expect(updates).toEqual([]);
  });
});

describe('removeImportFile', () => {
  it('removes the file once, and says nothing was removed for a job without file', async () => {
    const { client, removed } = admin([]);
    expect(await removeImportFile(client, { id: 'j1', storage_path: 'o1/c1/imports/a.csv', file_removed_at: null })).toBe(true);
    expect(await removeImportFile(client, { id: 'j2', storage_path: '', file_removed_at: null })).toBe(false);
    expect(await removeImportFile(client, { id: 'j3', storage_path: 'x', file_removed_at: '2026-12-22' })).toBe(false);
    expect(removed).toEqual([['o1/c1/imports/a.csv']]);
  });
});
