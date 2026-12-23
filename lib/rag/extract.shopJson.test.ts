// Tests pour lib/rag/extract.ts : lecture d'une page du catalogue public d'une boutique (roadmap V2 P3.22).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const dnsLookupMock = vi.fn();
vi.mock('node:dns/promises', () => ({ default: { lookup: (...args: unknown[]) => dnsLookupMock(...args) } }));
vi.mock('@/lib/ai/openai', () => ({ transcribeAudio: vi.fn() }));

const { fetchShopJson } = await import('./extract');

const fetchMock = vi.fn();

function response(status: number, headers: Record<string, string>, body = '') {
  return { ok: status >= 200 && status < 300, status, headers: new Map(Object.entries(headers)), text: async () => body } as unknown as Response;
}

describe('fetchShopJson', () => {
  beforeEach(() => {
    dnsLookupMock.mockReset();
    dnsLookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads a JSON page and the WooCommerce total pages header', async () => {
    fetchMock.mockResolvedValueOnce(response(200, { 'content-type': 'application/json', 'x-wp-totalpages': '12' }, '[{"id":1}]'));
    const read = await fetchShopJson('https://bougies.fr/wp-json/wc/store/v1/products?per_page=100&page=1');
    expect(read).toMatchObject({ ok: true, json: [{ id: 1 }], totalPages: 12 });
  });

  it('has no total pages without the header (Shopify)', async () => {
    fetchMock.mockResolvedValueOnce(response(200, { 'content-type': 'application/json' }, '{"products":[]}'));
    expect(await fetchShopJson('https://boutique.fr/products.json?limit=250&page=1')).toMatchObject({ ok: true, totalPages: null });
  });

  it('does not follow a redirect to another site', async () => {
    fetchMock.mockResolvedValueOnce(response(301, { location: 'https://autre-boutique.fr/products.json' }));
    expect(await fetchShopJson('https://boutique.fr/products.json')).toEqual({ ok: false, reason: 'other_site', retryAfterSeconds: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('classifies 429 with Retry-After, a disabled Store API (404), an HTML answer and a network error', async () => {
    fetchMock.mockResolvedValueOnce(response(429, { 'retry-after': '5' }));
    expect(await fetchShopJson('https://boutique.fr/products.json')).toEqual({ ok: false, reason: 'rate_limited', retryAfterSeconds: 5 });
    fetchMock.mockResolvedValueOnce(response(404, { 'content-type': 'application/json' }, '{"code":"rest_no_route"}'));
    expect(await fetchShopJson('https://bougies.fr/wp-json/wc/store/v1/products')).toEqual({ ok: false, reason: 'missing', retryAfterSeconds: null });
    fetchMock.mockResolvedValueOnce(response(200, { 'content-type': 'text/html' }, '<html>Mot de passe</html>'));
    expect(await fetchShopJson('https://boutique.fr/products.json')).toEqual({ ok: false, reason: 'not_json', retryAfterSeconds: null });
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));
    expect(await fetchShopJson('https://boutique.fr/products.json')).toEqual({ ok: false, reason: 'unavailable', retryAfterSeconds: null });
  });

  it('refuses an internal address before any request', async () => {
    dnsLookupMock.mockResolvedValue([{ address: '10.0.0.5', family: 4 }]);
    expect(await fetchShopJson('https://intranet.boutique.fr/products.json')).toEqual({ ok: false, reason: 'blocked', retryAfterSeconds: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
