// Tests pour lib/chat/productCards.ts : vignettes produit des fiches citées par une réponse.

import { describe, expect, it } from 'vitest';
import type { RetrievedChunk } from '@/lib/rag/elasticsearch';
import { productCards } from './productCards';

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

  it('skips guides, uncited sheets, sheets without link nor image, and unsafe addresses', () => {
    const guide = chunk('Conditions de vente.md', ['- Lien : https://agence.fr/cgv'], false);
    const bare = chunk('Séjour Crète.md', ['- Prix : 990 €']);
    const unsafe = chunk('Piège.md', ['- Lien : javascript:alert(1)', '- Image : data:image/png;base64,AAA']);
    expect(productCards([guide, bare, unsafe, maroc], ['Conditions de vente.md', 'Séjour Crète.md', 'Piège.md'])).toEqual([]);
  });
});
