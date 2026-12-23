// Tests pour lib/catalog/catalogAddress.ts : adresse collée dans l'import de catalogue, fichier ou boutique (roadmap V2 P3.18, P3.22).

import { describe, expect, it, vi } from 'vitest';
import { looksLikeHtml, resolveCatalogAddress, UNKNOWN_ADDRESS_ERROR, type CatalogAddressDeps } from './catalogAddress';
import { SHOP_ERRORS } from './shopImport';
import { parseRobots } from '@/lib/connectors/siteLinks';
import type { ShopJsonFetch } from '@/lib/rag/extract';

class SiteError extends Error {}
class RefusedAddress extends Error {}

const SHOPIFY_HOME = '<!DOCTYPE html><html><head><script src="//cdn.shopify.com/s/files/1/theme.js"></script></head><body>Boutique</body></html>';
const WOO_HOME = '<!doctype html><html><body class="home woocommerce-page"><p>Bougies</p></body></html>';
const SHOPIFY_PAGE = { products: [{ id: 1, title: 'Robe', handle: 'robe', variants: [{ price: '49.00', available: true }] }] };

function deps(options: {
  file?: { body: string; contentType: string; url?: string } | Error;
  json?: (url: string) => ShopJsonFetch;
}): CatalogAddressDeps & { fetchFile: ReturnType<typeof vi.fn>; fetchJson: ReturnType<typeof vi.fn> } {
  const fetchFile = vi.fn(async (url: string) => {
    if (options.file instanceof Error) throw options.file;
    const file = options.file ?? { body: '', contentType: '' };
    return { buffer: Buffer.from(file.body), contentType: file.contentType, url: new URL(file.url ?? url) };
  });
  const fetchJson = vi.fn(async (url: string) => (options.json ? options.json(url) : ({ ok: false, reason: 'missing', retryAfterSeconds: null } as ShopJsonFetch)));
  return {
    fetchFile,
    fetchJson,
    userMessage: (err) => (err instanceof RefusedAddress ? err.message : null),
    readRobots: async () => parseRobots(''),
    clock: { now: () => 0, sleep: async () => undefined },
  };
}

describe('resolveCatalogAddress', () => {
  it('keeps a product feed as a file, without probing any shop', async () => {
    const d = deps({ file: { body: '<?xml version="1.0"?><rss><channel><item><title>A</title></item></channel></rss>', contentType: 'application/xml' } });
    const resolved = await resolveCatalogAddress('https://boutique.fr/flux.xml', d);
    expect(resolved).toMatchObject({ kind: 'file', filename: 'flux.xml' });
    expect(d.fetchJson).not.toHaveBeenCalled();
  });

  it('detects a Shopify shop from its home page, at the address reached after redirects', async () => {
    const d = deps({
      file: { body: SHOPIFY_HOME, contentType: 'text/html; charset=utf-8', url: 'https://www.maboutique.fr/' },
      json: (url) => (url.includes('/products.json') ? { ok: true, json: SHOPIFY_PAGE, url: new URL(url), totalPages: null } : { ok: false, reason: 'missing', retryAfterSeconds: null }),
    });
    expect(await resolveCatalogAddress('https://maboutique.myshopify.com', d)).toEqual({
      kind: 'shop',
      source: { platform: 'shopify', url: 'https://www.maboutique.fr/products.json' },
    });
  });

  it('turns a pasted /products.json into a whole-shop import rather than one page', async () => {
    const d = deps({ json: (url) => ({ ok: true, json: SHOPIFY_PAGE, url: new URL(url), totalPages: null }) });
    expect(await resolveCatalogAddress('https://maboutique.fr/products.json', d)).toMatchObject({ kind: 'shop', source: { platform: 'shopify' } });
    expect(d.fetchFile).not.toHaveBeenCalled();
  });

  it('reads a products.json that is not a Shopify shop as a plain JSON file, as before', async () => {
    const d = deps({
      file: { body: '{"products":[{"nom":"A"}]}', contentType: 'application/json' },
      json: (url) => ({ ok: true, json: { products: [{ nom: 'A' }] }, url: new URL(url), totalPages: null }),
    });
    expect(await resolveCatalogAddress('https://api.fournisseur.fr/products.json', d)).toMatchObject({ kind: 'file', filename: 'products.json' });
  });

  it('gives a clear message for a WooCommerce shop whose Store API is off, and for PrestaShop', async () => {
    expect(await resolveCatalogAddress('https://bougies.fr', deps({ file: { body: WOO_HOME, contentType: 'text/html' } }))).toEqual({
      kind: 'error',
      status: 400,
      error: SHOP_ERRORS.wooApiOff,
    });
    const presta = deps({ file: { body: '<html><head><meta name="generator" content="PrestaShop"></head></html>', contentType: 'text/html' } });
    expect(await resolveCatalogAddress('https://outils.fr', presta)).toEqual({ kind: 'error', status: 400, error: SHOP_ERRORS.prestashop });
  });

  it('refuses an ordinary web page instead of importing it as an XML feed', async () => {
    const resolved = await resolveCatalogAddress('https://plombier.fr', deps({ file: { body: '<!DOCTYPE html><html><body>Dépannage</body></html>', contentType: 'text/html' } }));
    expect(resolved).toEqual({ kind: 'error', status: 400, error: UNKNOWN_ADDRESS_ERROR });
  });

  it('still probes a shop whose home page answers with an error, and keeps the old messages otherwise', async () => {
    const shop = deps({
      file: new SiteError('403'),
      json: (url) => (url.includes('/wp-json/') ? { ok: true, json: [{ id: 1, name: 'A', permalink: 'https://b.fr/a', prices: {} }], url: new URL(url), totalPages: 1 } : { ok: false, reason: 'missing', retryAfterSeconds: null }),
    });
    expect(await resolveCatalogAddress('https://b.fr', shop)).toMatchObject({ kind: 'shop', source: { platform: 'woocommerce' } });
    expect(await resolveCatalogAddress('https://b.fr', deps({ file: new SiteError('500') }))).toEqual({
      kind: 'error',
      status: 502,
      error: 'Le flux n’a pas pu être récupéré.',
    });
    const refused = deps({ file: new RefusedAddress('Adresse interne refusée.') });
    expect(await resolveCatalogAddress('http://10.0.0.1', refused)).toEqual({ kind: 'error', status: 400, error: 'Adresse interne refusée.' });
    expect(refused.fetchJson).not.toHaveBeenCalled();
  });
});

describe('looksLikeHtml', () => {
  it('tells a web page from an XML feed', () => {
    expect(looksLikeHtml('text/html', '')).toBe(true);
    expect(looksLikeHtml('', '\n<!DOCTYPE html><html>')).toBe(true);
    expect(looksLikeHtml('application/rss+xml', '<?xml version="1.0"?><rss>')).toBe(false);
  });
});
