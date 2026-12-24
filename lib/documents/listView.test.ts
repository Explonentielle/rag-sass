// Tests pour lib/documents/listView.ts : recherche, taille et numéro de page des listes de l'onglet Connaissances.

import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_PAGE_SIZE, containsPattern, pageCount, pageRange, parseListView } from './listView';

describe('parseListView', () => {
  it('shows 25 lines by default, and only the proposed sizes', () => {
    expect(parseListView({})).toEqual({ query: '', page: 1, size: DEFAULT_LIST_PAGE_SIZE });
    expect(parseListView({ size: '1000' }).size).toBe(1000);
    expect(parseListView({ size: '100' }).size).toBe(100);
    expect(parseListView({ size: '50' }).size).toBe(50);
    expect(parseListView({ size: '5000' }).size).toBe(25);
    expect(parseListView({ size: 'abc' }).size).toBe(25);
  });

  it('keeps a page number of at least 1 and a short trimmed search', () => {
    expect(parseListView({ page: '3' }).page).toBe(3);
    expect(parseListView({ page: '-2' }).page).toBe(1);
    expect(parseListView({ page: '2.7' }).page).toBe(2);
    expect(parseListView({ query: `  ${'a'.repeat(150)} ` }).query).toHaveLength(100);
  });
});

describe('containsPattern', () => {
  it('searches the typed text as is', () => {
    expect(containsPattern('conte')).toBe('%conte%');
    expect(containsPattern('50%_x')).toBe('%50\\%\\_x%');
  });
});

describe('pageRange and pageCount', () => {
  it('reads the right lines and counts at least one page', () => {
    expect(pageRange({ page: 1, size: 50 })).toEqual([0, 49]);
    expect(pageRange({ page: 3, size: 100 })).toEqual([200, 299]);
    expect(pageCount(8056, 50)).toBe(162);
    expect(pageCount(0, 50)).toBe(1);
  });
});
