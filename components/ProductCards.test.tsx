// Tests pour components/ProductCards.tsx : fiches sous une réponse du widget (roadmap V2 P6.42).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProductCard } from '@/lib/chat/productCards';
import ProductCards from './ProductCards';

const products: ProductCard[] = ['Un', 'Deux', 'Trois', 'Quatre'].map((title) => ({ title, url: null, images: [], price: null, availability: null }));

describe('ProductCards', () => {
  it('montre deux fiches dans la bulle, puis un bouton pour les autres, sans défilement de côté', () => {
    const html = renderToStaticMarkup(<ProductCards products={products} />);
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toContain('Voir les 2 autres produits');
    expect(html).not.toContain('overflow-x-auto');
  });

  it('accorde le bouton au singulier et l’omet quand tout est affiché', () => {
    expect(renderToStaticMarkup(<ProductCards products={products.slice(0, 3)} />)).toContain('Voir l’autre produit');
    expect(renderToStaticMarkup(<ProductCards products={products.slice(0, 2)} />)).not.toContain('<button');
  });

  it('montre tout dans la barre de recherche', () => {
    expect(renderToStaticMarkup(<ProductCards products={products} layout="grid" />).match(/<li/g)).toHaveLength(4);
  });
});
