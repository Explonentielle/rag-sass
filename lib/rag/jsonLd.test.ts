import { describe, expect, it } from 'vitest';
import { productLinesFromHtml } from '@/lib/rag/jsonLd';

const page = (json: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(json)}</script></head><body></body></html>`;

describe('productLinesFromHtml (roadmap V2 P3.6)', () => {
  it('reads a schema.org Product with its offer', () => {
    const lines = productLinesFromHtml(
      page({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Rail R48 3 m',
        sku: 'NB-OSS-R48',
        brand: { '@type': 'Brand', name: 'Ossalis' },
        offers: { '@type': 'Offer', price: '3.10', priceCurrency: 'EUR', availability: 'https://schema.org/InStock' },
      })
    );
    expect(lines).toEqual(['- Nom : Rail R48 3 m', '- Référence : NB-OSS-R48', '- Marque : Ossalis', '- Prix : 3,10 €', '- Disponibilité : En stock']);
  });

  it('finds a product inside a @graph and ignores broken blocks', () => {
    const html = '<script type="application/ld+json">{ broken</script>' + page({ '@graph': [{ '@type': 'WebPage' }, { '@type': ['Product'], name: 'Vis', offers: [{ price: 12 }] }] });
    expect(productLinesFromHtml(html)).toEqual(['- Nom : Vis', '- Prix : 12 €']);
  });

  it('returns nothing without a product', () => {
    expect(productLinesFromHtml(page({ '@type': 'Organization', name: 'Négoce' }))).toEqual([]);
    expect(productLinesFromHtml('<p>Bonjour</p>')).toEqual([]);
  });
});
