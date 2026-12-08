// Tests pour lib/documents/deleteDocuments.ts : suppression de plusieurs documents sélectionnés.

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/documents/deleteDocument', () => ({
  deleteDocument: vi.fn(async (_s: unknown, doc: { id: string }) =>
    doc.id === 'bad' ? { ok: false, error: { message: 'refusé' } } : { ok: true }
  ),
}));

const { deleteDocuments, parseDocumentIds, BULK_DELETE_MAX } = await import('./deleteDocuments');
const { deleteDocument } = await import('@/lib/documents/deleteDocument');

describe('parseDocumentIds', () => {
  it('accepts a list of ids and removes duplicates', () => {
    expect(parseDocumentIds(['a', 'b', 'a'])).toEqual({ ok: true, ids: ['a', 'b'] });
  });

  it('refuses an empty list, non-string ids and too many ids', () => {
    expect(parseDocumentIds([]).ok).toBe(false);
    expect(parseDocumentIds(undefined).ok).toBe(false);
    expect(parseDocumentIds(['a', 3]).ok).toBe(false);
    expect(parseDocumentIds(Array.from({ length: BULK_DELETE_MAX + 1 }, (_, i) => `d${i}`)).ok).toBe(false);
  });
});

describe('deleteDocuments', () => {
  it('deletes every document and reports the ones that failed', async () => {
    const docs = ['d1', 'bad', 'd2', 'd3', 'd4', 'd5', 'd6'].map((id) => ({ id, storage_path: null, chatbot_id: 'c1' }));
    const res = await deleteDocuments({} as never, docs);
    expect(res.deleted).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6']);
    expect(res.failed).toEqual(['bad']);
    expect(deleteDocument).toHaveBeenCalledTimes(7);
  });
});
