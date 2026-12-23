// Tests pour lib/catalog/runCatalogImport.ts : option « Lire aussi la page de chaque produit » (roadmap V2 P3.23).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductPageFetch } from '@/lib/rag/extract';

vi.mock('@/lib/rag/ingest', () => ({ reindexDocumentFromText: vi.fn(async () => ({ status: 'indexed' })) }));
vi.mock('@/lib/catalog/qualityReport', () => ({ catalogQualityReport: vi.fn(async () => ({ rows: 0, rowLabel: 'ligne', issues: [], sampled: false })) }));
vi.mock('@/lib/rag/documentCaps', () => ({ checkDocumentCap: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/lib/documents/deleteDocument', () => ({ deleteDocument: vi.fn(async () => ({ ok: true })) }));
// Réseau simulé : aucune page réelle n'est lue.
const pages = new Map<string, ProductPageFetch>();
const fetchProductPage = vi.fn(async (url: string): Promise<ProductPageFetch> => pages.get(url) ?? { ok: false, reason: 'missing', retryAfterSeconds: null });
vi.mock('@/lib/rag/extract', () => ({
  fetchProductPage: (url: string) => fetchProductPage(url),
  readRobotsRules: async () => ({ allow: [], disallow: [], sitemaps: [] }),
  productPageContent: (html: string) => ({ lines: html.split('|'), productLines: [] }),
}));
// Horloge sans attente : le débit est testé dans productPages.test.ts.
vi.mock('@/lib/catalog/productPages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./productPages')>()),
  systemClock: { now: () => 0, sleep: async () => {} },
}));

const { runCatalogImport } = await import('./runCatalogImport');
const { catalogProducts } = await import('./parseCatalog');
const { reindexDocumentFromText } = await import('@/lib/rag/ingest');
const { hashText } = await import('@/lib/connectors/sourceRefreshRules');
const { logWarn } = await import('@/lib/logger');
const { EMPTY_PAGE_HASH, PAGE_SECTION_HEADING } = await import('./productPages');

const CSV = 'nom;ref;prix;lien\nCircuit Maroc;M1;576 €;https://b.fr/p/m1\nSéjour Crète;C1;562 €;https://b.fr/p/c1\nCamping Bretagne;B1;108 €;https://b.fr/p/b1\n';
const products = catalogProducts([
  { nom: 'Circuit Maroc', ref: 'M1', prix: '576 €', lien: 'https://b.fr/p/m1' },
  { nom: 'Séjour Crète', ref: 'C1', prix: '562 €', lien: 'https://b.fr/p/c1' },
  { nom: 'Camping Bretagne', ref: 'B1', prix: '108 €', lien: 'https://b.fr/p/b1' },
]).products;

const job = {
  id: 'job1',
  organization_id: 'org1',
  chatbot_id: 'c1',
  kind: 'catalog' as const,
  status: 'running' as const,
  filename: 'catalogue.csv',
  file_format: 'csv' as const,
  storage_path: 'org1/c1/imports/catalogue.csv',
  total: 0,
  processed: 0,
  created_count: 0,
  updated_count: 0,
  unchanged_count: 0,
  failed_count: 0,
  error_message: null,
  created_by: 'u1',
  api_key_id: null,
  created_at: '2026-12-23T10:00:00Z',
  started_at: null,
  finished_at: null,
  heartbeat_at: null,
  detected_fields: null,
  confirm_fields: false,
  remove_missing: false,
  removed_count: 0,
  skipped_count: 0,
  new_fields: null,
  analysis: null,
  quality: null,
  file_removed_at: null,
  read_product_pages: true,
  page_stats: null,
};

type ExistingDoc = { id: string; external_id: string; content_hash: string; page_hash?: string | null };

function fakeAdmin(options: { existing?: ExistingDoc[]; plan?: string } = {}) {
  const jobUpdates: Record<string, unknown>[] = [];
  const inserted: Record<string, unknown>[] = [];
  const docUpdates: { row: Record<string, unknown>; id: unknown }[] = [];
  const selects: string[] = [];
  const admin = {
    storage: { from: () => ({ download: async () => ({ data: new Blob([CSV]), error: null }), remove: async () => ({ error: null }) }) },
    from(table: string) {
      if (table === 'chatbots') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { catalog_fields: [], organization_id: 'org1' }, error: null }) }) }) };
      }
      if (table === 'organizations') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { plan: options.plan ?? 'pro' }, error: null }) }) }) };
      }
      if (table === 'import_jobs') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status: 'running' } }) }) }),
          update: (row: Record<string, unknown>) => ({ eq: async () => (jobUpdates.push(row), { error: null }) }),
        };
      }
      return {
        select: (columns: string) => (
          selects.push(columns), { eq: () => ({ eq: () => ({ range: async () => ({ data: options.existing ?? [], error: null }) }) }) }
        ),
        insert: (row: Record<string, unknown>) => ({
          select: () => ({ single: async () => (inserted.push(row), { data: { id: `doc-${inserted.length}` }, error: null }) }),
        }),
        update: (row: Record<string, unknown>) => ({ eq: async (_c: string, id: unknown) => (docUpdates.push({ row, id }), { error: null }) }),
      };
    },
  };
  return { admin: admin as never, jobUpdates, inserted, docUpdates, selects };
}

const ok = (html: string, url: string): ProductPageFetch => ({ ok: true, html, url: new URL(url) });
const indexedTexts = () => vi.mocked(reindexDocumentFromText).mock.calls.map(([, p]) => p.text);

describe('runCatalogImport with product pages', () => {
  beforeEach(() => {
    vi.mocked(reindexDocumentFromText).mockClear();
    vi.mocked(logWarn).mockClear();
    fetchProductPage.mockClear();
    pages.clear();
  });

  it('adds the page text after the catalogue, and a page in error leaves the catalogue sheet alone without failing', async () => {
    pages.set('https://b.fr/p/m1', ok('Riad avec piscine à Marrakech.|Guide francophone.', 'https://b.fr/p/m1'));
    pages.set('https://b.fr/p/b1', { ok: false, reason: 'unavailable', retryAfterSeconds: null });
    const { admin, inserted, jobUpdates } = fakeAdmin();
    await runCatalogImport(admin, job);

    expect(fetchProductPage).toHaveBeenCalledTimes(3);
    const [maroc, crete, bretagne] = indexedTexts();
    expect(maroc).toMatch(/^# Circuit Maroc\n- ref : M1\n/);
    expect(maroc).toContain(`\n\n${PAGE_SECTION_HEADING}\nRiad avec piscine à Marrakech.\nGuide francophone.`);
    expect(maroc.indexOf(PAGE_SECTION_HEADING)).toBeGreaterThan(maroc.indexOf('- Lien : https://b.fr/p/m1'));
    expect(crete).not.toContain(PAGE_SECTION_HEADING);
    expect(bretagne).not.toContain(PAGE_SECTION_HEADING);

    expect(inserted[0].page_hash).toBe(hashText(`${PAGE_SECTION_HEADING}\nRiad avec piscine à Marrakech.\nGuide francophone.`));
    // 404 : lue, rien à ajouter, pas relue ; échec passager : empreinte absente, relue au prochain import.
    expect(inserted[1].page_hash).toBe(EMPTY_PAGE_HASH);
    expect(inserted[2]).not.toHaveProperty('page_hash');
    expect(jobUpdates.at(-1)).toMatchObject({
      status: 'done',
      created_count: 3,
      failed_count: 0,
      page_stats: { toRead: 3, done: 3, enriched: 1, failed: 2 },
    });
  });

  it('rechecks the plan on the worker: no page is read without the catalogue plan', async () => {
    const { admin, jobUpdates } = fakeAdmin({ plan: 'solo' });
    await runCatalogImport(admin, job);
    expect(fetchProductPage).not.toHaveBeenCalled();
    expect(logWarn).toHaveBeenCalledWith('catalog_import.pages_plan_refused', expect.anything());
    expect(indexedTexts().every((t) => !t.includes(PAGE_SECTION_HEADING))).toBe(true);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done' });
    expect(jobUpdates.some((u) => 'page_stats' in u)).toBe(false);
  });

  it('on reimport, reads only the pages of new or modified products and of pages never read', async () => {
    pages.set('https://b.fr/p/c1', ok('Vue sur la mer.', 'https://b.fr/p/c1'));
    const { admin, docUpdates, inserted, jobUpdates } = fakeAdmin({
      existing: [
        // Inchangé, page déjà lue : rien.
        { id: 'd-maroc', external_id: 'M1', content_hash: hashText(products[0].markdown), page_hash: 'deja-lue' },
        // Inchangé, page jamais lue : lue, réindexé avec le texte de la page.
        { id: 'd-crete', external_id: 'C1', content_hash: hashText(products[1].markdown), page_hash: null },
        // Modifié dans le fichier : relu (404 ici), réindexé avec le catalogue seul.
        { id: 'd-bretagne', external_id: 'B1', content_hash: 'ancienne empreinte', page_hash: 'ancienne page' },
      ],
    });
    await runCatalogImport(admin, job);

    expect(fetchProductPage.mock.calls.map(([url]) => url)).toEqual(['https://b.fr/p/c1', 'https://b.fr/p/b1']);
    expect(inserted).toHaveLength(0);
    expect(docUpdates.map((u) => u.id)).toEqual(['d-crete', 'd-bretagne']);
    expect(docUpdates[0].row.page_hash).toBe(hashText(`${PAGE_SECTION_HEADING}\nVue sur la mer.`));
    expect(docUpdates[1].row.page_hash).toBe(EMPTY_PAGE_HASH);
    expect(jobUpdates.at(-1)).toMatchObject({ status: 'done', unchanged_count: 1, updated_count: 2, page_stats: { toRead: 2, done: 2 } });
  });

  it('remembers a page with nothing useful without reindexing an unchanged product', async () => {
    const { admin, docUpdates } = fakeAdmin({
      existing: products.map((p, i) => ({ id: `d${i}`, external_id: p.key, content_hash: hashText(p.markdown), page_hash: null })),
    });
    await runCatalogImport(admin, job);
    expect(reindexDocumentFromText).not.toHaveBeenCalled();
    expect(docUpdates.map((u) => u.row)).toEqual([{ page_hash: EMPTY_PAGE_HASH }, { page_hash: EMPTY_PAGE_HASH }, { page_hash: EMPTY_PAGE_HASH }]);
  });

  it('without the option, reads no page; a modified product loses its page part', async () => {
    const { admin, docUpdates, selects } = fakeAdmin({
      existing: [{ id: 'd-maroc', external_id: 'M1', content_hash: 'ancienne empreinte', page_hash: 'ancienne page' }],
    });
    await runCatalogImport(admin, { ...job, read_product_pages: false });
    expect(fetchProductPage).not.toHaveBeenCalled();
    expect(selects[0]).not.toContain('page_hash');
    expect(docUpdates[0].row).toMatchObject({ page_hash: null });
  });

  it('before migration 0070 (no column), the import is exactly the one from before', async () => {
    const { read_product_pages: _option, page_stats: _stats, ...oldJob } = job;
    const { admin, docUpdates, inserted, jobUpdates } = fakeAdmin({
      existing: [{ id: 'd-maroc', external_id: 'M1', content_hash: 'ancienne empreinte' }],
    });
    await runCatalogImport(admin, oldJob);
    expect(fetchProductPage).not.toHaveBeenCalled();
    expect(docUpdates[0].row).not.toHaveProperty('page_hash');
    expect(inserted.every((r) => !('page_hash' in r))).toBe(true);
    expect(jobUpdates.some((u) => 'page_stats' in u)).toBe(false);
  });
});
