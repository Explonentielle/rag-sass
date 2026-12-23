// Tests pour lib/catalog/qualityText.ts : adresse de la page d'un produit cité par le compte rendu (roadmap V2 P3.27).

import { describe, expect, it } from 'vitest';
import { exampleText, productPageUrl } from './qualityText';

describe('productPageUrl', () => {
  it('keeps a full http or https address', () => {
    expect(productPageUrl('https://boutique.fr/livre-3')).toBe('https://boutique.fr/livre-3');
    expect(productPageUrl('  http://boutique.fr/a?b=1 ')).toBe('http://boutique.fr/a?b=1');
  });

  it('refuses anything else', () => {
    for (const raw of ['javascript:alert(1)', 'ftp://boutique.fr/a', 'boutique.fr/livre-3', '/livre-3', 'https://', 'https://a.fr/x y', '', null, 42]) {
      expect(productPageUrl(raw)).toBeNull();
    }
    expect(productPageUrl(`https://a.fr/${'x'.repeat(2100)}`)).toBeNull();
  });

  it('leaves the example text unchanged by the new fields', () => {
    expect(exampleText({ row: 5, name: 'Livre 3', value: '', documentId: 'd', url: 'https://a.fr' }, 'ligne')).toBe('ligne 5 « Livre 3 » (vide)');
  });
});
