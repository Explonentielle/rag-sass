// Tests pour lib/catalog/shopImport.ts : import direct d'une boutique Shopify ou WooCommerce par son adresse (roadmap V2 P3.22).

import { describe, expect, it } from 'vitest';
import {
  detectShop,
  isShopifyPayload,
  isWooPayload,
  MAX_RATE_LIMIT_RETRIES,
  readShopCatalog,
  readShopPointer,
  SHOP_ERRORS,
  shopFilename,
  shopifyRows,
  shopMarker,
  shopPageUrl,
  shopPointer,
  shopSourceFromUrl,
  wooRows,
  type ShopDeps,
} from './shopImport';
import { catalogProducts, parseCatalog } from '@/lib/catalog/parseCatalog';
import { detectCatalogFields } from '@/lib/catalog/detectFields';
import { detectColumns } from '@/lib/catalog/parseCatalog';
import { parseRobots } from '@/lib/connectors/siteLinks';
import type { ShopJsonFetch } from '@/lib/rag/extract';

// Réponse réaliste de /products.json (champs réels de Shopify, valeurs inventées).
function shopifyProduct(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    title: `T-shirt coton bio ${id}`,
    handle: `t-shirt-coton-bio-${id}`,
    body_html: '<p>T-shirt en <strong>coton biologique</strong> &amp; teinture végétale.</p><ul><li>Coupe droite</li><li>Lavable à 30°</li></ul>',
    published_at: '2026-11-02T10:00:00+01:00',
    vendor: 'Atelier Nord',
    product_type: 'T-shirts',
    tags: ['bio', 'été'],
    variants: [
      { id: id * 10 + 1, title: 'Rouge / M', option1: 'Rouge', option2: 'M', sku: `TS${id}-RM`, available: true, price: '19.90', compare_at_price: '25.00' },
      { id: id * 10 + 2, title: 'Rouge / L', option1: 'Rouge', option2: 'L', sku: `TS${id}-RL`, available: false, price: '21.00', compare_at_price: null },
      { id: id * 10 + 3, title: 'Bleu / M', option1: 'Bleu', option2: 'M', sku: `TS${id}-BM`, available: true, price: '19.90', compare_at_price: '25.00' },
    ],
    images: [
      { id: 1, src: `https://cdn.shopify.com/s/files/1/ts-${id}-rouge.jpg`, position: 1 },
      { id: 2, src: `https://cdn.shopify.com/s/files/1/ts-${id}-bleu.jpg`, position: 2 },
    ],
    options: [
      { name: 'Couleur', position: 1, values: ['Rouge', 'Bleu'] },
      { name: 'Taille', position: 2, values: ['M', 'L'] },
    ],
    ...overrides,
  };
}

// Produit réaliste de la Store API WooCommerce (prix en unités mineures).
function wooProduct(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    name: `Bougie parfumée n&#176; ${id} &#8211; figue`,
    slug: `bougie-${id}`,
    type: 'simple',
    permalink: `https://bougies.fr/produit/bougie-${id}/`,
    sku: `BG-${id}`,
    short_description: '<p>Cire de soja, 40 heures.</p>',
    description: '<p>Bougie coulée à la main.</p><p>Mèche en coton.</p>',
    on_sale: true,
    prices: {
      price: '1990',
      regular_price: '2490',
      sale_price: '1990',
      price_range: null,
      currency_code: 'EUR',
      currency_symbol: '€',
      currency_minor_unit: 2,
    },
    images: [{ id: 5, src: `https://bougies.fr/wp-content/uploads/bougie-${id}.jpg`, thumbnail: 'x', alt: '' }],
    categories: [{ id: 1, name: 'Bougies', slug: 'bougies' }],
    tags: [{ id: 2, name: 'Fait main', slug: 'fait-main' }],
    attributes: [{ id: 3, name: 'Parfum', taxonomy: 'pa_parfum', has_variations: false, terms: [{ id: 9, name: 'Figue', slug: 'figue' }] }],
    is_in_stock: true,
    is_on_backorder: false,
    ...overrides,
  };
}

function ok(json: unknown, totalPages: number | null = null): ShopJsonFetch {
  return { ok: true, json, url: new URL('https://boutique.fr/'), totalPages };
}

function fakeDeps(handler: (url: string) => ShopJsonFetch, robots = '') {
  const calls: string[] = [];
  const sleeps: number[] = [];
  let now = 0;
  const deps: ShopDeps = {
    fetchJson: async (url) => (calls.push(url), handler(url)),
    readRobots: async () => parseRobots(robots),
    clock: { now: () => now, sleep: async (ms) => void (sleeps.push(ms), (now += ms)) },
  };
  return { deps, calls, sleeps };
}

function page(url: string): number {
  return Number(new URL(url).searchParams.get('page'));
}

describe('shopSourceFromUrl', () => {
  it('recognises a Shopify products.json and a Store API address, without their parameters', () => {
    expect(shopSourceFromUrl('https://boutique.fr/products.json?limit=30')).toEqual({ platform: 'shopify', url: 'https://boutique.fr/products.json' });
    expect(shopSourceFromUrl('https://boutique.fr/collections/all/products.json')).toEqual({
      platform: 'shopify',
      url: 'https://boutique.fr/collections/all/products.json',
    });
    expect(shopSourceFromUrl('https://bougies.fr/wp-json/wc/store/products/')).toEqual({
      platform: 'woocommerce',
      url: 'https://bougies.fr/wp-json/wc/store/v1/products',
    });
    expect(shopSourceFromUrl('https://boutique.fr/')).toBeNull();
    expect(shopSourceFromUrl('https://boutique.fr/flux.xml')).toBeNull();
    expect(shopSourceFromUrl('ftp://boutique.fr/products.json')).toBeNull();
  });

  it('builds page addresses with each platform maximum page size', () => {
    expect(shopPageUrl({ platform: 'shopify', url: 'https://b.fr/products.json' }, 3)).toBe('https://b.fr/products.json?limit=250&page=3');
    expect(shopPageUrl({ platform: 'woocommerce', url: 'https://b.fr/wp-json/wc/store/v1/products' }, 2)).toBe(
      'https://b.fr/wp-json/wc/store/v1/products?per_page=100&page=2'
    );
  });

  it('names the import after the shop, as a JSON catalogue', () => {
    expect(shopFilename({ platform: 'woocommerce', url: 'https://bougies.fr/wp-json/wc/store/v1/products' })).toBe('Boutique WooCommerce bougies.fr.json');
  });
});

describe('shop pointer file', () => {
  it('round-trips the shop and ignores a real catalogue file', () => {
    const source = { platform: 'shopify' as const, url: 'https://boutique.fr/products.json' };
    expect(readShopPointer(shopPointer(source))).toEqual(source);
    expect(readShopPointer(Buffer.from(JSON.stringify({ products: [{ title: 'x' }] })))).toBeNull();
    expect(readShopPointer(Buffer.from('nom;prix\nA;1\n'))).toBeNull();
  });

  it('refuses a pointer whose address does not match its platform', () => {
    const forged = Buffer.from(JSON.stringify({ corpus_ai_shop: { platform: 'woocommerce', url: 'https://boutique.fr/products.json' } }));
    expect(readShopPointer(forged)).toBeNull();
  });
});

describe('shopifyRows', () => {
  it('flattens one product per row: price range, crossed price, availability, options, SKUs, variants, HTML removed', () => {
    const [row] = shopifyRows([shopifyProduct(1)], 'https://boutique.fr');
    expect(row).toMatchObject({
      id: '1',
      Titre: 'T-shirt coton bio 1',
      Lien: 'https://boutique.fr/products/t-shirt-coton-bio-1',
      Image: 'https://cdn.shopify.com/s/files/1/ts-1-rouge.jpg, https://cdn.shopify.com/s/files/1/ts-1-bleu.jpg',
      Marque: 'Atelier Nord',
      Catégorie: 'T-shirts',
      Étiquettes: 'bio, été',
      Prix: '19,90',
      'Prix maximum': '21,00',
      'Prix barré': '25,00',
      Disponibilité: 'En stock',
      Couleur: 'Rouge, Bleu',
      Taille: 'M, L',
      Référence: 'TS1-RM, TS1-RL, TS1-BM',
    });
    expect(row.Description).toBe('T-shirt en coton biologique & teinture végétale.\n- Coupe droite\n- Lavable à 30°');
    expect(row.Variantes).toBe('Rouge / M : 19,90, en stock ; Rouge / L : 21,00, épuisé ; Bleu / M : 19,90, en stock');
  });

  it('skips the default single option and marks a product with no available variant as sold out', () => {
    const [row] = shopifyRows(
      [
        shopifyProduct(2, {
          tags: 'cadeau, noël',
          variants: [{ id: 1, title: 'Default Title', sku: '', available: false, price: '12.00', compare_at_price: null }],
          options: [{ name: 'Title', values: ['Default Title'] }],
        }),
      ],
      'https://boutique.fr'
    );
    expect(row.Disponibilité).toBe('Épuisé');
    expect(row.Prix).toBe('12,00');
    expect(row).not.toHaveProperty('Title');
    expect(row).not.toHaveProperty('Variantes');
    expect(row).not.toHaveProperty('Prix maximum');
    expect(row).not.toHaveProperty('Référence');
    expect(row.Étiquettes).toBe('cadeau, noël');
  });

  it('gives catalogue rows the import already understands: key, title, link, image, filterable price and availability', () => {
    const rows = shopifyRows([shopifyProduct(1), shopifyProduct(2)], 'https://boutique.fr');
    const parsed = parseCatalog(Buffer.from(JSON.stringify({ products: rows })), 'json');
    expect(detectColumns(parsed)).toMatchObject({ title: 'Titre', url: 'Lien', image: 'Image', key: 'id', description: 'Description' });
    const { products } = catalogProducts(parsed);
    expect(products.map((p) => p.key)).toEqual(['1', '2']);
    expect(products[0].url).toBe('https://boutique.fr/products/t-shirt-coton-bio-1');
    expect(products[0].markdown).toContain('- Prix : 19,90');
    expect(products[0].markdown).not.toContain('<p>');
    const fields = detectCatalogFields(parsed, detectColumns(parsed));
    expect(fields.find((f) => f.label === 'Prix')?.type).toBe('prix');
    expect(fields.map((f) => f.label)).toEqual(expect.arrayContaining(['Disponibilité', 'Couleur', 'Taille']));
  });
});

describe('wooRows', () => {
  it('converts minor units, keeps the regular price as crossed price, decodes entities and strips HTML', () => {
    const [row] = wooRows([wooProduct(7)]);
    expect(row).toMatchObject({
      id: '7',
      Titre: 'Bougie parfumée n° 7 – figue',
      Lien: 'https://bougies.fr/produit/bougie-7/',
      Image: 'https://bougies.fr/wp-content/uploads/bougie-7.jpg',
      Prix: '19,90 €',
      'Prix barré': '24,90 €',
      Disponibilité: 'En stock',
      Catégorie: 'Bougies',
      Étiquettes: 'Fait main',
      Parfum: 'Figue',
      Référence: 'BG-7',
    });
    expect(row.Description).toBe('Cire de soja, 40 heures.\n\nBougie coulée à la main.\nMèche en coton.');
  });

  it('reads a variable product price range, another currency, and backorder or sold-out stock', () => {
    const variable = wooProduct(8, {
      on_sale: false,
      prices: { price: '1500', regular_price: '1500', price_range: { min_amount: '1500', max_amount: '3500' }, currency_code: 'CHF', currency_minor_unit: 2 },
      is_in_stock: false,
      is_on_backorder: true,
    });
    const soldOut = wooProduct(9, { is_in_stock: false, is_on_backorder: false, prices: { price: '500', currency_code: 'EUR', currency_minor_unit: 0 } });
    const [a, b] = wooRows([variable, soldOut]);
    expect(a).toMatchObject({ Prix: '15,00 CHF', 'Prix maximum': '35,00 CHF', Disponibilité: 'En réapprovisionnement' });
    expect(a).not.toHaveProperty('Prix barré');
    expect(b).toMatchObject({ Prix: '500,00 €', Disponibilité: 'Épuisé' });
  });
});

describe('payload shapes and markers', () => {
  it('recognises each platform response, empty catalogues included', () => {
    expect(isShopifyPayload({ products: [shopifyProduct(1)] })).toBe(true);
    expect(isShopifyPayload({ products: [] })).toBe(true);
    expect(isShopifyPayload({ products: [{ title: 'Un produit', price: 3 }] })).toBe(false);
    expect(isWooPayload([wooProduct(1)])).toBe(true);
    expect(isWooPayload([])).toBe(true);
    expect(isWooPayload({ code: 'rest_no_route' })).toBe(false);
  });

  it('spots the platform in a home page', () => {
    expect(shopMarker('<script src="//cdn.shopify.com/s/files/theme.js"></script>')).toBe('shopify');
    expect(shopMarker('<body class="home woocommerce-js">')).toBe('woocommerce');
    expect(shopMarker('<meta name="generator" content="PrestaShop">')).toBe('prestashop');
    expect(shopMarker('<html><body>Plombier à Nantes</body></html>')).toBeNull();
  });
});

describe('readShopCatalog', () => {
  const shopify = { platform: 'shopify' as const, url: 'https://boutique.fr/products.json' };
  const woo = { platform: 'woocommerce' as const, url: 'https://bougies.fr/wp-json/wc/store/v1/products' };

  it('reads every Shopify page until an empty one, 2 requests per second at most, reporting progress', async () => {
    const pages: Record<number, unknown[]> = { 1: [shopifyProduct(1), shopifyProduct(2)], 2: [shopifyProduct(3)], 3: [] };
    const { deps, calls, sleeps } = fakeDeps((url) => ok({ products: pages[page(url)] ?? [] }));
    const progress: number[] = [];
    const result = await readShopCatalog(shopify, deps, { onPage: async (n) => (progress.push(n), true) });
    expect(result).toMatchObject({ ok: true, pages: 3 });
    expect(result.ok && result.rows.map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(calls).toEqual([
      'https://boutique.fr/products.json?limit=250&page=1',
      'https://boutique.fr/products.json?limit=250&page=2',
      'https://boutique.fr/products.json?limit=250&page=3',
    ]);
    expect(sleeps).toEqual([500, 500]);
    expect(progress).toEqual([2, 3]);
  });

  it('stops when the shop ignores the page number and keeps sending the same products', async () => {
    const { deps, calls } = fakeDeps(() => ok({ products: [shopifyProduct(1)] }));
    const result = await readShopCatalog(shopify, deps);
    expect(result).toMatchObject({ ok: true, pages: 2 });
    expect(result.ok && result.rows).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it('follows the WooCommerce X-WP-TotalPages header', async () => {
    const { deps, calls } = fakeDeps((url) => ok([wooProduct(page(url) * 10), wooProduct(page(url) * 10 + 1)], 2));
    const result = await readShopCatalog(woo, deps);
    expect(result.ok && result.rows.map((r) => r.id)).toEqual(['10', '11', '20', '21']);
    expect(calls).toEqual([
      'https://bougies.fr/wp-json/wc/store/v1/products?per_page=100&page=1',
      'https://bougies.fr/wp-json/wc/store/v1/products?per_page=100&page=2',
    ]);
  });

  it('pauses on 429 for the Retry-After delay, retries the same page, then goes on', async () => {
    let refusals = 0;
    const { deps, calls, sleeps } = fakeDeps((url) => {
      if (page(url) === 2 && refusals < 2) {
        refusals++;
        return { ok: false, reason: 'rate_limited', retryAfterSeconds: 4 };
      }
      return ok({ products: page(url) <= 2 ? [shopifyProduct(page(url))] : [] });
    });
    const result = await readShopCatalog(shopify, deps);
    expect(result).toMatchObject({ ok: true, pages: 3 });
    expect(calls.filter((u) => page(u) === 2)).toHaveLength(3);
    expect(sleeps.some((ms) => ms >= 4000)).toBe(true);
  });

  it('gives up after repeated 429 with a clear message, never returning a partial catalogue', async () => {
    const { deps, calls } = fakeDeps((url) => (page(url) === 1 ? ok({ products: [shopifyProduct(1)] }) : { ok: false, reason: 'rate_limited', retryAfterSeconds: null }));
    const result = await readShopCatalog(shopify, deps);
    expect(result).toEqual({ ok: false, error: SHOP_ERRORS.rateLimited });
    expect(calls.filter((u) => page(u) === 2)).toHaveLength(MAX_RATE_LIMIT_RETRIES + 1);
  });

  it('refuses when robots.txt forbids the catalogue', async () => {
    const { deps, calls } = fakeDeps(() => ok({ products: [] }), 'User-agent: *\nDisallow: /products.json');
    expect(await readShopCatalog(shopify, deps)).toEqual({ ok: false, error: SHOP_ERRORS.robots });
    expect(calls).toEqual([]);
  });

  it('explains a WooCommerce Store API that is switched off, and a redirect to another site', async () => {
    const off = fakeDeps(() => ({ ok: false, reason: 'missing', retryAfterSeconds: null }));
    expect(await readShopCatalog(woo, off.deps)).toEqual({ ok: false, error: SHOP_ERRORS.wooApiOff });
    const moved = fakeDeps(() => ({ ok: false, reason: 'other_site', retryAfterSeconds: null }));
    expect(await readShopCatalog(shopify, moved.deps)).toEqual({ ok: false, error: SHOP_ERRORS.otherSite });
  });

  it('flags an address that does not answer like a shop at all', async () => {
    const { deps } = fakeDeps(() => ok({ products: [{ title: 'Pas Shopify' }] }));
    expect(await readShopCatalog(shopify, deps)).toMatchObject({ ok: false, notShop: true });
  });

  it('stops beyond the product cap with the plan message', async () => {
    const { deps, calls } = fakeDeps((url) => ok({ products: [shopifyProduct(page(url) * 2), shopifyProduct(page(url) * 2 + 1)] }));
    const result = await readShopCatalog(shopify, deps, { maxProducts: 3, tooManyError: 'Palier trop petit.' });
    expect(result).toEqual({ ok: false, error: 'Palier trop petit.' });
    expect(calls).toHaveLength(2);
  });

  it('stops when the import is cancelled', async () => {
    const { deps, calls } = fakeDeps((url) => ok({ products: [shopifyProduct(page(url))] }));
    const result = await readShopCatalog(shopify, deps, { onPage: async () => false });
    expect(result).toMatchObject({ ok: false, cancelled: true });
    expect(calls).toHaveLength(1);
  });
});

describe('detectShop', () => {
  it('detects Shopify with a one-product probe at the site root', async () => {
    const { deps, calls } = fakeDeps((url) => (url.includes('/products.json') ? ok({ products: [shopifyProduct(1)] }) : ok([])));
    expect(await detectShop('https://boutique.fr/collections/robes', deps)).toEqual({
      ok: true,
      source: { platform: 'shopify', url: 'https://boutique.fr/products.json' },
    });
    expect(calls).toEqual(['https://boutique.fr/products.json?limit=1&page=1']);
  });

  it('falls back to WooCommerce, and probes it first when the home page says WooCommerce', async () => {
    const handler = (url: string): ShopJsonFetch =>
      url.includes('/wp-json/') ? ok([wooProduct(1)]) : { ok: false, reason: 'missing', retryAfterSeconds: null };
    const plain = fakeDeps(handler);
    expect(await detectShop('https://bougies.fr', plain.deps)).toMatchObject({ ok: true, source: { platform: 'woocommerce' } });
    expect(plain.calls).toHaveLength(2);
    const marked = fakeDeps(handler);
    await detectShop('https://bougies.fr', marked.deps, { html: '<body class="woocommerce">' });
    expect(marked.calls).toEqual(['https://bougies.fr/wp-json/wc/store/v1/products?per_page=1&page=1']);
  });

  it('explains a WooCommerce shop whose Store API is off, PrestaShop, and robots.txt', async () => {
    const off = fakeDeps(() => ({ ok: false, reason: 'missing', retryAfterSeconds: null }));
    expect(await detectShop('https://bougies.fr', off.deps, { html: '<link href="/wp-content/plugins/woocommerce/x.css">' })).toEqual({
      ok: false,
      error: SHOP_ERRORS.wooApiOff,
    });
    const presta = fakeDeps(() => ok({}));
    expect(await detectShop('https://outils.fr', presta.deps, { html: '<meta name="generator" content="PrestaShop" />' })).toEqual({
      ok: false,
      error: SHOP_ERRORS.prestashop,
    });
    expect(presta.calls).toEqual([]);
    const robots = fakeDeps(() => ok({ products: [] }), 'User-agent: *\nDisallow: /');
    expect(await detectShop('https://boutique.fr', robots.deps, { html: '<script src="https://cdn.shopify.com/x.js">' })).toEqual({
      ok: false,
      error: SHOP_ERRORS.robots,
    });
    expect(robots.calls).toEqual([]);
  });

  it('says nothing special about an ordinary site', async () => {
    const { deps } = fakeDeps(() => ({ ok: false, reason: 'missing', retryAfterSeconds: null }));
    expect(await detectShop('https://plombier.fr', deps, { html: '<p>Dépannage</p>' })).toEqual({ ok: false, error: null });
  });
});
