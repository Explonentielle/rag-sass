import { describe, expect, it } from 'vitest';
import { numbersIn } from './numbers';

describe('numbersIn', () => {
  it('lit un prix écrit de toutes les façons', () => {
    for (const text of ['1 190 €', '1\u202f190 €', '1190 €', '1 190,00 €', '€1,190', '1.190,00 €']) {
      expect(numbersIn(`Le circuit coûte ${text} par personne.`).has(1190), text).toBe(true);
    }
  });

  it('garde les décimales', () => {
    expect(numbersIn('8,60 € la plaque, lambda 0,035').has(8.6)).toBe(true);
    expect(numbersIn('8,60 € la plaque, lambda 0,035').has(0.035)).toBe(true);
  });

  it('ne confond pas un prix unitaire et un total', () => {
    const found = numbersIn('Le mobil-home coûte 490 € pour la semaine, jusqu’à 6 personnes.');
    expect(found.has(490)).toBe(true);
    expect(found.has(1960)).toBe(false);
  });

  it('sépare deux nombres qui se suivent et lit les nombres en lettres', () => {
    expect(numbersIn('BA13 100 mm').has(100)).toBe(true);
    expect(numbersIn('Nous avons trois croisières.').has(3)).toBe(true);
  });
});
