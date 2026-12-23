// Tests pour components/CatalogQualityReport.tsx : boutons des produits cités (roadmap V2 P3.27), rendus côté serveur sans navigateur.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CatalogQualityReport from './CatalogQualityReport';
import type { CatalogQualityReport as Report } from '@/types/database';

const report = (examples: Report['issues'][number]['examples']): Report => ({
  rows: 25,
  rowLabel: 'ligne',
  sampled: true,
  issues: [{ kind: 'missing_price', severity: 'high', title: '1 produit(s) sans prix lisible', count: 1, examples, fix: 'Indiquez un montant.' }],
});

describe('CatalogQualityReport', () => {
  it('shows an old report, without links, as before: text only', () => {
    const html = renderToStaticMarkup(<CatalogQualityReport report={report([{ row: 5, name: 'Livre 3', value: '' }])} />);
    expect(html).toContain('<li>ligne 5 « Livre 3 » (vide)</li>');
    expect(html).not.toContain('Page du produit');
    expect(html).not.toContain('Ce que le corpus a lu');
  });

  it('adds the product page and what the corpus read when the report has them', () => {
    const html = renderToStaticMarkup(
      <CatalogQualityReport report={report([{ row: 5, name: 'Livre 3', value: '', documentId: 'doc-3', url: 'https://boutique.fr/livre-3' }])} />
    );
    expect(html).toContain('href="https://boutique.fr/livre-3"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Ce que le corpus a lu');
  });

  it('never links a page that is not http or https, even if a report holds one', () => {
    const html = renderToStaticMarkup(<CatalogQualityReport report={report([{ row: 5, name: 'Livre 3', url: 'javascript:alert(1)', documentId: 'doc-3' }])} />);
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('Page du produit');
    expect(html).toContain('Ce que le corpus a lu');
  });
});
