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
  referenceSearch: vi.fn(async () => []),
}));
vi.mock('@/lib/catalog/catalogFields', async (original) => ({
  ...(await original<typeof import('@/lib/catalog/catalogFields')>()),
  loadCatalogFields: vi.fn(),
}));
vi.mock('@/lib/chat/answerSteps', () => ({ loadAnswerSteps: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logWarn: vi.fn() }));

const { rewriteQuery, rerankChunks } = await import('@/lib/ai/openai');
const { hybridSearch, facetSearch, referenceSearch } = await import('@/lib/rag/elasticsearch');
const { loadAnswerSteps } = await import('@/lib/chat/answerSteps');
const { loadCatalogFields } = await import('@/lib/catalog/catalogFields');
const { retrieveForQuestion, catalogNote, interleave, citedReferences, unitText, retrievalNote, byProximity, rankedCriteria, answerSources, earlyCardSources, namesCard } = await import('@/lib/rag/retrieve');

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
  vi.mocked(referenceSearch).mockReset().mockResolvedValue([]);
  vi.mocked(rewriteQuery).mockReset();
  vi.mocked(loadAnswerSteps).mockReset().mockResolvedValue({ sort: 'always', think: 'auto' });
  vi.mocked(loadCatalogFields).mockReset().mockResolvedValue(VOYAGE);
});

describe('étape de tri réglée par corpus (P3.36)', () => {
  const guide = chunk('guide', 1);
  beforeEach(() => {
    vi.mocked(rerankChunks).mockClear();
    vi.mocked(facetSearch).mockResolvedValue({ total: 2, hits: [card('b', 279), card('c', 341)] });
    vi.mocked(hybridSearch).mockImplementation(async ({ criteriaFilter }) => (JSON.stringify(criteriaFilter ?? {}).includes('must_not":{"term":{"facet_indexed') ? [guide] : [chunk('a', 2)]));
  });

  it('« si nécessaire » : sautée quand les critères ont trouvé les produits, guides gardés', async () => {
    vi.mocked(loadAnswerSteps).mockResolvedValue({ sort: 'auto', think: 'off' });
    rewritten(ask({ filters: [maroc] }));
    const result = await retrieveForQuestion({ ...scope, question: 'Un séjour au Maroc ?' });
    expect(rerankChunks).not.toHaveBeenCalled();
    expect(result.timings.sort).toBeNull();
    expect(result.steps.think).toBe('off');
    expect(result.chunks.map((c) => c.document_id)).toEqual(['b', 'c', 'a', 'guide']);
    expect(answerSources(result.chunks, [], 'Rien à voir.')).not.toContain('guide.md');
    expect(answerSources(result.chunks, [], null)).not.toContain('guide.md');
  });

  it('« si nécessaire » : a lieu pour une question sans critère ou des critères élargis', async () => {
    vi.mocked(loadAnswerSteps).mockResolvedValue({ sort: 'auto', think: 'off' });
    rewritten(undefined);
    expect((await retrieveForQuestion({ ...scope, question: 'Comment annuler ?' })).timings.sort).not.toBeNull();
    expect(rerankChunks).toHaveBeenCalledTimes(1);
    rewritten(ask({ filters: [maroc, { field: 'formule', values: ['tout compris'], min: null, max: null }] }));
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 0, hits: [] });
    await retrieveForQuestion({ ...scope, question: 'Maroc tout compris' });
    expect(rerankChunks).toHaveBeenCalledTimes(3);
  });

  it('« jamais » : aucun appel, même pour des critères élargis', async () => {
    vi.mocked(loadAnswerSteps).mockResolvedValue({ sort: 'never', think: 'off' });
    rewritten(ask({ filters: [maroc, { field: 'formule', values: ['tout compris'], min: null, max: null }] }));
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 0, hits: [] });
    await retrieveForQuestion({ ...scope, question: 'Maroc tout compris' });
    expect(rerankChunks).not.toHaveBeenCalled();
  });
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

  it('counts the whole catalogue for a count without criteria (P3.17)', async () => {
    vi.mocked(rewriteQuery).mockResolvedValue({ semanticQuery: 'sens', keywordQuery: 'mots', isSmallTalk: false, agentIntent: 'serie' });
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 300, hits: [card('a', 900)], breakdown: [{ value: 'circuit', count: 120 }, { value: 'option', count: 12 }] });
    const result = await retrieveForQuestion({ ...scope, question: 'Combien de produits de chaque type ?' });
    expect(facetSearch).toHaveBeenCalledWith(expect.objectContaining({ clauses: [], breakdown: 'type' }));
    expect(result.catalog).toMatchObject({ total: 300, relaxed: [] });
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: null }));
  });

  it('leaves the catalogue alone for a plain question without criteria', async () => {
    rewritten(undefined);
    const result = await retrieveForQuestion({ ...scope, question: 'Comment annuler ?' });
    expect(facetSearch).not.toHaveBeenCalled();
    expect(result.catalog).toBeNull();
  });

  it('puts the matching sheets first, sorted on the requested field, and filters the hybrid search the same way', async () => {
    rewritten(ask({ filters: [maroc], sort: { field: 'prix', order: 'asc' } }));
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 25, hits: [card('b', 279), card('c', 341)] });

    const result = await retrieveForQuestion({ ...scope, question: 'Le circuit le moins cher au Maroc ?' });

    expect(facetSearch).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org1', chatbotId: 'c1', sort: { field: 'prix', order: 'asc' }, size: 64, breakdown: 'type' })
    );
    expect(hybridSearch).toHaveBeenCalledWith(expect.objectContaining({ criteriaFilter: expect.objectContaining({ bool: expect.anything() }) }));
    expect(result.catalog).toMatchObject({ total: 25, relaxed: [], fields: VOYAGE });
    expect(result.chunks.map((c) => `${c.document_id}#${c.chunk_index}`)).toEqual(['b#0', 'c#0', 'a#2']);
    expect(result.chunks[0].content).toBe('Document : b\n- Prix : 279 €\n- Formule : Demi-pension');
  });

  it('puts the available sheets before the sold-out ones, in the search order within each group (P3.25)', async () => {
    const stocked = (id: string, price: number, availability: string) =>
      chunk(id, 0, `Document : ${id}\n- Prix : ${price} €\n- Disponibilité : ${availability}\n\n# ${id}\n- Prix : ${price} €\n- Disponibilité : ${availability}`);
    rewritten(ask({ filters: [maroc], sort: { field: 'prix', order: 'asc' } }));
    vi.mocked(facetSearch).mockResolvedValueOnce({
      total: 4,
      hits: [stocked('x', 100, 'Complet'), stocked('y', 200, 'Disponible'), stocked('z', 300, 'Épuisé'), stocked('w', 400, 'Dernières places')],
    });

    const result = await retrieveForQuestion({ ...scope, question: 'Le circuit le moins cher au Maroc ?' });

    expect(result.catalog?.cards.map((c) => c.document_id)).toEqual(['y', 'w', 'x', 'z']);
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

  it('keeps only the relevant alternatives, in their ranking order (P3.13)', async () => {
    rewritten(ask({ filters: [maroc, { field: 'type', values: ['croisière'], min: null, max: null }] }));
    vi.mocked(facetSearch)
      .mockResolvedValueOnce({ total: 0, hits: [] })
      .mockResolvedValueOnce({ total: 120, hits: [] })
      .mockResolvedValueOnce({ total: 3, hits: [card('halong', 120), card('massage', 90), card('phang-nga', 79)] });
    vi.mocked(rerankChunks)
      .mockImplementationOnce(async (_q, chunks) => [chunks[2], chunks[0]])
      .mockImplementation(async (_q, chunks) => chunks);

    const result = await retrieveForQuestion({ ...scope, question: 'Une croisière au Maroc ?' });
    expect(result.catalog?.cards.map((c) => c.document_id)).toEqual(['halong', 'phang-nga']);
    expect(result.catalog?.total).toBe(2);
  });

  it('keeps the sheets that leave on the requested day, read by the code (P3.11)', async () => {
    const dated = (id: string, dates: string) => chunk(id, 0, `Document : ${id}\n- Départ : Paris\n- Dates de départ : ${dates}\n- Prix : 900 €`);
    rewritten(ask({ filters: [{ field: 'dates_de_depart', values: ['2027-02-13'], min: null, max: null }] }));
    vi.mocked(facetSearch).mockResolvedValueOnce({
      total: 4,
      hits: [
        dated('maldives', 'tous les samedis de janvier à mars 2027'),
        dated('rome', 'tous les vendredis'),
        dated('lima', 'selon le circuit'),
        dated('sri-lanka', '16 janvier et 13 février 2027'),
      ],
    });

    const result = await retrieveForQuestion({ ...scope, question: 'Qui part le 13 février ?' });

    expect(facetSearch).toHaveBeenCalledWith(expect.objectContaining({ size: 500, clauses: [] }));
    expect(result.catalog?.total).toBe(2);
    expect(result.catalog?.cards.map((c) => c.document_id)).toEqual(['maldives', 'sri-lanka']);
    expect(catalogNote(result.catalog!)).toContain('Dates de départ : le 13/02/2027');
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
      .mockResolvedValueOnce([chunk('enduit', 0)])
      .mockResolvedValueOnce([chunk('guide', 3), chunk('q', 0)]);

    const result = await retrieveForQuestion({ ...scope, question: '12 plaques hydrofuges et 2 sacs d’enduit ?' });

    // 5e recherche : un produit nommé hors des critères (2026-12-15).
    expect(hybridSearch).toHaveBeenCalledTimes(5);
    expect(hybridSearch).toHaveBeenNthCalledWith(5, expect.objectContaining({ queryText: '12 plaques hydrofuges et 2 sacs d’enduit ?', maxChunks: 5 }));
    expect(hybridSearch).toHaveBeenNthCalledWith(1, expect.objectContaining({ criteriaFilter: expect.objectContaining({ bool: expect.anything() }) }));
    expect(hybridSearch).toHaveBeenNthCalledWith(3, expect.objectContaining({ queryText: 'enduit', queryEmbedding: [0.3, 0.4] }));
    expect(vi.mocked(hybridSearch).mock.calls[2][0].criteriaFilter).toBeUndefined();
    expect(result.candidates.map((c) => c.document_id)).toEqual(['p', 'enduit', 'q', 'guide']);
  });

  // Démo voyage, 2026-12-15 : « le circuit des temples aux Alpes » (hors budget) était dit introuvable.
  it('gives a sheet named in the question even when the kept criteria rule it out', async () => {
    rewritten(ask({ filters: [{ field: 'prix', values: [], min: null, max: 3000 }] }));
    vi.mocked(facetSearch).mockResolvedValueOnce({ total: 1, hits: [card('Japon en liberté', 2290)] });
    const temples = { ...card('Japon, des temples aux Alpes', 3690) };
    vi.mocked(hybridSearch)
      .mockResolvedValueOnce([chunk('guide', 1)])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([temples, card('Japon en liberté', 2290), card('Séjour Bali', 1890)]);

    const result = await retrieveForQuestion({ ...scope, question: 'Le circuit des temples aux Alpes nous plaît, départ le 5 avril.' });

    expect(vi.mocked(hybridSearch).mock.calls[2][0].criteriaFilter).toEqual({
      bool: { filter: [{ term: { chunk_index: 0 } }, { term: { facet_indexed: true } }] },
    });
    expect(result.catalog?.named?.map((c) => c.document_id)).toEqual(['Japon, des temples aux Alpes']);
    expect(result.chunks.map((c) => c.document_id).slice(0, 2)).toEqual(['Japon en liberté', 'Japon, des temples aux Alpes']);
    expect(catalogNote(result.catalog!)).toContain('hors des critères retenus (Prix : au plus 3000 €) : Japon, des temples aux Alpes');
  });

  it('recognises a sheet named in a question only from its distinctive words', () => {
    expect(namesCard('Le circuit des temples aux Alpes nous plaît', 'Japon, des temples aux Alpes.md')).toBe(true);
    expect(namesCard('Un séjour au Japon ?', 'Japon, des temples aux Alpes.md')).toBe(false);
    expect(namesCard('Je veux des plaques', 'Plaque de plâtre BA13.md')).toBe(false);
    expect(namesCard('La plaque de plâtre BA13 hydrofuge', 'Plaque de plâtre hydrofuge BA13.md')).toBe(true);
  });

  it('runs a single search without sub-queries in a corpus without fields', async () => {
    vi.mocked(loadCatalogFields).mockResolvedValue(null);
    rewritten(undefined);
    await retrieveForQuestion({ ...scope, question: 'Un circuit ?' });
    expect(hybridSearch).toHaveBeenCalledTimes(1);
  });

  // Mesure du 2026-12-14 : « quel temps au Vietnam en février ? » ne trouvait que des fiches, pas le guide des saisons.
  it('also searches the documents that are not catalogue sheets in a corpus with fields', async () => {
    rewritten(undefined);
    vi.mocked(hybridSearch)
      .mockResolvedValueOnce([chunk('fiche', 0), chunk('guide', 1)])
      .mockResolvedValueOnce([chunk('guide', 1), chunk('guide', 4)]);
    const result = await retrieveForQuestion({ ...scope, question: 'Quel temps au Vietnam en février ?' });
    expect(hybridSearch).toHaveBeenCalledTimes(2);
    expect(hybridSearch).toHaveBeenNthCalledWith(2, expect.objectContaining({
      criteriaFilter: { bool: { must_not: { term: { facet_indexed: true } } } },
      maxChunks: 3,
    }));
    expect(result.candidates.map((c) => `${c.document_id}#${c.chunk_index}`)).toEqual(['fiche#0', 'guide#1', 'guide#4']);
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

  it('says that the near sheets do not fit when none is relevant', () => {
    const note = catalogNote(match({ relaxed: ['Type'], total: 4, cards: [] }));
    expect(note).toContain('ne correspondent pas à la demande');
    expect(note).toContain('sans proposer d');
  });

  it('asks to cite the sheets tied at the top (P3.15)', () => {
    const note = catalogNote(match({ cards: [card('rajasthan', 1390), card('jordanie', 1390), card('c', 1500)] }));
    expect(note).toContain('Les 2 premières fiches sont à égalité');
    expect(note).not.toContain('plusieurs continents');
  });

  it('flags a sheet on two continents only when a continent is asked (P3.15)', () => {
    const placed = (id: string, destination: string) => chunk(id, 0, `Document : ${id}\n- Destination : ${destination}\n- Prix : 399 €`);
    const asie = ask({ filters: [{ field: 'destination', values: ['Asie'], min: null, max: null }], sort: { field: 'prix', order: 'asc' } });
    const note = catalogNote(match({ requested: asie, applied: asie, cards: [placed('Escapade à Istanbul', 'Bassin Méditerranéen > Turquie > Istanbul'), placed('Rajasthan', 'Asie > Inde > Jaipur')] }));
    expect(note).toContain('Escapade à Istanbul : lieu rattaché à plusieurs continents');
    expect(note).not.toContain('Rajasthan :');
    const espagne = ask({ filters: [{ field: 'destination', values: ['Espagne'], min: null, max: null }] });
    expect(catalogNote(match({ requested: espagne, applied: espagne, cards: [placed('Tenerife', 'Péninsule Ibérique > Canaries > Tenerife')] }))).not.toContain('plusieurs continents');
  });

  it('names the sheets tied at the top once the two-continent one is set aside (P3.15)', () => {
    const sheet = (id: string, destination: string, price: number) =>
      chunk(id, 0, `Document : ${id}\n- Destination : ${destination}\n- Prix : à partir de ${price} € par personne`);
    const asie = ask({ filters: [{ field: 'destination', values: ['Asie'], min: null, max: null }], sort: { field: 'prix', order: 'asc' } });
    const cards = [
      sheet('Escapade à Istanbul', 'Bassin Méditerranéen > Turquie > Istanbul', 399),
      sheet('Rajasthan', 'Asie > Inde > Jaipur', 1390),
      sheet('Jordanie', 'Moyen-Orient > Jordanie > Amman', 1390),
      sheet('Vietnam', 'Asie > Vietnam > Hanoï', 1750),
    ];
    const note = catalogNote(match({ requested: asie, applied: asie, cards }));
    expect(note).toContain('à égalité en tête de ce classement : Rajasthan, Jordanie. Cite-les toutes.');
    const alone = catalogNote(match({ requested: asie, applied: asie, cards: [cards[0], cards[1], cards[3]] }));
    expect(alone).toContain('la première fiche située sans ambiguïté dans la zone : Rajasthan.');
  });

  it('flags a ranking on values in different units (P3.14)', () => {
    const priced = (id: string, price: string) => chunk(id, 0, `Document : ${id}\n- Prix : ${price}`);
    const note = catalogNote(match({ cards: [priced('rail', '1,90 € HT la barre'), priced('laine', '2,08 € HT / m²')] }));
    expect(note).toContain('pas dans la même unité (barre, m²)');
    expect(unitText('à partir de 1 290 € par personne')).toBe('');
  });

  it('gives the split by type and keeps options out of counts (P3.13)', () => {
    const note = catalogNote(match({ breakdown: { field: 'Type', values: [{ value: 'circuit', count: 10 }, { value: 'option', count: 4 }] } }));
    expect(note).toContain('Répartition des 25 fiches par Type : circuit (10), option (4)');
    expect(note).toContain('ne les compte pas comme tels');
  });

  it('counts the main products itself, without the options', () => {
    const note = catalogNote(
      match({ breakdown: { field: 'Type', values: [{ value: 'circuit', count: 15 }, { value: 'option', count: 4 }, { value: 'transfert', count: 6 }] } })
    );
    expect(note).toContain('Produits principaux : 15 sur 25 (sans les 10 fiches option, transfert)');
  });

  it('gives the real total of the catalogue for a count without criteria (P3.17)', () => {
    const note = catalogNote(match({ requested: ask({}), applied: ask({}), total: 300 }));
    expect(note).toContain('Le catalogue compte 300 fiches au total');
    expect(note).not.toContain('critères');
  });

  it('says plainly when nothing matches', () => {
    expect(catalogNote(match({ total: 0, cards: [] }))).toContain('aucune fiche ne correspond');
  });
});

describe('citedReferences (P3.7)', () => {
  it('finds article references with a digit, once each', () => {
    const guide = 'Rails NB-OSS-R48 au sol, vis NB-VIS-TTPC25, plaque NB-2024 ; rails NB-OSS-R48 encore. Norme NF-DTU et BA13.';
    expect(citedReferences([guide])).toEqual(['NB-OSS-R48', 'NB-VIS-TTPC25', 'NB-2024']);
  });

  // Conversation naïve n° 6 : la bande résiliente NB-ACC-RESIL citée par le guide n'était jamais cherchée.
  it('keeps a reference without digit when it shares its prefix with one that has a digit', () => {
    const guide = 'Bande résiliente NB-ACC-RESIL, rails NB-OSS-R48, boîtes NB-ACC-BOITE. Norme NF-DTU.';
    expect(citedReferences([guide])).toEqual(['NB-ACC-RESIL', 'NB-OSS-R48', 'NB-ACC-BOITE']);
    expect(citedReferences(['Norme NF-DTU, label HQE-PLUS.'])).toEqual([]);
  });
});

describe('referenced product cards (P3.7)', () => {
  it('adds the sheets of the references cited by a kept guide, not those already given', async () => {
    rewritten(undefined);
    vi.mocked(hybridSearch).mockResolvedValue([chunk('guide', 1, 'Rails NB-OSS-R48 et vis NB-VIS-TTPC25.'), chunk('rail', 0, 'Code article : NB-OSS-R48')]);
    vi.mocked(referenceSearch).mockResolvedValueOnce([chunk('rail', 0, 'Code article : NB-OSS-R48'), card('vis', 4)]);

    const result = await retrieveForQuestion({ ...scope, question: 'Matériaux pour une cloison ?' });

    expect(referenceSearch).toHaveBeenCalledWith(expect.objectContaining({ references: ['NB-OSS-R48', 'NB-VIS-TTPC25'] }));
    expect(result.chunks.map((c) => c.document_id)).toEqual(['guide', 'rail', 'vis']);
    expect(result.referenced).toEqual(['vis']);
    expect(retrievalNote(result)).toContain('donne son prix et son stock');
    expect(retrievalNote({ catalog: null, referenced: [] })).toBeNull();
  });

  it('looks for nothing in a corpus without fields', async () => {
    vi.mocked(loadCatalogFields).mockResolvedValue(null);
    rewritten(undefined);
    vi.mocked(hybridSearch).mockResolvedValue([chunk('guide', 1, 'Rails NB-OSS-R48.')]);
    await retrieveForQuestion({ ...scope, question: 'Cloison ?' });
    expect(referenceSearch).not.toHaveBeenCalled();
  });
});

describe('byProximity (roadmap V2 P3.17)', () => {
  const lasting = (id: string, duree: string) => chunk(id, 0, `Document : ${id}\n- Durée : ${duree}\n- Prix : 900 €`);

  it('orders the alternatives from the closest to the farthest of the asked range', () => {
    const hits = [lasting('rome', '3 jours / 2 nuits'), lasting('madere', '8 jours / 7 nuits'), lasting('floride', '11 jours / 9 nuits'), lasting('mexique', '12 jours / 10 nuits'), lasting('rocheuses', '14 jours / 12 nuits')];
    const ordered = byProximity(hits, VOYAGE, { field: 'duree', min: 13, max: 15 });
    expect(ordered.map((c) => c.document_id)).toEqual(['rocheuses', 'mexique', 'floride', 'madere', 'rome']);
  });

  it('says so in the note', () => {
    const asie = ask({ filters: [maroc] });
    const note = catalogNote({ fields: VOYAGE, requested: asie, applied: asie, relaxed: ['Durée exacte'], total: 9, cards: [card('b', 279)], nearest: 'Durée : 13 à 15 jours' });
    expect(note).toContain('de la plus proche à la plus éloignée de « Durée : 13 à 15 jours »');
  });
});

describe('rankedCriteria (roadmap V2 P3.17)', () => {
  const cheapest = { field: 'prix', order: 'asc' as const };

  it('keeps options, insurances and excursions out of a ranking that does not ask for their type', () => {
    const ranked = rankedCriteria(VOYAGE, ask({ filters: [maroc], sort: cheapest }));
    expect(ranked.filters).toContainEqual(expect.objectContaining({ field: 'type', exclude: expect.arrayContaining(['option', 'assurance', 'excursion']) }));
  });

  it('keeps them out of a budget as well', () => {
    const ranked = rankedCriteria(VOYAGE, ask({ filters: [maroc, { field: 'prix', values: [], min: null, max: 1500 }] }));
    expect(ranked.filters).toContainEqual(expect.objectContaining({ field: 'type', exclude: expect.arrayContaining(['excursion']) }));
  });

  it('leaves the criteria alone without a ranking or a budget, or when the type is asked', () => {
    const unsorted = ask({ filters: [maroc] });
    expect(rankedCriteria(VOYAGE, unsorted)).toBe(unsorted);
    const excursions = ask({ filters: [{ field: 'type', values: ['excursion'], min: null, max: null }], sort: cheapest });
    expect(rankedCriteria(VOYAGE, excursions)).toBe(excursions);
  });

  // Dette métier du 2026-12-14 : les valeurs secondaires sont un réglage du corpus, plus une liste du moteur.
  it('excludes nothing in a corpus whose fields set no secondary values', () => {
    const plain = VOYAGE.map(({ secondary: _secondary, ...f }) => f);
    const sorted = ask({ filters: [maroc], sort: cheapest });
    expect(rankedCriteria(plain, sorted)).toBe(sorted);
  });
});

// Mesure du 2026-12-14 : 21 puis 9 sources sous « plako ba 13 hydrofug », pour une seule fiche citée.
describe('earlyCardSources (P3.31)', () => {
  const query = { semanticQuery: 'sens', keywordQuery: 'mots', isSmallTalk: false };
  const match = { fields: VOYAGE, requested: ask({ filters: [maroc] }), applied: ask({ filters: [maroc] }), relaxed: [], total: 2, cards: [chunk('b', 0), chunk('c', 0)] };

  it('shows the sheets matching the criteria, the one named by the visitor first', () => {
    expect(earlyCardSources({ rewritten: query, catalog: match })).toEqual(['b.md', 'c.md']);
    expect(earlyCardSources({ rewritten: query, catalog: { ...match, named: [chunk('n', 0)] } })).toEqual(['n.md', 'b.md', 'c.md']);
  });

  it('waits for the answer otherwise', () => {
    expect(earlyCardSources({ rewritten: query, catalog: null })).toEqual([]);
    expect(earlyCardSources({ rewritten: query, catalog: { ...match, relaxed: ['Formule'] } })).toEqual([]);
    expect(earlyCardSources({ rewritten: query, catalog: { ...match, applied: ask({}) } })).toEqual([]);
    expect(earlyCardSources({ rewritten: { ...query, subQueries: ['rails', 'vis'] }, catalog: match })).toEqual([]);
    expect(earlyCardSources({ rewritten: { ...query, agentIntent: 'serie' }, catalog: match })).toEqual([]);
  });
});

describe('answerSources (P3.7)', () => {
  const sheet = (id: string, title: string, content: string) => ({ ...chunk(id, 0, content), document_filename: `${title}.md`, card: true });
  const guide = { ...chunk('guide', 0, 'Rails NB-OSS-R48, vis NB-VIS-TTPC25.'), document_filename: 'Guide cloison.md' };
  const rail = sheet('rail', 'Rail R48 longueur 3 m', 'Code article : NB-OSS-R48');
  const vis = sheet('vis', 'Vis TTPC 25 mm', 'Code article : NB-VIS-TTPC25');
  const cheville = sheet('cheville', 'Cheville à frapper 6 x 40 mm', 'Code article : NB-VIS-CHEV640');
  const chunks = [guide, rail, vis, cheville];
  const referenced = ['rail', 'vis', 'cheville'];

  it('lists the sheets the answer cites, by reference or by the words of their title in order', () => {
    const answer = 'Il faut des rails NB-OSS-R48, la vis TTPC de 25 mm et des chevilles à frapper 6 × 40 mm.';
    expect(answerSources(chunks, referenced, answer)).toEqual(['Guide cloison.md', 'Rail R48 longueur 3 m.md', 'Vis TTPC 25 mm.md', 'Cheville à frapper 6 x 40 mm.md']);
  });

  it('leaves out the sheets an answer does not use, and the reference sheets before the answer', () => {
    expect(answerSources(chunks, referenced, 'La plaque hydrofuge est en stock.')).toEqual(['Guide cloison.md']);
    expect(answerSources(chunks, referenced, null)).toEqual(['Guide cloison.md']);
    expect(answerSources(chunks, [], null)).toHaveLength(4);
  });

  it('leaves out the sheets found by the search itself when the answer does not cite them', () => {
    const hydrofuge = sheet('h', 'Plaque de plâtre hydrofuge BA13', 'Référence : NB-2024');
    const standard = sheet('s', 'Plaque de plâtre standard BA13', 'Référence : NB-2001');
    const answer = 'La **plaque de plâtre hydrofuge BA13 Placoria** correspond à votre recherche.';
    expect(answerSources([hydrofuge, standard, guide], [], answer)).toEqual(['Plaque de plâtre hydrofuge BA13.md', 'Guide cloison.md']);
  });

  it('does not take a title whose words are spread over the answer for a citation', () => {
    const m250 = sheet('m250', 'Montant M48 longueur 2,50 m', 'Référence : NB-OSS-M48-250');
    const m300 = sheet('m300', 'Montant M48 longueur 3 m', 'Référence : NB-OSS-M48-300');
    const answer = 'Montant M48 longueur 2,50 m : 3 barres en stock.';
    expect(answerSources([m250, m300], [], answer)).toEqual(['Montant M48 longueur 2,50 m.md']);
  });
});
