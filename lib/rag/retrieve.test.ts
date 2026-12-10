import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG_PRESETS } from '@/lib/catalog/catalogFields';
import { EMPTY_CRITERIA, type QueryCriteria } from '@/lib/rag/facets';

// Recherche commune avec les champs du corpus (roadmap V2 P3.1 bis).

vi.mock('@/lib/ai/openai', () => ({
  rewriteQuery: vi.fn(),
  embedText: vi.fn(async () => [0.1, 0.2]),
  embedTexts: vi.fn(async (texts: string[]) => texts.map(() => [0.3, 0.4])),
  rerankChunks: vi.fn(async (_q: string, chunks: unknown[]) => chunks),
}));
vi.mock('@/lib/rag/elasticsearch', () => ({
  hybridSearch: vi.fn(),
  facetSearch: vi.fn(),
}));
vi.mock('@/lib/catalog/catalogFields', async (original) => ({
  ...(await original<typeof import('@/lib/catalog/catalogFields')>()),
  loadCatalogFields: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({ logWarn: vi.fn() }));

const { rewriteQuery } = await import('@/lib/ai/openai');
const { hybridSearch, facetSearch } = await import('@/lib/rag/elasticsearch');
const { loadCatalogFields } = await import('@/lib/catalog/catalogFields');
const { retrieveForQuestion, catalogNote, interleave } = await import('@/lib/rag/retrieve');

const VOYAGE = CATALOG_PRESETS.find((p) => p.id === 'voyage')!.fields;
const client = {} as never;
const scope = { client, organizationId: 'org1', chatbotId: 'c1' };
const ask = (c: Partial<QueryCriteria>): QueryCriteria => ({ ...EMPTY_CRITERIA, ...c });
const maroc = { field: 'destination', values: ['Maroc'], min: null, max: null };

const chunk = (documentId: string, index: number, content = `texte ${documentId} #${index}`) => ({
  content,
  document_id: documentId,
  document_filename: `${documentId}.md`,
  chunk_index: index,
  score: 0.03,
});
const card = (documentId: string, price: number) =>
  chunk(documentId, 0, `Document : ${documentId}\n- Prix : ${price} €\n\n# ${documentId}\n- Prix : ${price} €\n- Formule : Demi-pension\n## Descriptif\nTexte long.`);

function rewritten(criteria?: QueryCriteria) {
  vi.mocked(rewriteQuery).mockResolvedValue({ semanticQuery: 'sens', keywordQuery: 'mots', isSmallTalk: false, criteria });
}

beforeEach(() => {
  vi.mocked(hybridSearch).mockReset().mockResolvedValue([chunk('a', 2), chunk('b', 0)]);
  vi.mocked(facetSearch).mockReset();
  vi.mocked(rewriteQuery).mockReset();
  vi.mocked(loadCatalogFields).mockReset().mockResolvedValue(VOYAGE);
});

describe('retrieveForQuestion', () => {
  it('gives the fields of the corpus to the rewriting', async () => {
    rewritten(undefined);
    await retrieveForQuestion({ ...scope, question: 'Un circuit au Maroc ?', history: [] });
    expect(loadCatalogFields).toHaveBeenCalledWith(client, 'c1');
    expect(rewriteQuery).toHaveBeenCalledWith('Un circuit au Maroc ?', [], VOYAGE);
  });

  it('never runs the structured search for a corpus without fields', async () => {
    vi.mocked(loadCatalogFields).mockResolvedValue(null);
    rewritten(ask({ filters: [maroc] }));
    const result = await retrieveForQuestion({ ...scope, question: 'Maroc ?' });
    expect(facetSearch).not.toHaveBeenCalled();
    expect(result.catalog).toBeNull();
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: null, maxPerDocument: 2 }));
  });

  it('puts the matching sheets first, sorted on the requested field, and filters the hybrid search the same way', async () => {
    rewritten(ask({ filters: [maroc], sort: { field: 'prix', order: 'asc' } }));
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 25, hits: [card('b', 279), card('c', 341)] });

    const result = await retrieveForQuestion({ ...scope, question: 'Le circuit le moins cher au Maroc ?' });

    expect(facetSearch).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org1', chatbotId: 'c1', sort: { field: 'prix', order: 'asc' }, size: 8 })
    );
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: expect.objectContaining({ bool: expect.anything() }) }));
    expect(result.catalog).toMatchObject({ total: 25, relaxed: [], fields: VOYAGE });
    expect(result.chunks.map((c) => `${c.document_id}#${c.chunk_index}`)).toEqual(['b#0', 'c#0', 'a#2']);
    expect(result.chunks[0].content).toBe('Document : b\n- Prix : 279 €\n- Formule : Demi-pension');
  });

  it('relaxes the least important criterion when nothing matches', async () => {
    rewritten(ask({ filters: [maroc, { field: 'formule', values: ['tout compris'], min: null, max: null }] }));
    vi.mocked(facetSearch)
      .mockResolvedValueOnce({ total: 0, hits: [] })
      .mockResolvedValueOnce({ total: 120, hits: [] })
      .mockResolvedValueOnce({ total: 3, hits: [card('d', 450)] });

    const result = await retrieveForQuestion({ ...scope, question: 'Maroc tout compris' });
    expect(result.catalog).toMatchObject({ total: 3, relaxed: ['Formule'] });
  });

  it('stops at once in a corpus without any sheet, and searches freely', async () => {
    rewritten(ask({ filters: [maroc] }));
    vi.mocked(facetSearch).mockResolvedValue({ total: 0, hits: [] });
    const result = await retrieveForQuestion({ ...scope, question: 'Maroc ?' });
    expect(facetSearch).toHaveBeenCalledTimes(2);
    expect(result.catalog).toBeNull();
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: null }));
  });

  it('never fails the question when the structured search fails', async () => {
    rewritten(ask({ filters: [maroc] }));
    vi.mocked(facetSearch).mockRejectedValue(new Error('index indisponible'));
    const result = await retrieveForQuestion({ ...scope, question: 'Maroc ?' });
    expect(result.catalog).toBeNull();
    expect(result.chunks).toHaveLength(2);
  });

  it('searches each product of a composed request apart, without the criteria (P3.8)', async () => {
    vi.mocked(rewriteQuery).mockResolvedValue({
      semanticQuery: 'sens',
      keywordQuery: 'mots',
      isSmallTalk: false,
      criteria: ask({ filters: [maroc] }),
      subQueries: ['plaque hydrofuge', 'enduit'],
    });
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 3, hits: [card('p', 11)] });
    vi.mocked(hybridSearch)
      .mockResolvedValueOnce([chunk('p', 1), chunk('q', 0)])
      .mockResolvedValueOnce([chunk('p', 1)])
      .mockResolvedValueOnce([chunk('enduit', 0)]);

    const result = await retrieveForQuestion({ ...scope, question: '12 plaques hydrofuges et 2 sacs d’enduit ?' });

    expect(hybridSearch).toHaveBeenCalledTimes(3);
    expect(hybridSearch).toHaveBeenNthCalledWith(1, expect.objectContaining({ criteriaFilter: expect.objectContaining({ bool: expect.anything() }) }));
    expect(hybridSearch).toHaveBeenNthCalledWith(3, expect.objectContaining({ queryText: 'enduit', queryEmbedding: [0.3, 0.4] }));
    expect(vi.mocked(hybridSearch).mock.calls[2][0].criteriaFilter).toBeUndefined();
    expect(result.candidates.map((c) => c.document_id)).toEqual(['p', 'enduit', 'q']);
  });

  it('runs a single search without sub-queries', async () => {
    rewritten(undefined);
    await retrieveForQuestion({ ...scope, question: 'Un circuit ?' });
    expect(hybridSearch).toHaveBeenCalledTimes(1);
  });
});

describe('interleave', () => {
  it('takes each list in turn and drops duplicates', () => {
    const merged = interleave([[chunk('a', 0), chunk('b', 0)], [chunk('a', 0), chunk('c', 0)], [chunk('d', 0)]]);
    expect(merged.map((c) => c.document_id)).toEqual(['a', 'd', 'b', 'c']);
  });
});

describe('catalogNote', () => {
  const match = (over: object) => ({
    fields: VOYAGE,
    requested: ask({ filters: [maroc], sort: { field: 'prix', order: 'asc' } }),
    applied: ask({ filters: [maroc], sort: { field: 'prix', order: 'asc' } }),
    relaxed: [],
    total: 25,
    cards: [card('b', 279), card('c', 341)],
    ...over,
  });

  it('names the sorted field and says the ranking covers the whole corpus', () => {
    const note = catalogNote(match({}));
    expect(note).toContain('critères : Destination : Maroc ; tri : Prix croissant');
    expect(note).toContain('25 fiches remplissent ces critères');
    expect(note).toContain('classées par Prix croissant');
    expect(note).toContain('parmi les 25');
  });

  it('names the dropped criteria and asks to present alternatives', () => {
    const note = catalogNote(match({ relaxed: ['Formule'], total: 1, cards: [card('b', 279)] }));
    expect(note).toContain('aucune fiche ne remplit tous les critères');
    expect(note).toContain('En retirant Formule, 1 fiche s’en approche');
  });

  it('says plainly when nothing matches', () => {
    expect(catalogNote(match({ total: 0, cards: [] }))).toContain('aucune fiche ne correspond');
  });
});
