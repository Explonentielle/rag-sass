import { describe, expect, it } from 'vitest';
import { availabilityField, availableFirst, stockRank } from '@/lib/catalog/stock';
import { CATALOG_PRESETS } from '@/lib/catalog/catalogFields';

describe('stockRank', () => {
  it('reads the usual wordings, « indisponible » before « disponible »', () => {
    expect(stockRank('En stock')).toBe(0);
    expect(stockRank('Disponible')).toBe(0);
    expect(stockRank('Dernières places')).toBe(0);
    expect(stockRank('in stock')).toBe(0);
    expect(stockRank('Épuisé')).toBe(2);
    expect(stockRank('Indisponible')).toBe(2);
    expect(stockRank('Rupture de stock')).toBe(2);
    expect(stockRank('Complet')).toBe(2);
    expect(stockRank('Sur commande')).toBe(1);
    expect(stockRank(null)).toBe(1);
  });
});

describe('availableFirst', () => {
  it('keeps the search order within each group', () => {
    const items = [
      { id: 'a', s: 'Épuisé' },
      { id: 'b', s: 'En stock' },
      { id: 'c', s: null },
      { id: 'd', s: 'En stock' },
    ];
    expect(availableFirst(items, (i) => i.s).map((i) => i.id)).toEqual(['b', 'd', 'c', 'a']);
  });
});

describe('availabilityField', () => {
  it('finds the availability field of a preset, none without one', () => {
    expect(availabilityField(CATALOG_PRESETS.find((p) => p.id === 'catalogue')!.fields)?.key).toBe('disponibilite');
    expect(availabilityField([])).toBeNull();
  });
});
