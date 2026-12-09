import { describe, expect, it } from 'vitest';
import { rowToProduct } from '@/lib/catalog/parseCatalog';
import { markdownToPlainText } from '@/lib/documents/markdownBlocks';
import {
  criteriaClauses,
  describeCriteria,
  EMPTY_CRITERIA,
  extractFacets,
  hasCriteria,
  hybridCriteriaFilter,
  normalizeBoard,
  parseCriteria,
  parseDays,
  parsePrice,
  relaxations,
  typeTerms,
  type QueryCriteria,
} from '@/lib/rag/facets';

const SHEET = `# Circuit Coralia Grand Sud Marocain
- Type : circuit
- Destination : Maghreb > Maroc > Marrakech
- Durée : 8 jours / 7 nuits
- Départ : Paris, Lyon
- Formule : Pension Complète
- Prix : à partir de 1 076 € par personne
- Lien : https://exemple.fr/circuit?id=1
## Descriptif
Un circuit culturel.`;

describe('extractFacets', () => {
  it('reads the criteria of a product sheet header', () => {
    const facets = extractFacets('Circuit Coralia Grand Sud Marocain.md', SHEET);
    expect(facets).toMatchObject({
      facet_indexed: true,
      facet_types: ['circuit'],
      facet_departures: ['paris', 'lyon'],
      facet_board: 'pension complete',
      facet_price: 1076,
      facet_days: 8,
    });
    expect(facets.facet_places).toEqual(expect.arrayContaining(['maroc', 'marrakech', 'afrique', 'maghreb']));
  });

  it('reads a catalog import sheet as it is indexed', () => {
    const product = rowToProduct(
      { Titre: 'Camping Les Pins', Type: 'camping', Destination: 'France > Bretagne', Prix: 'à partir de 201 €', URL: 'https://exemple.fr/c' },
      { title: 'Titre', url: 'URL', key: null, description: null }
    );
    const facets = extractFacets(product!.filename, markdownToPlainText(product!.markdown, { keepHeadings: true }));
    expect(facets).toMatchObject({ facet_types: ['camping'], facet_price: 201 });
    expect(facets.facet_places).toEqual(expect.arrayContaining(['bretagne', 'france', 'europe']));
  });

  it('gives nothing for a document without a header', () => {
    expect(extractFacets('procedure.pdf', 'Procédure de remboursement.\nÉtape 1 : remplir le formulaire.')).toEqual({});
  });

  it('ignores keys it does not know', () => {
    expect(extractFacets('fiche.md', '# Fiche\n- Marque : Isover\n- Épaisseur : 100 mm')).toEqual({});
  });
});

describe('value parsing', () => {
  it('reads the first amount of a price text', () => {
    expect(parsePrice('à partir de 576 € par personne')).toBe(576);
    expect(parsePrice('1 234,50 €')).toBe(1234.5);
    expect(parsePrice('2.499 €')).toBe(2499);
    expect(parsePrice('sur demande')).toBeUndefined();
  });

  it('reads a duration in days', () => {
    expect(parseDays('8 jours / 7 nuits')).toBe(8);
    expect(parseDays('7 nuits')).toBe(8);
    expect(parseDays('2 semaines')).toBe(14);
    expect(parseDays('à la carte')).toBeUndefined();
  });

  it('groups board variants into one family', () => {
    expect(normalizeBoard('Tout compris avec une offre culinaire diversifiée')).toBe('tout compris');
    expect(normalizeBoard('Formule tout inclus')).toBe('tout compris');
    expect(normalizeBoard('petit-déjeuner.')).toBe('petit dejeuner');
    expect(normalizeBoard('Repas selon programme')).toBe('repas selon programme');
  });

  it('matches a product type by its first word and in the singular', () => {
    expect(typeTerms("séjour à l'étranger")).toEqual(['sejour a l etranger', 'sejour']);
    expect(typeTerms('Circuits')).toEqual(['circuit']);
  });
});

const ask = (c: Partial<QueryCriteria>): QueryCriteria => ({ ...EMPTY_CRITERIA, ...c });

describe('parseCriteria', () => {
  it('keeps valid fields and drops invalid ones', () => {
    const c = parseCriteria({ places: ['Maroc', '', 3], maxPrice: 800, minPrice: -1, board: ' ', sort: 'au hasard' });
    expect(c).toEqual(ask({ places: ['Maroc'], maxPrice: 800 }));
    expect(parseCriteria(undefined)).toEqual(EMPTY_CRITERIA);
  });

  it('tells whether the question asks for anything', () => {
    expect(hasCriteria(EMPTY_CRITERIA)).toBe(false);
    expect(hasCriteria(ask({ sort: 'prix_croissant' }))).toBe(true);
  });
});

describe('criteriaClauses', () => {
  it('turns criteria into Elasticsearch filters, places resolved through the geography table', () => {
    expect(
      criteriaClauses(ask({ places: ['USA'], types: ['circuits'], board: 'Tout inclus', maxPrice: 800, minDays: 7, maxDays: 9 }))
    ).toEqual([
      { terms: { facet_places: ['etats unis'] } },
      { terms: { facet_types: ['circuit'] } },
      { term: { facet_board: 'tout compris' } },
      { range: { facet_price: { lte: 800 } } },
      { range: { facet_days: { gte: 7, lte: 9 } } },
    ]);
  });

  it('lets documents without criteria through the hybrid search filter', () => {
    expect(hybridCriteriaFilter(ask({ sort: 'prix_croissant' }))).toBeNull();
    const filter = hybridCriteriaFilter(ask({ places: ['Maroc'] })) as { bool: { should: unknown[] } };
    expect(filter.bool.should[0]).toEqual({ bool: { must_not: { exists: { field: 'facet_indexed' } } } });
  });
});

describe('relaxations', () => {
  it('drops the board first and never the destination', () => {
    const steps = relaxations(ask({ places: ['Espagne'], board: 'tout compris', minDays: 7, maxDays: 9, maxPrice: 800 }));
    expect(steps.map((s) => s.relaxed)).toEqual([[], ['formule'], ['formule', 'durée'], ['formule', 'durée', 'budget']]);
    expect(steps.every((s) => s.criteria.places.includes('Espagne'))).toBe(true);
  });

  it('sorts by price once the budget is dropped, so the closest offers come first', () => {
    const steps = relaxations(ask({ places: ['Maroc'], maxPrice: 300 }));
    expect(steps[1].criteria).toMatchObject({ maxPrice: null, sort: 'prix_croissant' });
  });
});

describe('describeCriteria', () => {
  it('writes the criteria in plain French', () => {
    expect(describeCriteria(ask({ places: ['Maroc'], types: ['circuit'], maxPrice: 800, minDays: 7, sort: 'prix_croissant' }))).toBe(
      'destination : Maroc ; type : circuit ; prix : au plus 800 € ; durée : au moins 7 jours ; tri : prix croissant'
    );
  });
});
