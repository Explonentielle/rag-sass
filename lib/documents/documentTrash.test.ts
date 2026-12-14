// Tests pour lib/documents/documentTrash.ts : corbeille des documents (roadmap V2 P6.7).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

vi.mock('@/lib/rag/elasticsearch', () => ({ deleteDocumentChunks: vi.fn(async () => {}) }));
vi.mock('@/lib/rag/ingest', () => ({
  processDocument: vi.fn(async () => ({ status: 'indexed' })),
  processUrlDocument: vi.fn(async () => ({ status: 'indexed' })),
}));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));

const { trashDocument, restoreDocument } = await import('./documentTrash');
const { deleteDocumentChunks } = await import('@/lib/rag/elasticsearch');
const { processDocument } = await import('@/lib/rag/ingest');

const doc = {
  id: 'd1',
  chatbot_id: 'c1',
  filename: 'tarifs.pdf',
  file_type: 'pdf',
  storage_path: 'o1/c1/x-tarifs.pdf',
  source_url: null,
  status: 'indexed',
  chunk_count: 4,
};

// Faux client : enregistre chaque écriture, lit les tables en mémoire.
function fakeClient(tables: Record<string, Record<string, unknown>[]>, failDeleteOn?: string) {
  const calls: string[] = [];
  const client = {
    from(table: string) {
      const rows = () => tables[table] ?? [];
      return {
        select: () => ({
          eq: (_c: string, v: string) => ({ single: async () => ({ data: rows().find((r) => r.id === v) ?? null, error: null }) }),
        }),
        upsert: async (row: Record<string, unknown>) => {
          calls.push(`upsert ${table}`);
          tables[table] = [...rows().filter((r) => r.id !== row.id), row];
          return { error: null };
        },
        insert: async (row: Record<string, unknown>) => {
          calls.push(`insert ${table}`);
          tables[table] = [...rows(), row];
          return { error: null };
        },
        delete: () => ({
          eq: async (_c: string, v: string) => {
            calls.push(`delete ${table}`);
            if (failDeleteOn === table) return { error: { message: 'échec' } };
            tables[table] = rows().filter((r) => r.id !== v);
            return { error: null };
          },
        }),
      };
    },
    storage: { from: () => ({ remove: async () => ({ error: null }) }) },
  };
  return { client: client as unknown as SupabaseClient<Database>, calls, tables };
}

describe('trashDocument', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps the row in the trash before removing it from the corpus, original left in place', async () => {
    const { client, calls, tables } = fakeClient({ documents: [{ ...doc }] });
    expect(await trashDocument(client, 'd1', 'u1')).toEqual({ ok: true });
    expect(calls).toEqual(['upsert document_trash', 'delete documents']);
    expect(tables.documents).toEqual([]);
    expect(tables.document_trash).toEqual([{ id: 'd1', chatbot_id: 'c1', document: doc, deleted_by: 'u1' }]);
    expect(deleteDocumentChunks).toHaveBeenCalledWith('d1');
  });

  it('takes the document out of the trash again when it cannot be removed from the corpus', async () => {
    const { client, tables } = fakeClient({ documents: [{ ...doc }] }, 'documents');
    const result = await trashDocument(client, 'd1', 'u1');
    expect(result.ok).toBe(false);
    expect(tables.document_trash).toEqual([]);
  });
});

describe('restoreDocument', () => {
  beforeEach(() => vi.clearAllMocks());

  it('recreates the document with its id and reindexes it from its original', async () => {
    const { client, tables } = fakeClient({
      document_trash: [{ id: 'd1', chatbot_id: 'c1', document: doc }],
      chatbots: [{ id: 'c1', organization_id: 'o1', use_ai_indexing: false }],
    });
    const restored = await restoreDocument(client, 'd1');
    if (!restored.ok) throw new Error(restored.error);
    expect(tables.documents).toEqual([{ ...doc, status: 'pending', error_message: null, chunk_count: null, indexed_at: null }]);
    expect(tables.document_trash).toEqual([]);

    await restored.reindex();
    expect(processDocument).toHaveBeenCalledWith(client, expect.objectContaining({ documentId: 'd1', storagePath: doc.storage_path, fileType: 'pdf' }));
  });

  it('refuses a file whose original was not kept', async () => {
    const { client } = fakeClient({
      document_trash: [{ id: 'd1', chatbot_id: 'c1', document: { ...doc, storage_path: null } }],
    });
    expect((await restoreDocument(client, 'd1')).ok).toBe(false);
  });
});
