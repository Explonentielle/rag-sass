import { describe, expect, it } from 'vitest';
import { containsPattern, hasActiveFilters, libraryHref, parseLibraryFilters } from '@/lib/documents/libraryFilters';

const CORPUS = ['c1', 'c2'];

describe('parseLibraryFilters', () => {
  it('lit la recherche, le corpus, l’état et la page', () => {
    expect(parseLibraryFilters({ q: '  tarifs ', corpus: 'c2', etat: 'illisibles', page: '3' }, CORPUS)).toEqual({
      query: 'tarifs',
      corpusId: 'c2',
      state: 'illisibles',
      page: 3,
      size: 25,
    });
  });

  it('lit le nombre de lignes par page, 25 par défaut', () => {
    expect(parseLibraryFilters({ par: '100' }, CORPUS).size).toBe(100);
    expect(parseLibraryFilters({ par: '7' }, CORPUS).size).toBe(25);
    expect(libraryHref('/dashboard/documents', { query: '', corpusId: null, state: null, page: 2, size: 100 })).toBe('/dashboard/documents?page=2&par=100');
  });

  it('ignore un corpus d’une autre organisation et un état inconnu', () => {
    const f = parseLibraryFilters({ corpus: 'autre', etat: 'supprimes' }, CORPUS);
    expect(f.corpusId).toBeNull();
    expect(f.state).toBeNull();
  });

  it('ramène une page invalide à la première', () => {
    for (const page of ['0', '-2', 'abc', '', undefined]) {
      expect(parseLibraryFilters({ page }, CORPUS).page).toBe(1);
    }
    expect(parseLibraryFilters({ page: '2.7' }, CORPUS).page).toBe(2);
  });

  it('prend la première valeur d’un paramètre répété et coupe une recherche trop longue', () => {
    expect(parseLibraryFilters({ q: ['a', 'b'] }, CORPUS).query).toBe('a');
    expect(parseLibraryFilters({ q: 'x'.repeat(300) }, CORPUS).query).toHaveLength(100);
  });
});

describe('containsPattern', () => {
  it('échappe les caractères spéciaux de LIKE', () => {
    expect(containsPattern('100%_a\\b')).toBe('%100\\%\\_a\\\\b%');
  });
});

describe('libraryHref', () => {
  const base = '/dashboard/documents';

  it('omet les filtres vides et la première page', () => {
    expect(libraryHref(base, { query: '', corpusId: null, state: null, page: 1 })).toBe(base);
  });

  it('garde les filtres en changeant de page', () => {
    const f = { query: 'plaque ba13', corpusId: 'c1', state: 'prets' as const, page: 1 };
    expect(libraryHref(base, f, 2)).toBe(`${base}?q=plaque+ba13&corpus=c1&etat=prets&page=2`);
    expect(hasActiveFilters(f)).toBe(true);
  });
});
