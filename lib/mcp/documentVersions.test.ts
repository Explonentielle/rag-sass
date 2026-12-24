import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/rag/ingest', () => ({ reindexDocumentFromText: vi.fn(async () => ({ status: 'indexed' })) }));
vi.mock('@/lib/rag/originals', () => ({ storeOriginal: vi.fn(async () => 'org1/c1/neuf.md') }));

const { keepDocumentVersion, purgeDocumentVersions, restoreDocumentVersion } = await import('./documentVersions');
const { reindexDocumentFromText } = await import('@/lib/rag/ingest');
const { storeOriginal } = await import('@/lib/rag/originals');

const corpus = { organizationId: 'org1', chatbotId: 'c1' };
const version = (path = 'org1/c1/versions/v1.md') => ({ kind: 'document' as const, documentId: 'd1', filename: 'Note.md', path });

// Client simulé : tables filtrées par eq et in, fichiers en mémoire.
function fakeAdmin(tables: Record<string, Record<string, unknown>[]>, files: Record<string, string>, copyError: string | null = null) {
  const updates: { table: string; row: Record<string, unknown>; ids: unknown }[] = [];
  const removed: string[] = [];
  const admin = {
    storage: {
      from: () => ({
        copy: async (from: string, to: string) => {
          if (copyError) return { error: { message: copyError } };
          files[to] = files[from];
          return { error: null };
        },
        download: async (path: string) => (files[path] === undefined ? { data: null } : { data: new Blob([files[path]]) }),
        remove: async (paths: string[]) => (removed.push(...paths), { data: paths.map((name) => ({ name })), error: null }),
      }),
    },
    from: (table: string) => {
      let rows = [...(tables[table] ?? [])];
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        not: () => q,
        gt: () => q,
        eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] === v)), q),
        in: (col: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[col]))), q),
        maybeSingle: async () => ({ data: rows[0] ?? null }),
        then: (ok: (v: unknown) => unknown) => ok({ data: rows, error: null }),
        update: (row: Record<string, unknown>) => {
          const done = async (_col: string, ids: unknown) => (updates.push({ table, row, ids }), { error: null });
          return { eq: done, in: done };
        },
      };
      return q;
    },
  } as never;
  return { admin, updates, removed };
}

beforeEach(() => vi.clearAllMocks());

describe('keepDocumentVersion', () => {
  it('copies the current original inside the versions folder of the corpus', async () => {
    const files: Record<string, string> = { 'org1/c1/note.md': '# Note' };
    const kept = await keepDocumentVersion(fakeAdmin({}, files).admin, { id: 'd1', filename: 'Note.md', storage_path: 'org1/c1/note.md' }, corpus);
    expect(kept).toMatchObject({ kind: 'document', documentId: 'd1', filename: 'Note.md' });
    expect(kept?.path).toMatch(/^org1\/c1\/versions\/.+\.md$/);
    expect(files[kept!.path]).toBe('# Note');
  });

  it('never blocks the update when the copy fails or there is no original', async () => {
    const doc = { id: 'd1', filename: 'Note.md', storage_path: 'org1/c1/note.md' };
    expect(await keepDocumentVersion(fakeAdmin({}, {}, 'plein').admin, doc, corpus)).toBeNull();
    expect(await keepDocumentVersion(fakeAdmin({}, {}).admin, { ...doc, storage_path: null }, corpus)).toBeNull();
  });
});

describe('restoreDocumentVersion', () => {
  const documents = [{ id: 'd1', chatbot_id: 'c1', status: 'indexed', storage_path: 'org1/c1/actuel.md' }];

  it('puts the old text and title back, then reindexes', async () => {
    const { admin, updates } = fakeAdmin({ documents }, { 'org1/c1/versions/v1.md': '# Note\n\nAncien texte.' });
    const result = await restoreDocumentVersion(admin, version(), corpus);
    expect(result).toMatchObject({ ok: true, filename: 'Note.md' });
    expect(updates[0]).toMatchObject({ table: 'documents', row: { filename: 'Note.md', status: 'pending' }, ids: 'd1' });
    expect(storeOriginal).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ body: '# Note\n\nAncien texte.', previousPath: 'org1/c1/actuel.md' }));
    if (result.ok) await result.reindex();
    expect(reindexDocumentFromText).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ documentId: 'd1', text: expect.stringContaining('Ancien texte.') }));
  });

  it('refuses a file outside the versions of the corpus, a missing document and a document being read', async () => {
    const files = { 'org2/x1/secret.md': 'Secret', 'org1/c1/versions/v1.md': 'ok' };
    const { admin, updates } = fakeAdmin({ documents }, files);
    expect(await restoreDocumentVersion(admin, version('org2/x1/secret.md'), corpus)).toMatchObject({ ok: false, status: 410 });
    expect(await restoreDocumentVersion(fakeAdmin({ documents: [] }, files).admin, version(), corpus)).toMatchObject({ ok: false, status: 404 });
    const reading = [{ ...documents[0], status: 'processing' }];
    expect(await restoreDocumentVersion(fakeAdmin({ documents: reading }, files).admin, version(), corpus)).toMatchObject({ ok: false, status: 409 });
    expect(updates).toHaveLength(0);
  });
});

describe('purgeDocumentVersions', () => {
  it('removes old versions and those of deleted documents, keeps the others', async () => {
    const write = (id: string, documentId: string, created_at: string) => ({
      id, tool: 'update_document', created_at, previous: { kind: 'document', documentId, filename: 'a.md', path: `org1/c1/versions/${id}.md` },
    });
    const { admin, updates, removed } = fakeAdmin(
      {
        mcp_writes: [write('w1', 'd1', '2026-12-20T00:00:00Z'), write('w2', 'd1', '2026-08-01T00:00:00Z'), write('w3', 'efface', '2026-12-20T00:00:00Z'), write('w4', 'corbeille', '2026-12-20T00:00:00Z')],
        documents: [{ id: 'd1' }],
        document_trash: [{ id: 'corbeille' }],
      },
      {}
    );
    expect(await purgeDocumentVersions(admin, '2026-09-25T00:00:00Z')).toEqual({ removed: 2 });
    expect(removed).toEqual(['org1/c1/versions/w2.md', 'org1/c1/versions/w3.md']);
    expect(updates).toEqual([{ table: 'mcp_writes', row: { previous: null }, ids: ['w2', 'w3'] }]);
  });
});
