import { describe, expect, it } from 'vitest';
import { DEMO_SHOPS, demoProductGroups, findDemoProduct } from './demoCatalogs';

describe('demoProductGroups', () => {
  it('lists every product of a demo once, grouped, with its product page', () => {
    const groups = demoProductGroups('comptoir-verdel');
    const products = groups.flatMap((g) => g.products);
    expect(products).toHaveLength(DEMO_SHOPS['comptoir-verdel'].rows.length);
    expect(new Set(groups.map((g) => g.label)).size).toBe(groups.length);
    const first = DEMO_SHOPS['comptoir-verdel'].rows[0];
    expect(products).toContainEqual(expect.objectContaining({ name: first['Nom'], href: `/demos/comptoir-verdel/${first['Référence']}` }));
  });

  it('returns nothing for an unknown demo', () => {
    expect(demoProductGroups('inconnue')).toEqual([]);
    expect(findDemoProduct('inconnue', 'X')).toBeNull();
  });
});
