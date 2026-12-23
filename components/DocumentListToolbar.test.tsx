// Tests pour components/DocumentListToolbar.tsx : recherche, nombre par page et pages d'une liste de Connaissances.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import DocumentListToolbar from './DocumentListToolbar';

const base = {
  baseHref: '/dashboard/chatbots/c1',
  tab: 'connaissances',
  anchor: 'liste-produits',
  names: { query: 'produits', page: 'page', size: 'par' },
  placeholder: 'Chercher un produit par son nom...',
  noun: 'produits',
};

describe('DocumentListToolbar', () => {
  it('offers 50, 100, 200 and 1000 per page, the current size highlighted', () => {
    const html = renderToStaticMarkup(
      <DocumentListToolbar {...base} view={{ query: '', page: 1, size: 50 }} total={8056} shown={50} keep={{}} />
    );
    expect(html).toContain('<span aria-current="true"');
    expect(html).toContain('href="/dashboard/chatbots/c1?tab=connaissances&amp;par=1000#liste-produits"');
    expect(html).toContain('Page 1 sur 162 (50 affichés)');
  });

  it('keeps the search, the size and the other list when changing page', () => {
    const html = renderToStaticMarkup(
      <DocumentListToolbar
        {...base}
        view={{ query: 'conte', page: 2, size: 100 }}
        total={450}
        shown={100}
        keep={{ docs: 'tarifs' }}
      />
    );
    expect(html).toContain('href="/dashboard/chatbots/c1?tab=connaissances&amp;docs=tarifs&amp;produits=conte&amp;page=3&amp;par=100#liste-produits"');
    expect(html).toContain('name="docs" value="tarifs"');
    expect(html).toContain('name="par" value="100"');
    expect(html).toContain('Effacer');
  });

  it('shows no pager when everything fits on one page', () => {
    const html = renderToStaticMarkup(<DocumentListToolbar {...base} view={{ query: '', page: 1, size: 50 }} total={12} shown={12} keep={{}} />);
    expect(html).not.toContain('Suivants');
  });
});
