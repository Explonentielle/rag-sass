// Tests pour components/EmbedUnavailable.tsx : page /embed d'un assistant indisponible (roadmap V2 P6.18).

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import EmbedUnavailable from './EmbedUnavailable';

describe('EmbedUnavailable', () => {
  it('shows only a neutral sentence in a frame placed by hand, never the quota', () => {
    const html = renderToStaticMarkup(<EmbedUnavailable mode="frame" />);
    expect(html).toContain('Cet assistant n’est pas disponible pour le moment.');
    expect(html).not.toMatch(/quota|crédit/i);
  });

  it('shows nothing for the bubble and the search bar, on a transparent page', () => {
    expect(renderToStaticMarkup(<EmbedUnavailable mode="bubble" />)).toBe('<div data-embed-bubble="true" class="hidden"></div>');
    expect(renderToStaticMarkup(<EmbedUnavailable mode="search" />)).toBe('<div data-embed-search="true" class="hidden"></div>');
  });
});
