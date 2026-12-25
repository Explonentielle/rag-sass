import { describe, expect, it } from 'vitest';
import { CATALOG_PRESETS } from '@/lib/catalog/catalogFields';
import {
  criteriaClauses,
  describeCriteria,
  EMPTY_CRITERIA,
  extractFacets,
  hasCriteria,
  hybridCriteriaFilter,
  parseCriteria,
  parseNumber,
  relaxations,
  withSuperlativeSort,
  type QueryCriteria,
} from '@/lib/rag/facets';
import { placeQueryTerms } from '@/lib/rag/geo';
import type { CatalogField } from '@/types/database';

// Critères génériques (roadmap V2 P3.1 bis) : lus selon les champs du corpus.

const VOYAGE = CATALOG_PRESETS.find((p) => p.id === 'voyage')!.fields;
const MATERIAUX = CATALOG_PRESETS.find((p) => p.id === 'materiaux')!.fields;

const SHEET = `# Circuit Grand Sud Marocain
- Type : circuit
- Destination : Maghreb > Maroc > Marrakech
- Durée : 8 jours / 7 nuits
- Départ : Paris, Lyon
- Formule : Pension Complète
- Prix : à partir de 1 076 € par personne
- Lien : https://exemple.fr/circuit?id=1
## Descriptif
Un circuit culturel.`;

const PANEL = `# Panneau Isover GR32
- Catégorie : Laine de verre
- Marque : Isover
- Épaisseur : 100 mm
- Lambda : 0,032 W/m.K
- Certification : ACERMI, CE
## Descriptif
Panneau semi-rigide.`;

describe('extractFacets with the fields of the corpus', () => {
  it('reads a travel sheet: places with their country and continent, numbers, text values', () => {
    const facets = extractFacets('Circuit Grand Sud Marocain.md', SHEET, VOYAGE);
    expect(facets.facet_indexed).toBe(true);
    expect(facets.facet_numbers).toEqual([
      { key: 'duree', value: 8 },
      { key: 'prix', value: 1076 },
    ]);
    const terms = facets.facet_terms!;
    expect(terms.filter((t) => t.key === 'destination').map((t) => t.value)).toEqual(expect.arrayContaining(['maroc', 'afrique', 'marrakech']));
    expect(terms.filter((t) => t.key === 'depart').map((t) => t.value)).toEqual(expect.arrayContaining(['paris', 'lyon']));
    expect(terms.find((t) => t.key === 'formule')).toEqual({ key: 'formule', value: 'pension complete', text: 'Pension Complète' });
  });

  it('reads a technical sheet with the same code', () => {
    const facets = extractFacets('Panneau Isover GR32.md', PANEL, MATERIAUX);
    expect(facets.facet_numbers).toEqual([
      { key: 'epaisseur', value: 100 },
      { key: 'conductivite_thermique', value: 0.032 },
    ]);
    expect(facets.facet_terms!.map((t) => t.key)).toEqual(['categorie', 'marque', 'certification']);
  });

  it('gives nothing without fields, or for a document without a header', () => {
    expect(extractFacets('Circuit.md', SHEET, null)).toEqual({});
    expect(extractFacets('Circuit.md', SHEET, [])).toEqual({});
    expect(extractFacets('procedure.pdf', 'Procédure de remboursement.\nÉtape 1 : remplir le formulaire.', VOYAGE)).toEqual({});
  });
});

describe('parseNumber', () => {
  it('reads decimals with a comma and thousands with spaces', () => {
    expect(parseNumber('0,032 W/m.K')).toBe(0.032);
    expect(parseNumber('1 200 kg')).toBe(1200);
    expect(parseNumber('sans')).toBeUndefined();
  });
});

const ask = (c: Partial<QueryCriteria>): QueryCriteria => ({ ...EMPTY_CRITERIA, ...c });

describe('parseCriteria', () => {
  it('keeps filters on known fields only, values for text and bounds for numbers', () => {
    const c = parseCriteria(
      {
        filters: [
          { field: 'destination', values: ['Maroc', ''], min: 3, max: null },
          { field: 'prix', values: ['pas cher'], min: null, max: 800 },
          { field: 'couleur', values: ['rouge'], min: null, max: null },
          { field: 'formule', values: [], min: null, max: null },
        ],
        sort: { field: 'prix', order: 'asc' },
      },
      VOYAGE
    );
    expect(c).toEqual({
      filters: [
        { field: 'destination', values: ['Maroc'], min: null, max: null },
        { field: 'prix', values: [], min: null, max: 800 },
      ],
      sort: { field: 'prix', order: 'asc' },
    });
  });

  it('never sorts on a text field', () => {
    expect(parseCriteria({ filters: [], sort: { field: 'formule', order: 'asc' } }, VOYAGE).sort).toBeNull();
    expect(parseCriteria({ filters: [], sort: { field: 'aucun', order: 'asc' } }, VOYAGE).sort).toBeNull();
    expect(hasCriteria(parseCriteria(undefined, VOYAGE))).toBe(false);
  });
});

describe('criteriaClauses', () => {
  it('also matches the exact value, for a value made of a French stopword (« EN », « DE »)', () => {
    const [clause] = criteriaClauses(ask({ filters: [{ field: 'formule', values: ['EN'], min: null, max: null }] }), VOYAGE);
    expect(JSON.stringify(clause)).toContain('{"term":{"facet_terms.value":"en"}}');
  });

  it('filters places by resolved terms, numbers by range and text by phrase, each on its key', () => {
    const clauses = criteriaClauses(
      ask({
        filters: [
          { field: 'destination', values: ['USA'], min: null, max: null },
          { field: 'prix', values: [], min: null, max: 800 },
          { field: 'formule', values: ['tout compris'], min: null, max: null },
        ],
      }),
      VOYAGE
    );
    // Le pays et les lieux qu'il contient (roadmap V2 P3.30).
    expect(placeQueryTerms('USA')[0]).toBe('etats unis');
    expect(clauses).toEqual([
      {
        nested: {
          path: 'facet_terms',
          ignore_unmapped: true,
          query: { bool: { filter: [{ term: { 'facet_terms.key': 'destination' } }, { terms: { 'facet_terms.value': placeQueryTerms('USA') } }] } },
        },
      },
      {
        nested: {
          path: 'facet_numbers',
          ignore_unmapped: true,
          query: { bool: { filter: [{ term: { 'facet_numbers.key': 'prix' } }, { range: { 'facet_numbers.value': { lte: 800 } } }] } },
        },
      },
      {
        nested: {
          path: 'facet_terms',
          ignore_unmapped: true,
          query: {
            bool: {
              filter: [
                { term: { 'facet_terms.key': 'formule' } },
                {
                  bool: {
                    should: [{ match_phrase: { 'facet_terms.text': 'tout compris' } }, { term: { 'facet_terms.value': 'tout compris' } }],
                    minimum_should_match: 1,
                  },
                },
              ],
            },
          },
        },
      },
    ]);
  });

  it('lets documents without criteria through the hybrid search filter', () => {
    expect(hybridCriteriaFilter(ask({ sort: { field: 'prix', order: 'asc' } }), VOYAGE)).toBeNull();
    const filter = hybridCriteriaFilter(ask({ filters: [{ field: 'destination', values: ['Maroc'], min: null, max: null }] }), VOYAGE) as {
      bool: { should: unknown[] };
    };
    expect(filter.bool.should[0]).toEqual({ bool: { must_not: { exists: { field: 'facet_indexed' } } } });
  });
});

describe('relaxations', () => {
  const filters = [
    { field: 'duree', values: [], min: 7, max: 9 },
    { field: 'destination', values: ['Espagne'], min: null, max: null },
    { field: 'formule', values: ['tout compris'], min: null, max: null },
    { field: 'prix', values: [], min: null, max: 800 },
  ];

  it('drops one criterion at a time first, then several, and always keeps the most important one (P3.17)', () => {
    const steps = relaxations(ask({ filters }), VOYAGE);
    expect(steps.map((s) => s.relaxed)).toEqual([[], ['Durée exacte'], ['Durée'], ['Prix'], ['Formule'], ['Durée', 'Prix'], ['Durée', 'Prix', 'Formule']]);
    expect(steps[1].criteria.filters.find((f) => f.field === 'duree')).toMatchObject({ min: 4, max: 14 });
    expect(steps.every((s) => s.criteria.filters.some((f) => f.field === 'destination'))).toBe(true);
  });

  it('sorts by a dropped budget, closest first', () => {
    const steps = relaxations(ask({ filters: [filters[1], filters[3]] }), VOYAGE);
    expect(steps[1].criteria.sort).toEqual({ field: 'prix', order: 'asc' });
  });

  it('never relaxes a refusal, and does not sort on a dropped range', () => {
    const formule = { field: 'formule', values: ['Logement seul'], min: null, max: null, exclude: ['Pension complète'] };
    const steps = relaxations(ask({ filters: [filters[1], formule, filters[0]] }), VOYAGE);
    expect(steps.slice(1).every((s) => s.criteria.filters.some((f) => f.field === 'formule' && f.exclude?.includes('Pension complète')))).toBe(true);
    expect(steps.find((s) => s.relaxed.join() === 'Durée')?.criteria.sort).toBeNull();
  });

  it('keeps a single criterion as it is', () => {
    expect(relaxations(ask({ filters: [filters[1]] }), VOYAGE)).toHaveLength(1);
  });
});

describe('describeCriteria', () => {
  it('writes the criteria with the names and units of the fields', () => {
    const fields: CatalogField[] = MATERIAUX;
    expect(
      describeCriteria(
        ask({
          filters: [
            { field: 'marque', values: ['Isover', 'Ursa'], min: null, max: null },
            { field: 'epaisseur', values: [], min: 100, max: null },
          ],
          sort: { field: 'prix', order: 'asc' },
        }),
        fields
      )
    ).toBe('Marque : Isover ou Ursa ; Épaisseur : au moins 100 mm ; tri : Prix croissant');
  });
});

describe('excluded values (roadmap V2 P3.17)', () => {
  const raw = { filters: [{ field: 'formule', values: [], exclude: ['Pension complète'], min: null, max: null }], sort: { field: 'aucun', order: 'asc' } };

  it('keeps a filter that only refuses values', () => {
    const c = parseCriteria(raw, VOYAGE);
    expect(c.filters).toEqual([{ field: 'formule', values: [], min: null, max: null, exclude: ['Pension complète'] }]);
    expect(describeCriteria(c, VOYAGE)).toBe('Formule : sauf Pension complète');
  });

  it('turns refused values into a must_not clause, next to the accepted ones', () => {
    const c = parseCriteria(
      { filters: [{ field: 'formule', values: ['Logement seul'], exclude: ['Pension complète'], min: null, max: null }], sort: null },
      VOYAGE
    );
    const clauses = criteriaClauses(c, VOYAGE);
    expect(clauses).toHaveLength(2);
    expect(JSON.stringify(clauses[0])).toContain('Logement seul');
    expect(clauses[1]).toMatchObject({ bool: { must_not: [expect.objectContaining({ nested: expect.anything() })] } });
    expect(JSON.stringify(clauses[1])).toContain('Pension complète');
  });

  it('drops an empty exclude list', () => {
    const c = parseCriteria({ filters: [{ field: 'formule', values: ['Tout compris'], exclude: [], min: null, max: null }] }, VOYAGE);
    expect(c.filters[0]).not.toHaveProperty('exclude');
  });
});

describe('strict bounds (« moins de 3 € »)', () => {
  it('reads strict on a numeric field only', () => {
    const c = parseCriteria(
      { filters: [{ field: 'prix', values: [], exclude: [], min: null, max: 3, strict: true }, { field: 'type', values: ['Circuit'], exclude: [], min: null, max: null, strict: true }] },
      VOYAGE
    );
    expect(c.filters).toEqual([
      { field: 'prix', values: [], min: null, max: 3, strict: true },
      { field: 'type', values: ['Circuit'], min: null, max: null },
    ]);
  });

  it('excludes the bound in the search, and keeps it for an inclusive bound', () => {
    const strict = criteriaClauses(ask({ filters: [{ field: 'prix', values: [], min: 100, max: 3000, strict: true }] }), VOYAGE);
    expect(JSON.stringify(strict)).toContain('{"range":{"facet_numbers.value":{"gt":100,"lt":3000}}}');
    const inclusive = criteriaClauses(ask({ filters: [{ field: 'prix', values: [], min: null, max: 3000 }] }), VOYAGE);
    expect(JSON.stringify(inclusive)).toContain('{"range":{"facet_numbers.value":{"lte":3000}}}');
  });

  it('describes a strict bound as « moins de » or « plus de »', () => {
    expect(describeCriteria(ask({ filters: [{ field: 'prix', values: [], min: null, max: 3, strict: true }] }), VOYAGE)).toContain('moins de 3');
    expect(describeCriteria(ask({ filters: [{ field: 'duree', values: [], min: 7, max: null, strict: true }] }), VOYAGE)).toContain('plus de 7');
    expect(describeCriteria(ask({ filters: [{ field: 'prix', values: [], min: null, max: 3 }] }), VOYAGE)).toContain('au plus 3');
  });
});

describe('strict bounds read as an empty range', () => {
  it('turns « moins de 3 € » read as min 3, max 3 into a strict upper bound', () => {
    const c = parseCriteria({ filters: [{ field: 'prix', values: [], exclude: [], min: 3, max: 3, strict: true }] }, VOYAGE);
    expect(c.filters).toEqual([{ field: 'prix', values: [], min: null, max: 3, strict: true }]);
  });
});

describe('withSuperlativeSort (roadmap V2 P3.29)', () => {
  const fields: CatalogField[] = [
    { key: 'type', label: 'Type', type: 'liste', unit: null, columns: [], examples: [] },
    { key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] },
    { key: 'prix_barre', label: 'Prix barré', type: 'prix', unit: null, columns: [], examples: [] },
  ];
  const none = { filters: [], sort: null };

  it('sorts the whole catalogue by price when the model forgot to', () => {
    expect(withSuperlativeSort(none, "C'est quoi le voyage le moins cher ?", fields).sort).toEqual({ field: 'prix', order: 'asc' });
    expect(withSuperlativeSort(none, 'La plus chère de vos offres', fields).sort).toEqual({ field: 'prix', order: 'desc' });
  });

  it('keeps the sort chosen by the model', () => {
    const chosen = { filters: [], sort: { field: 'prix_barre', order: 'desc' as const } };
    expect(withSuperlativeSort(chosen, 'le moins cher', fields)).toBe(chosen);
  });

  it('leaves other questions and catalogues without a price alone', () => {
    for (const q of ['un voyage pas trop cher', 'est-ce plus cher en été ?', 'quel est le délai ?']) expect(withSuperlativeSort(none, q, fields)).toBe(none);
    expect(withSuperlativeSort(none, 'le moins cher', [fields[0]])).toBe(none);
  });
});
