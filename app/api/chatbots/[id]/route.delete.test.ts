// Tests pour app/api/chatbots/[id]/route.ts (DELETE) : rien du corpus ne reste derrière lui.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const removed: string[][] = [];
const deleted: string[] = [];
let role = 'owner';
const ROWS: Record<string, Record<string, unknown>[]> = {
  documents: [{ storage_path: 'o1/c1/a.pdf' }, { storage_path: null }],
  document_trash: [{ document: { storage_path: 'o1/c1/b.docx' } }],
  // Fichiers de catalogue importés : restaient dans le stockage avant le 2026-12-22.
  import_jobs: [{ storage_path: 'o1/c1/imports/j1-catalogue.csv' }, { storage_path: 'o1/c1/imports/j2-flux.xml' }],
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          removed.push(paths);
          return { error: null };
        },
      }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === 'chatbots'
            ? { single: async () => ({ data: { id: 'c1', organization_id: 'o1', name: 'Test', logo_path: null } }) }
            : {
                eq: () => ({ maybeSingle: async () => ({ data: { role } }) }),
                order: () => ({
                  range: async (from: number, to: number) => ({ data: (ROWS[table] ?? []).slice(from, to + 1), error: null }),
                }),
              },
      }),
      delete: () => ({
        eq: async (_col: string, id: string) => {
          deleted.push(`${table}:${id}`);
          return { error: null };
        },
      }),
    }),
  }),
}));
vi.mock('@/lib/rag/elasticsearch', () => ({ deleteChatbotChunks: vi.fn(async () => {}) }));
vi.mock('@/lib/chat/conversationFiles', () => ({ removeConversationFiles: vi.fn(async () => {}) }));
vi.mock('@/lib/chat/chatbotLogo', () => ({ removeChatbotLogos: vi.fn(async () => {}) }));
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({}) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { DELETE } = await import('./route');
const { deleteChatbotChunks } = await import('@/lib/rag/elasticsearch');
const { removeConversationFiles } = await import('@/lib/chat/conversationFiles');

describe('DELETE /api/chatbots/[id]', () => {
  beforeEach(() => {
    removed.length = 0;
    deleted.length = 0;
    role = 'owner';
  });

  it('erases nothing for a plain member, whose request used to empty the index before being refused', async () => {
    role = 'member';
    vi.mocked(deleteChatbotChunks).mockClear();
    const res = await DELETE(new Request('http://localhost/api/chatbots/c1', { method: 'DELETE' }), { params: Promise.resolve({ id: 'c1' }) });
    expect(res.status).toBe(403);
    expect(deleteChatbotChunks).not.toHaveBeenCalled();
    expect(removed).toEqual([]);
    expect(deleted).toEqual([]);
  });

  it('removes the index chunks, every stored file (originals, trash, catalogue imports), visitor files, then the corpus', async () => {
    const res = await DELETE(new Request('http://localhost/api/chatbots/c1', { method: 'DELETE' }), { params: Promise.resolve({ id: 'c1' }) });
    expect(res.status).toBe(200);
    expect(deleteChatbotChunks).toHaveBeenCalledWith('c1');
    expect(removed).toEqual([['o1/c1/a.pdf', 'o1/c1/b.docx', 'o1/c1/imports/j1-catalogue.csv', 'o1/c1/imports/j2-flux.xml']]);
    expect(removeConversationFiles).toHaveBeenCalledWith(expect.anything(), { chatbotIds: ['c1'] });
    expect(deleted).toEqual(['chatbots:c1']);
  });

  // Supabase coupe une lecture à 1 000 lignes et le Storage refuse plus de 1 000 chemins par appel.
  it('reads every page of a large corpus and removes its files in batches of 1,000', async () => {
    const saved = ROWS.documents;
    ROWS.documents = Array.from({ length: 2500 }, (_, i) => ({ storage_path: `o1/c1/${i}.pdf` }));
    try {
      const res = await DELETE(new Request('http://localhost/api/chatbots/c1', { method: 'DELETE' }), { params: Promise.resolve({ id: 'c1' }) });
      expect(res.status).toBe(200);
      expect(removed.map((batch) => batch.length)).toEqual([1000, 1000, 503]);
      expect(new Set(removed.flat()).size).toBe(2503);
    } finally {
      ROWS.documents = saved;
    }
  });
});
