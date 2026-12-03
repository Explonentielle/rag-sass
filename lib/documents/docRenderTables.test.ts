import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { renderDocx, renderPdf } from '@/lib/documents/docRender';

// Un tableau enregistré par l'assistant (item 86) devient un vrai tableau
// dans les exports, y compris long (sur plusieurs pages) et avec des cellules
// à renvoyer à la ligne.
const longTable = [
  '# Absences maladie',
  '',
  '| Mois | Jours d’absence | Remarque |',
  '|---|---:|---|',
  ...Array.from({ length: 60 }, (_, i) => `| Mois ${i + 1} | ${i % 3} | ${'texte assez long pour être renvoyé à la ligne '.repeat(2)} |`),
  '',
  'Total : 60',
].join('\n');

describe('exports with tables', () => {
  it('draws a long table in a PDF over several pages', async () => {
    const pdf = await PDFDocument.load(await renderPdf('Absences', longTable));
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });

  it('builds a Word document with a table', async () => {
    const buffer = await renderDocx('Absences', longTable);
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
  });
});
