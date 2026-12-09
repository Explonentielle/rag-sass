import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_CRITERIA, type QueryCriteria } from '@/lib/rag/facets';

vi.mock('@/lib/ai/openai', () => ({
  rewriteQuery: vi.fn(),
  embedText: vi.fn(async () => [0.1, 0.2]),
  rerankChunks: vi.fn(async (_q: string, chunks: unknown[]) => chunks),
}));
vi.mock('@/lib/rag/elasticsearch', () => ({
  hybridSearch: vi.fn(),
  facetSearch: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({ logWarn: vi.fn() }));

const { rewriteQuery } = await import('@/lib/ai/openai');
const { hybridSearch, facetSearch } = await import('@/lib/rag/elasticsearch');
const { retrieveForQuestion, catalogNote } = await import('@/lib/rag/retrieve');

const ask = (c: Partial<QueryCriteria>): QueryCriteria => ({ ...EMPTY_CRITERIA, ...c });
const scope = { organizationId: 'org1', chatbotId: 'c1' };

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
});

describe('retrieveForQuestion', () => {
  it('runs the plain hybrid search when the question has no criteria', async () => {
    rewritten(undefined);
    const onSearching = vi.fn();
    const result = await retrieveForQuestion({ ...scope, question: 'Comment annuler ?', onSearching });

    expect(onSearching).toHaveBeenCalledWith('mots');
    expect(facetSearch).not.toHaveBeenCalled();
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: null, maxPerDocument: 2 }));
    expect(result.catalog).toBeNull();
    expect(result.chunks.map((c) => c.document_id)).toEqual(['a', 'b']);
  });

  it('puts the matching sheets first, filters the hybrid search with the same criteria, and drops a repeated first chunk', async () => {
    rewritten(ask({ places: ['Maroc'], sort: 'prix_croissant' }));
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 25, hits: [card('b', 279), card('c', 341)] });

    const result = await retrieveForQuestion({ ...scope, question: 'Le circuit le moins cher au Maroc ?' });

    expect(facetSearch).toHaveBeenCalledWith(
      expect.objectContaining({ ...scope, clauses: [{ terms: { facet_places: ['maroc'] } }], sort: 'prix_croissant', size: 8 })
    );
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: expect.objectContaining({ bool: expect.anything() }) }));
    expect(result.catalog).toMatchObject({ total: 25, relaxed: [] });
    expect(result.chunks.map((c) => `${c.document_id}#${c.chunk_index}`)).toEqual(['b#0', 'c#0', 'a#2']);
    expect(result.chunks[0].content).toBe('Document : b\n- Prix : 279 €\n- Formule : Demi-pension');
  });

  it('relaxes the criteria one by one until a sheet comes close', async () => {
    rewritten(ask({ places: ['Espagne'], board: 'tout compris', maxPrice: 800 }));
    vi.mocked(facetSearch)
      .mockResolvedValueOnce({ total: 0, hits: [] })
      .mockResolvedValueOnce({ total: 120, hits: [] })
      .mockResolvedValueOnce({ total: 3, hits: [card('d', 450)] });

    const result = await retrieveForQuestion({ ...scope, question: 'Espagne tout compris moins de 800 €' });

    expect(result.catalog).toMatchObject({ total: 3, relaxed: ['formule'] });
    expect(result.catalog?.applied.board).toBeNull();
  });

  it('stops at once in a corpus without any sheet, and searches freely', async () => {
    rewritten(ask({ places: ['Paris'] }));
    vi.mocked(facetSearch).mockResolvedValue({ total: 0, hits: [] });

    const result = await retrieveForQuestion({ ...scope, question: 'La procédure du bureau de Paris' });

    expect(facetSearch).toHaveBeenCalledTimes(2);
    expect(result.catalog).toBeNull();
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: null }));
  });

  it('never fails the question when the structured search fails', async () => {
    rewritten(ask({ places: ['Maroc'] }));
    vi.mocked(facetSearch).mockRejectedValue(new Error('index indisponible'));

    const result = await retrieveForQuestion({ ...scope, question: 'Maroc ?' });

    expect(result.catalog).toBeNull();
    expect(result.chunks).toHaveLength(2);
  });
});

describe('catalogNote', () => {
  const match = (over: object) => ({
    requested: ask({ places: ['Maroc'], types: ['circuit'], sort: 'prix_croissant' }),
    applied: ask({ places: ['Maroc'], types: ['circuit'], sort: 'prix_croissant' }),
    relaxed: [],
    total: 25,
    cards: [card('b', 279), card('c', 341)],
    ...over,
  });

  it('says a sorted ranking covers the whole corpus', () => {
    const note = catalogNote(match({}));
    expect(note).toContain('25 fiches remplissent ces critères');
    expect(note).toContain('classées par prix croissant');
    expect(note).toContain('parmi les 25');
  });

  it('names the dropped criteria and asks to present alternatives', () => {
    const note = catalogNote(match({ relaxed: ['formule'], total: 1, cards: [card('b', 279)] }));
    expect(note).toContain('aucune fiche ne remplit tous les critères');
    expect(note).toContain('En retirant formule, 1 fiche s’en approche');
  });

  it('says plainly when nothing matches', () => {
    expect(catalogNote(match({ total: 0, cards: [] }))).toContain('aucune fiche ne correspond');
  });
});
