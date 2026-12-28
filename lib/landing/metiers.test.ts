import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { METIERS } from './metiers';

describe('exemples de la page d’accueil', () => {
  it('remplit les neuf cases du cube, sans doublon', () => {
    expect(METIERS).toHaveLength(9);
    expect(new Set(METIERS.map((m) => m.id)).size).toBe(9);
  });

  it.each(METIERS.map((m) => [m.label, m] as const))('%s : deux produits, des images présentes, un gras bien fermé', (_label, m) => {
    expect(m.products).toHaveLength(2);
    for (const src of [m.image, ...m.products.map((p) => p.image)]) {
      expect(existsSync(join(process.cwd(), 'public', src)), src).toBe(true);
    }
    expect(m.answer.split('**')).toHaveLength(3);
  });

  it('annonce un total juste pour les matériaux', () => {
    const [plaque, enduit] = METIERS.find((m) => m.id === 'materiaux')!.products.map((p) => Number.parseFloat(p.price.replace(',', '.')));
    expect(12 * plaque + 2 * enduit).toBeCloseTo(143, 2);
  });
});
