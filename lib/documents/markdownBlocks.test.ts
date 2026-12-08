import { describe, it, expect } from 'vitest';
import { markdownToPlainText, parseInline, parseMarkdown } from '@/lib/documents/markdownBlocks';

describe('parseInline', () => {
  it('splits bold segments', () => {
    expect(parseInline('Échéance **vendredi** à 15h')).toEqual([
      { text: 'Échéance ', bold: false },
      { text: 'vendredi', bold: true },
      { text: ' à 15h', bold: false },
    ]);
  });

  it('removes links, code and italics but keeps their text', () => {
    expect(parseInline('Voir [le contrat](https://x.fr) et `art. 4` *important*')).toEqual([
      { text: 'Voir le contrat (https://x.fr) et art. 4 important', bold: false },
    ]);
  });
});

describe('parseMarkdown', () => {
  it('recognises headings, paragraphs and lists', () => {
    const blocks = parseMarkdown('# Compte rendu\n\nPremière ligne\nsuite du paragraphe\n\n- point un\n- [x] point deux\n2. étape');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'bullet', 'bullet', 'bullet']);
    expect(blocks[1]).toEqual({ type: 'paragraph', runs: [{ text: 'Première ligne suite du paragraphe', bold: false }] });
    expect(blocks[4]).toMatchObject({ ordered: true, index: 2 });
  });

  it('caps heading levels at 3 and turns table rows into lines', () => {
    const blocks = parseMarkdown('#### Détail\n| Tâche | Échéance |\n|---|---|\n| Relancer | jeudi |');
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 3 });
    expect(blocks.slice(1).map((b) => (b.type === 'paragraph' ? b.runs[0].text : ''))).toEqual([
      'Tâche — Échéance',
      'Relancer — jeudi',
    ]);
  });
});

describe('markdownToPlainText', () => {
  it('keeps list markers and drops formatting', () => {
    expect(markdownToPlainText('## Points\n- **Budget** validé\n1. Envoyer')).toBe('Points\n- Budget validé\n1. Envoyer');
  });

  it('keeps heading markers for indexing, so the chunker can split by section', () => {
    expect(markdownToPlainText('## Points\n- **Budget** validé', { keepHeadings: true })).toBe('## Points\n- Budget validé');
  });
});
