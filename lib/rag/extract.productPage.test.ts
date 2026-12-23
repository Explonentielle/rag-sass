// Tests pour lib/rag/extract.ts : lecture d'une page produit pendant un import de catalogue (roadmap V2 P3.23).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const dnsLookupMock = vi.fn();
vi.mock('node:dns/promises', () => ({ default: { lookup: (...args: unknown[]) => dnsLookupMock(...args) } }));
vi.mock('@/lib/ai/openai', () => ({ transcribeAudio: vi.fn() }));

const { fetchProductPage, productPageContent } = await import('./extract');

const fetchMock = vi.fn();

function response(status: number, headers: Record<string, string>, body = '') {
  return { ok: status >= 200 && status < 300, status, headers: new Map(Object.entries(headers)), text: async () => body } as unknown as Response;
}

const PAGE = `<html><head><title>Parpaing creux 20</title>
<script type="application/ld+json">{"@type":"Product","name":"Parpaing creux 20","brand":{"name":"Béton Ouest"},"offers":{"price":"1.20","priceCurrency":"EUR","availability":"https://schema.org/InStock"}}</script>
</head><body>
<header>Logo, Mon compte, Panier</header>
<nav>Accueil | Gros œuvre | Isolation</nav>
<main><article>
<h1>Parpaing creux 20</h1>
<p>${'Bloc en béton vibré pour murs porteurs et murs de soutènement, posé au mortier ou à la colle. '.repeat(3)}</p>
<table><tr><th>Poids</th><td>18 kg</td></tr><tr><th>Dimensions</th><td>50 x 20 x 20 cm</td></tr></table>
<ul><li>Norme NF EN 771-3</li><li>Classe de résistance B40</li></ul>
</article></main>
<footer>Mentions légales, CGV, Plan du site</footer>
</body></html>`;

describe('productPageContent', () => {
  it('keeps the main text as lines, with table rows as « key : value », and the JSON-LD product lines', () => {
    const { lines, productLines } = productPageContent(PAGE, 'https://boutique.fr/p/parpaing-20');
    expect(lines.join('\n')).toContain('Bloc en béton vibré');
    expect(lines).toContain('Poids : 18 kg');
    expect(lines).toContain('Dimensions : 50 x 20 x 20 cm');
    expect(lines).toContain('Norme NF EN 771-3');
    expect(lines.join('\n')).not.toMatch(/Mentions légales|Mon compte|Isolation/);
    expect(productLines).toContain('- Marque : Béton Ouest');
    expect(productLines).toContain('- Disponibilité : En stock');
  });

  it('falls back to the page body without menus nor footer when Readability finds no article', () => {
    const html = '<html><body><nav>Menu du site</nav><div>Couleur : rouge</div><div>Matière : chêne massif</div><footer>Pied de page</footer></body></html>';
    const { lines } = productPageContent(html, 'https://boutique.fr/p/1');
    expect(lines).toEqual(expect.arrayContaining(['Couleur : rouge', 'Matière : chêne massif']));
    expect(lines.join('\n')).not.toMatch(/Menu du site|Pied de page/);
  });
});

describe('fetchProductPage', () => {
  beforeEach(() => {
    dnsLookupMock.mockReset();
    dnsLookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads a public HTML page, following a redirect within the same site (www or not)', async () => {
    fetchMock
      .mockResolvedValueOnce(response(301, { location: 'https://www.boutique.fr/p/1' }))
      .mockResolvedValueOnce(response(200, { 'content-type': 'text/html' }, '<p>ok</p>'));
    const read = await fetchProductPage('https://boutique.fr/p/1');
    expect(read).toMatchObject({ ok: true, html: '<p>ok</p>' });
    expect(read.ok && read.url.hostname).toBe('www.boutique.fr');
  });

  it('does not follow a redirect to another site', async () => {
    fetchMock.mockResolvedValueOnce(response(302, { location: 'https://autre-site.fr/p/1' }));
    expect(await fetchProductPage('https://boutique.fr/p/1')).toEqual({ ok: false, reason: 'other_site', retryAfterSeconds: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('classifies 429, 404, 5xx, non-HTML and network errors without throwing', async () => {
    fetchMock.mockResolvedValueOnce(response(429, { 'retry-after': '7' }));
    expect(await fetchProductPage('https://boutique.fr/p/1')).toEqual({ ok: false, reason: 'rate_limited', retryAfterSeconds: 7 });
    fetchMock.mockResolvedValueOnce(response(404, {}));
    expect(await fetchProductPage('https://boutique.fr/p/2')).toMatchObject({ ok: false, reason: 'missing' });
    fetchMock.mockResolvedValueOnce(response(503, {}));
    expect(await fetchProductPage('https://boutique.fr/p/3')).toMatchObject({ ok: false, reason: 'unavailable' });
    fetchMock.mockResolvedValueOnce(response(200, { 'content-type': 'application/pdf' }));
    expect(await fetchProductPage('https://boutique.fr/p/4.pdf')).toMatchObject({ ok: false, reason: 'not_html' });
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));
    expect(await fetchProductPage('https://boutique.fr/p/5')).toMatchObject({ ok: false, reason: 'unavailable' });
  });

  it('keeps the SSRF guard: an internal address is never fetched', async () => {
    dnsLookupMock.mockResolvedValueOnce([{ address: '10.0.0.5', family: 4 }]);
    expect(await fetchProductPage('https://interne.boutique.fr/p/1')).toMatchObject({ ok: false });
    expect(await fetchProductPage('http://169.254.169.254/latest/meta-data/')).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
