import { describe, it, expect } from 'vitest';
import { parseMarkdown, splitChatTables } from '@/lib/documents/markdownBlocks';

// Tableaux (item 86) : affichés dans le chat et dessinés dans les exports.
describe('splitChatTables', () => {
  it('separates the text and the table of an answer', () => {
    const segments = splitChatTables('Voici le tableau :\n\n| Année | Jours |\n|---|---:|\n| 2025 | 12 |\n| 2026 | 10 |\n\nTotal : 22');
    expect(segments).toEqual([
      { type: 'text', text: 'Voici le tableau :\n' },
      { type: 'table', header: ['Année', 'Jours'], rows: [['2025', '12'], ['2026', '10']] },
      { type: 'text', text: '\nTotal : 22' },
    ]);
  });

  it('leaves a line with pipes but no separator as text', () => {
    expect(splitChatTables('| pas un tableau |')).toEqual([{ type: 'text', text: '| pas un tableau |' }]);
  });
});

describe('parseMarkdown with tables', () => {
  it('keeps a table as one block for the exports', () => {
    const blocks = parseMarkdown('# Absences\n\n| Mois | Jours |\n| --- | --- |\n| 2026-08 | **1** |', { tables: true });
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'table']);
    const table = blocks[1];
    if (table.type !== 'table') throw new Error('table attendu');
    expect(table.header.map((c) => c[0].text)).toEqual(['Mois', 'Jours']);
    expect(table.rows[0][1]).toEqual([{ text: '1', bold: true }]);
  });
});
