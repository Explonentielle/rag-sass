import { describe, expect, it, vi } from 'vitest';
import { CATALOG_PRESETS } from '@/lib/catalog/catalogFields';

const search = vi.fn();
const bulk = vi.fn(async () => ({ errors: false }));
const refresh = vi.fn(async () => ({}));

vi.mock('@/lib/rag/elasticsearch', () => ({
  CHUNKS_INDEX: 'documents_chunks',
  ensureChunksIndex: vi.fn(async () => {}),
  getEsClient: () => ({ search, bulk, indices: { refresh } }),
}));

const { refreshCorpusFacets } = await import('@/lib/rag/refreshFacets');

const VOYAGE = CATALOG_PRESETS.find((p) => p.id === 'voyage')!.fields;
const hit = (id: string, source: Record<string, unknown>, sort: unknown[]) => ({ _index: 'documents_chunks-000002', _id: id, _source: source, sort });

describe('refreshCorpusFacets', () => {
  it('reads the criteria in the first chunk of each document and copies them on all its chunks', async () => {
    search
      // Premiers segments du corpus.
      .mockResolvedValueOnce({
        hits: {
          hits: [
            hit('s1', { document_id: 'd1', document_filename: 'Circuit Maroc.md', content: 'Document : Circuit Maroc\n\n# Circuit Maroc\n- Destination : Maroc\n- Prix : 576 €' }, ['d1']),
            hit('s2', { document_id: 'd2', document_filename: 'FAQ.md', content: 'Comment annuler une réservation ?' }, ['d2']),
          ],
        },
      })
      // Tous les segments de ces documents.
      .mockResolvedValueOnce({
        hits: {
          hits: [
            hit('s1', { document_id: 'd1' }, ['d1', 0]),
            hit('s3', { document_id: 'd1' }, ['d1', 1]),
            hit('s2', { document_id: 'd2' }, ['d2', 0]),
          ],
        },
      });

    const result = await refreshCorpusFacets({ organizationId: 'org1', chatbotId: 'c1' }, VOYAGE);

    expect(result).toEqual({ documents: 2, withCriteria: 1 });
    const operations = (bulk.mock.calls[0] as unknown as [{ operations: Record<string, unknown>[] }])[0].operations;
    expect(operations.filter((_, i) => i % 2 === 0)).toEqual([
      { update: { _index: 'documents_chunks-000002', _id: 's1' } },
      { update: { _index: 'documents_chunks-000002', _id: 's3' } },
      { update: { _index: 'documents_chunks-000002', _id: 's2' } },
    ]);
    const docs = operations.filter((_, i) => i % 2 === 1) as { doc: Record<string, unknown> }[];
    expect(docs[0].doc).toMatchObject({ facet_indexed: true, facet_numbers: [{ key: 'prix', value: 576 }], facet_price: null });
    expect(docs[1].doc).toEqual(docs[0].doc);
    // Un document sans en-tête perd ses anciens critères.
    expect(docs[2].doc).toMatchObject({ facet_indexed: null, facet_terms: [], facet_numbers: [] });

    const firstQuery = search.mock.calls[0][0] as { query: { bool: { filter: unknown[] } } };
    expect(firstQuery.query.bool.filter).toEqual([
      { term: { organization_id: 'org1' } },
      { term: { chatbot_id: 'c1' } },
      { term: { chunk_index: 0 } },
    ]);
    expect(refresh).toHaveBeenCalled();
  });

  it('stops when Elasticsearch reports an error in the update', async () => {
    search
      .mockResolvedValueOnce({ hits: { hits: [hit('s1', { document_id: 'd1', document_filename: 'A.md', content: '# A\n- Prix : 5 €' }, ['d1'])] } })
      .mockResolvedValueOnce({ hits: { hits: [hit('s1', { document_id: 'd1' }, ['d1', 0])] } });
    bulk.mockResolvedValueOnce({ errors: true });
    await expect(refreshCorpusFacets({ organizationId: 'org1', chatbotId: 'c1' }, VOYAGE)).rejects.toThrow();
  });
});
