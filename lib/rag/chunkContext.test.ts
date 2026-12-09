// Tests pour lib/rag/chunkContext.ts : en-tête de contexte répété en tête de chaque segment (item 105).

import { describe, expect, it } from 'vitest';
import { chunkBody, contextHeader, documentCard, documentTitle, stripContextHeader, withContext } from './chunkContext';

const FICHE = `# Circuit Coralia Grand Sud Marocain
- Type : circuit
- Destination : Maghreb > Maroc > Marrakech
- Durée : 8 jours / 7 nuits
- Prix : à partir de 576 € par personne
- Lien de la fiche et de réservation : https://exemple.fr/circuits/146347
## Descriptif
Jour 1 : arrivée à Marrakech.`;

describe('documentTitle', () => {
  it('drops the file extension but keeps a web address whole', () => {
    expect(documentTitle('Circuit Maroc.md')).toBe('Circuit Maroc');
    expect(documentTitle('contrat-2025.pdf')).toBe('contrat-2025');
    expect(documentTitle('https://exemple.fr/tarifs.html')).toBe('https://exemple.fr/tarifs.html');
  });
});

describe('contextHeader', () => {
  it('keeps the title and the key/value lines that open a product sheet', () => {
    const header = contextHeader('Circuit Coralia Grand Sud Marocain.md', FICHE);
    expect(header.split('\n')).toEqual([
      'Document : Circuit Coralia Grand Sud Marocain',
      '- Type : circuit',
      '- Destination : Maghreb > Maroc > Marrakech',
      '- Durée : 8 jours / 7 nuits',
      '- Prix : à partir de 576 € par personne',
      '- Lien de la fiche et de réservation : https://exemple.fr/circuits/146347',
    ]);
  });

  it('is only the title when the document opens with prose', () => {
    expect(contextHeader('rapport.pdf', 'Le présent rapport décrit les résultats de l’année : ils sont bons.\nSuite.')).toBe(
      'Document : rapport'
    );
  });

  it('never grows beyond a short header', () => {
    const many = Array.from({ length: 40 }, (_, i) => `- Clé ${i} : ${'valeur '.repeat(10)}`).join('\n');
    expect(contextHeader('long.md', `# Long\n${many}`).length).toBeLessThanOrEqual(600);
  });
});

describe('stripContextHeader', () => {
  it('gives back the original segments, ready to be merged', () => {
    const header = contextHeader('Note.md', '# Note\n- Auteur : Marie');
    const chunks = ['# Note\n- Auteur : Marie\nPremier.', 'Second.'];
    expect(stripContextHeader(chunks.map((c) => withContext(header, c)))).toEqual(chunks);
  });

  it('leaves segments indexed before the header untouched', () => {
    expect(stripContextHeader(['Ancien segment.', 'Autre.'])).toEqual(['Ancien segment.', 'Autre.']);
  });
});

describe('chunkBody / documentCard', () => {
  const first = `# Circuit Maroc\n- Type : circuit\n- Prix : à partir de 576 €\n- Lien : https://exemple.fr/c?id=1\n## Descriptif\nTexte.`;

  it('removes the context header, and leaves a chunk indexed without one as it is', () => {
    expect(chunkBody(withContext('Document : Circuit Maroc', first))).toBe(first);
    expect(chunkBody(first)).toBe(first);
  });

  it('sums a document up as its title and every key-value line of its header', () => {
    const expected = 'Document : Circuit Maroc\n- Type : circuit\n- Prix : à partir de 576 €\n- Lien : https://exemple.fr/c?id=1';
    expect(documentCard('Circuit Maroc.md', withContext(contextHeader('Circuit Maroc.md', first), first))).toBe(expected);
    expect(documentCard('Circuit Maroc.md', first)).toBe(expected);
  });
});
