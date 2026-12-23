// Tests pour lib/catalog/runCatalogImport.ts : catalogue d'une boutique Shopify ou WooCommerce lu par le travailleur (roadmap V2 P3.22).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogField, ImportJobRow, OrgPlan } from '@/types/database';
import type { ShopJsonFetch } from '@/lib/rag/extract';

vi.mock('@/lib/rag/ingest', () => ({ reindexDocumentFromText: vi.fn(async () => ({ status: 'indexed' })) }));
vi.mock('@/lib/catalog/qualityReport', () => ({ catalogQualityReport: vi.fn(async () => ({ rows: 0, rowLabel: 'ligne', issues: [], sampled: false })) }));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/documents/deleteDocument', () => ({ deleteDocument: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/billing/storage', () => ({ checkStorageCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/catalog/catalogSync', () => ({ fetchCatalogFeed: vi.fn(), recordSyncOutcome: vi.fn(async () => undefined) }));
vi.mock('@/lib/rag/extract', () => ({ fetchShopJson: vi.fn(), readRobotsRules: vi.fn(async () => ({ allow: [], disallow: [], sitemaps: [] })) }));
// Horloge sans attente : le délai de 500 ms entre deux pages est testé dans shopImport.test.ts.
vi.mock('@/lib/catalog/productPages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/catalog/productPages')>()),
  systemClock: { now: () => 0, sleep: async () => undefined },
}));

const { runCatalogImport } = await import('./runCatalogImport');
const { fetchCatalogFeed, recordSyncOutcome } = await import('@/lib/catalog/catalogSync');
const { fetchShopJson } = await import('@/lib/rag/extract');
const { checkStorageCap } = await import('@/lib/billing/storage');
const { deleteDocument } = await import('@/lib/documents/deleteDocument');
const { reindexDocumentFromText } = await import('@/lib/rag/ingest');
const { logInfo } = await import('@/lib/logger');
const { shopPointer } = await import('./shopImport');
const { CATALOG_PLAN_ERROR } = await import('./catalogAccess');

const FIELDS: CatalogField[] = [{ key: 'prix', label: 'Prix', type: 'prix', unit: null, columns: [], examples: [] }];
const SHOP = { platform: 'shopify' as const, url: 'https://maboutique.fr/products.json' };

function product(id: number, price = '19.90') {
  return {
    id,
    title: `Robe lin ${id}`,
    handle: `robe-lin-${id}`,
    body_html: '<p>Robe en <em>lin lavé</em>.</p>',
    vendor: 'Atelier Sud',
    product_type: 'Robes',
    tags: ['été'],
    variants: [
      { id: id * 10, title: 'S', sku: `R${id}S`, available: true, price, compare_at_price: null },
      { id: id * 10 + 1, title: 'M', sku: `R${id}M`, available: false, price, compare_at_price: null },
    ],
    images: [{ src: `https://cdn.shopify.com/robe-${id}.jpg` }],
    options: [{ name: 'Taille', values: ['S', 'M'] }],
  };
}

function shopPages(pages: unknown[][]) {
  vi.mocked(fetchShopJson).mockImplementation(async (url: string): Promise<ShopJsonFetch> => {
    const page = Number(new URL(url).searchParams.get('page'));
    return { ok: true, json: { products: pages[page - 1] ?? [] }, url: new URL(url), totalPages: null };
  });
}

const job: ImportJobRow = {
  id: 'job1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  kind: 'catalog',
  status: 'running',
  filename: 'Boutique Shopify maboutique.fr.json',
  file_format: 'json',
  storage_path: 'org1/c1/imports/x-Boutique-Shopify-maboutique.fr.json',
  total: 0,
  processed: 0,
  created_count: 0,
  updated_count: 0,
  unchanged_count: 0,
  failed_count: 0,
  error_message: null,
  created_by: null,
  api_key_id: null,
  created_at: '2026-12-23T05:00:00Z',
  started_at: null,
  finished_at: null,
  heartbeat_at: null,
  detected_fields: null,
  confirm_fields: true,
  remove_missing: false,
  removed_count: 0,
  skipped_count: 0,
  new_fields: null,
  analysis: null,
  quality: null,
  file_removed_at: null,
  read_product_pages: false,
  source_url: SHOP.url,
  auto_sync: false,
};

function fakeAdmin(catalogFields: CatalogField[] | null, plan: OrgPlan = 'pro', stored: Buffer = shopPointer(SHOP)) {
  const jobUpdates: Record<string, unknown>[] = [];
  const download = vi.fn(async () => ({ data: new Blob([new Uint8Array(stored)]), error: null }));
  const admin = {
    storage: { from: () => ({ download, remove: async () => ({ error: null }) }) },
    from(table: string) {
      if (table === 'organizations') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan }, error: null }) }) }) };
      }
      if (table === 'import_jobs') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { status: 'running' } }),
              not: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
            }),
          }),
          update: (row: Record<string, unknown>) => ({ eq: async () => (jobUpdates.push(row), { error: null }) }),
        };
      }
      if (table === 'chatbots') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { catalog_fields: catalogFields, organization_id: 'org1' }, error: null }) }) }),
          update: () => ({ eq: async () => ({ error: null }) }),
        };
      }
      return {
        // Un produit déjà là et absent de la boutique : retiré seulement si l'option est cochée.
        select: () => ({ eq: () => ({ eq: () => ({ range: async () => ({ data: [{ id: 'old', external_id: '999', content_hash: 'h', storage_path: null }], error: null }) }) }) }),
        insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'doc' }, error: null }) }) }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
    },
  };
  return { admin: admin as never, jobUpdates, download };
}

describe('runCatalogImport, Shopify or WooCommerce shop read by the worker', () => {
  beforeEach(() => {
    vi.mocked(fetchShopJson).mockReset();
    vi.mocked(fetchCatalogFeed).mockReset();
    vi.mocked(recordSyncOutcome).mockClear();
    vi.mocked(deleteDocument).mockClear();
    vi.mocked(reindexDocumentFromText).mockClear();
    vi.mocked(checkStorageCap).mockClear();
    vi.mocked(logInfo).mockClear();
  });

  it('reads every page of the shop named by the deposited file, then imports its products like a file', async () => {
    shopPages([[product(1), product(2)], [product(3)]]);
    const { admin, jobUpdates, download } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, job);

    expect(download).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetchShopJson).mock.calls.map(([url]) => url)).toEqual([
      'https://maboutique.fr/products.json?limit=250&page=1',
      'https://maboutique.fr/products.json?limit=250&page=2',
      'https://maboutique.fr/products.json?limit=250&page=3',
    ]);
    // Signe de vie et avancement pendant la lecture des pages.
    expect(jobUpdates.filter((u) => u.heartbeat_at && u.processed !== undefined).map((u) => u.processed)).toEqual(expect.arrayContaining([2, 3]));
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(3);
    const text = vi.mocked(reindexDocumentFromText).mock.calls[0][1].text;
    expect(text).toContain('Prix : 19,90');
    expect(text).toContain('Taille : S, M');
    expect(text).toContain('Lien : https://maboutique.fr/products/robe-lin-1');
    expect(text).not.toContain('<em>');
    expect(deleteDocument).not.toHaveBeenCalled();
    expect(checkStorageCap).not.toHaveBeenCalled();
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', created_count: 3 });
    // Journaux : plateforme et compteurs, jamais l'adresse de la boutique.
    expect(JSON.stringify(vi.mocked(logInfo).mock.calls)).not.toContain('maboutique.fr');
  });

  it('proposes the fields to confirm on a first import, prices and stock included', async () => {
    shopPages([[product(1), product(2, '35.00')]]);
    const { admin, jobUpdates } = fakeAdmin(null);
    await runCatalogImport(admin, job);

    const waiting = jobUpdates.find((u) => u.status === 'awaiting_confirmation');
    expect(waiting).toMatchObject({ total: 2 });
    const labels = (waiting?.detected_fields as CatalogField[]).map((f) => f.label);
    expect(labels).toEqual(expect.arrayContaining(['Prix', 'Disponibilité', 'Taille', 'Catégorie']));
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
  });

  it('refuses on a plan without catalogue, before any request to the shop', async () => {
    const { admin, jobUpdates } = fakeAdmin(FIELDS, 'solo');
    await runCatalogImport(admin, job);

    expect(fetchShopJson).not.toHaveBeenCalled();
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'error', error_message: CATALOG_PLAN_ERROR });
  });

  it('stops reading beyond the plan document cap', async () => {
    const { admin, jobUpdates } = fakeAdmin(FIELDS, 'pro');
    // Palier Pro : 10 000 documents ; la boutique simulée renvoie sans fin des produits nouveaux.
    vi.mocked(fetchShopJson).mockImplementation(async (url: string) => {
      const page = Number(new URL(url).searchParams.get('page'));
      return { ok: true, json: { products: Array.from({ length: 250 }, (_, i) => product(page * 1000 + i)) }, url: new URL(url), totalPages: null };
    });
    await runCatalogImport(admin, job);

    expect(vi.mocked(fetchShopJson).mock.calls.length).toBe(41);
    expect(String(jobUpdates.at(-1)?.error_message)).toContain('le palier Pro permet 10000 documents');
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
  });

  it('keeps a plain file import untouched', async () => {
    const { admin, download } = fakeAdmin(FIELDS, 'pro', Buffer.from('nom;ref;prix\nA;1;3 €\n'));
    await runCatalogImport(admin, { ...job, file_format: 'csv', source_url: null });

    expect(download).toHaveBeenCalledTimes(1);
    expect(fetchShopJson).not.toHaveBeenCalled();
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(1);
  });

  it('rereads the shop for the daily automatic update, removes absent products, and counts a success', async () => {
    shopPages([[product(1), product(2)]]);
    const { admin, jobUpdates, download } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, { ...job, auto_sync: true, remove_missing: true });

    expect(download).not.toHaveBeenCalled();
    expect(fetchCatalogFeed).not.toHaveBeenCalled();
    expect(reindexDocumentFromText).toHaveBeenCalledTimes(2);
    expect(deleteDocument).toHaveBeenCalledTimes(1);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', created_count: 2, removed_count: 1 });
    expect(recordSyncOutcome).toHaveBeenCalledWith(admin, expect.objectContaining({ id: 'job1' }), true);
  });

  it('fails the automatic update without touching the catalogue when the Store API is switched off', async () => {
    vi.mocked(fetchShopJson).mockResolvedValue({ ok: false, reason: 'missing', retryAfterSeconds: null });
    const { admin, jobUpdates } = fakeAdmin(FIELDS);
    const woo = 'https://bougies.fr/wp-json/wc/store/v1/products';
    await runCatalogImport(admin, { ...job, auto_sync: true, remove_missing: true, source_url: woo });

    expect(deleteDocument).not.toHaveBeenCalled();
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
    expect(String(jobUpdates.at(-1)?.error_message)).toContain('Store API');
    expect(recordSyncOutcome).toHaveBeenCalledWith(admin, expect.objectContaining({ id: 'job1' }), false);
  });

  it('falls back to a plain feed when a saved products.json address is not a Shopify shop', async () => {
    vi.mocked(fetchShopJson).mockImplementation(async (url: string) => ({ ok: true, json: { products: [{ nom: 'A' }] }, url: new URL(url), totalPages: null }));
    vi.mocked(fetchCatalogFeed).mockResolvedValue({ ok: true, buffer: Buffer.from('{"products":[{"nom":"A","ref":"1"}]}'), filename: 'products.json', format: 'json' });
    const { admin, jobUpdates } = fakeAdmin(FIELDS);
    await runCatalogImport(admin, { ...job, auto_sync: true, source_url: 'https://api.fournisseur.fr/products.json' });

    expect(fetchCatalogFeed).toHaveBeenCalledWith('https://api.fournisseur.fr/products.json');
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', created_count: 1 });
  });
});
