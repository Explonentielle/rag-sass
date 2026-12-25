// Tests du suivi des produits (roadmap V2 P6.34) : totaux, classement et reconnaissance d'un clic.

import { describe, expect, it } from 'vitest';
import { clickedProduct } from './productClick';
import { summarizeProducts } from './productStats';

describe('summarizeProducts', () => {
  it('adds up the days of each product, the most clicked first', () => {
    const rows = [
      { product: 'Rail', shown: 5, clicks: 0 },
      { product: 'Plaque', shown: 2, clicks: 1 },
      { product: 'Plaque', shown: 1, clicks: 2 },
    ];
    expect(summarizeProducts(rows)).toEqual({
      shown: 8,
      clicks: 3,
      top: [{ product: 'Plaque', shown: 3, clicks: 3 }, { product: 'Rail', shown: 5, clicks: 0 }],
    });
  });

  it('is empty without any product', () => {
    expect(summarizeProducts([])).toEqual({ shown: 0, clicks: 0, top: [] });
  });
});

describe('clickedProduct', () => {
  const card = (title: string, url: string | null) => ({ title, url, images: [], price: null, availability: null });
  const products = [card('Sans lien', null), card('Plaque', 'https://negoce.fr'), card('Rail', 'https://negoce.fr/rail?x=1')];

  it('recognises the product of a link, as the browser writes it', () => {
    expect(clickedProduct(products, 'https://negoce.fr/')?.title).toBe('Plaque');
    expect(clickedProduct(products, 'https://negoce.fr/rail?x=1')?.title).toBe('Rail');
  });

  it('ignores any other link', () => {
    expect(clickedProduct(products, 'https://negoce.fr/contact')).toBeNull();
  });
});
