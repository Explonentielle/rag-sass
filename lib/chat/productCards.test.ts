// Tests pour lib/chat/productCards.ts : vignettes produit des fiches citées par une réponse.

import { describe, expect, it, vi } from 'vitest';
import type { RetrievedChunk } from '@/lib/rag/elasticsearch';
import { createProductCardsSender, productCards, type ProductCard } from './productCards';

const chunk = (filename: string, lines: string[], card = true): RetrievedChunk => ({
  content: `Document : ${filename.replace('.md', '')}\n# ${filename.replace('.md', '')}\n\n${lines.join('\n')}`,
  document_id: filename,
  document_filename: filename,
  chunk_index: 0,
  score: 1,
  card,
});

describe('productCards', () => {
  const maroc = chunk('Circuit Maroc.md', [
    '- Prix barré : 1 290 €',
    '- Prix : 1 190 €',
    '- Disponibilité : disponible',
    '- Lien : https://agence.fr/maroc',
    '- Image : https://agence.fr/maroc.jpg, https://agence.fr/fes.jpg',
  ]);
  const plaque = chunk('Plaque BA13.md', ['- Prix HT : 8,60 €', '- Stock : En stock', '- Image : https://negoce.fr/ba13.svg']);

  it('builds a card for each cited sheet, in the order of the sources', () => {
    expect(productCards([plaque, maroc], ['Circuit Maroc.md', 'Plaque BA13.md'])).toEqual([
      {
        title: 'Circuit Maroc',
        url: 'https://agence.fr/maroc',
        images: ['https://agence.fr/maroc.jpg', 'https://agence.fr/fes.jpg'],
        price: '1 190 €',
        availability: 'disponible',
      },
      { title: 'Plaque BA13', url: null, images: ['https://negoce.fr/ba13.svg'], price: '8,60 €', availability: 'En stock' },
    ]);
  });

  // Démo matériaux, 2026-12-21 : la carte d'un produit en rupture passait en premier, avant la solution conseillée.
  it('follows the order of the answer and puts unavailable products last', () => {
    const fibre = chunk('Fibre de bois 200 mm.md', ['- Prix HT : 37,60 €', '- Stock : Rupture', '- Image : https://negoce.fr/fb.svg']);
    const laine = chunk('Laine à souffler.md', ['- Prix HT : 21,50 €', '- Stock : En stock', '- Image : https://negoce.fr/laine.svg']);
    const answer = 'Je vous conseille la Plaque BA13, puis la laine à souffler. La Fibre de bois 200 mm est en rupture.';
    const cards = productCards([fibre, laine, plaque], ['Fibre de bois 200 mm.md', 'Laine à souffler.md', 'Plaque BA13.md'], answer);
    expect(cards.map((c) => c.title)).toEqual(['Plaque BA13', 'Laine à souffler', 'Fibre de bois 200 mm']);
  });

  it('skips guides, uncited sheets, sheets without link nor image, and unsafe addresses', () => {
    const guide = chunk('Conditions de vente.md', ['- Lien : https://agence.fr/cgv'], false);
    const bare = chunk('Séjour Crète.md', ['- Prix : 990 €']);
    const unsafe = chunk('Piège.md', ['- Lien : javascript:alert(1)', '- Image : data:image/png;base64,AAA']);
    expect(productCards([guide, bare, unsafe, maroc], ['Conditions de vente.md', 'Séjour Crète.md', 'Piège.md'])).toEqual([]);
  });
});

describe('createProductCardsSender (roadmap V2 P3.31)', () => {
  const card = (title: string): ProductCard => ({ title, url: null, images: [], price: null, availability: null });
  const [a, b] = [card('a'), card('b')];

  it('sends the cards early, then again only when the answer changes their order', async () => {
    const enabled = vi.fn(async () => true);
    const send = vi.fn();
    const sender = createProductCardsSender(enabled, send);
    await sender([a, b]);
    await sender([a, b]);
    expect(send).toHaveBeenCalledTimes(1);
    await sender([b, a]);
    expect(send).toHaveBeenLastCalledWith([b, a]);
    expect(enabled).toHaveBeenCalledTimes(1);
  });

  it('removes cards shown early when none is left at the end', async () => {
    const send = vi.fn();
    const sender = createProductCardsSender(async () => true, send);
    await sender([a]);
    await sender([]);
    expect(send.mock.calls).toEqual([[[a]], [[]]]);
  });

  it('sends nothing, and reads no setting, without cards; nothing either when the corpus hides them', async () => {
    const enabled = vi.fn(async () => false);
    const send = vi.fn();
    const sender = createProductCardsSender(enabled, send);
    await sender([]);
    expect(enabled).not.toHaveBeenCalled();
    await sender([a]);
    await sender([b, a]);
    expect(send).not.toHaveBeenCalled();
  });
});
