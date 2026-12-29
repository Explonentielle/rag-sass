import { describe, expect, it } from 'vitest';
import { DEMO_SHOPS, demoProductCard, findDemoProduct } from './demoCatalogs';

describe('catalogues de démonstration', () => {
  it('donne une fiche complète à chaque produit', () => {
    for (const [slug, shop] of Object.entries(DEMO_SHOPS)) {
      for (const row of shop.rows) {
        expect(row[shop.price], row['Nom']).toMatch(/\d/);
        expect(demoProductCard(slug, row['Référence']), row['Nom']).toMatchObject({
          title: row['Nom'],
          price: row[shop.price],
          url: expect.stringContaining(`/demos/${slug}/${row['Référence']}`),
        });
      }
    }
  });

  it('ne renvoie rien pour une boutique ou un produit inconnu', () => {
    expect(findDemoProduct('inconnue', 'X')).toBeNull();
    expect(demoProductCard('comptoir-verdel', 'X')).toBeNull();
  });
});
