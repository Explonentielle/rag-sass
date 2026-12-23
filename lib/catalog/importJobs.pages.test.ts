// Tests pour lib/catalog/importJobs.ts et pageReadEstimate.ts : option de lecture des pages produits (roadmap V2 P3.23).

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/billing/storage', () => ({ getOriginalSizes: vi.fn(), checkStorageCap: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));

const { describeImportJob, prepareCatalogImport } = await import('./importJobs');
const { formatMinutes, pageReadEstimate, pageReadMinutes } = await import('./pageReadEstimate');

const job = {
  status: 'running' as const,
  filename: 'catalogue.csv',
  total: 1000,
  processed: 100,
  created_count: 100,
  updated_count: 0,
  unchanged_count: 0,
  failed_count: 0,
  error_message: null,
  read_product_pages: true,
};

/** Client simulé : `missingColumn` imite une base sans la migration 0070. */
function fakeClient(plan: string, missingColumn = false) {
  const inserted: Record<string, unknown>[] = [];
  const client = {
    storage: { from: () => ({ createSignedUploadUrl: async (path: string) => ({ data: { path, token: 't', signedUrl: `https://s.test/${path}` }, error: null }) }) },
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'organizations' ? { plan } : null, error: null }) }) }),
      insert: (row: Record<string, unknown>) => ({
        select: () => ({
          single: async () => {
            inserted.push(row);
            if (missingColumn && 'read_product_pages' in row) return { data: null, error: { code: 'PGRST204', message: 'colonne inconnue' } };
            return { data: { id: 'job1', ...row }, error: null };
          },
        }),
      }),
    }),
  };
  return { client: client as never, inserted };
}

describe('page reading estimate', () => {
  it('announces about 90 products per minute', () => {
    expect(pageReadMinutes(10)).toBe(1);
    expect(pageReadMinutes(900)).toBe(10);
    expect(formatMinutes(1)).toBe('1 minute');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(90)).toBe('1 h 30');
    expect(pageReadEstimate(8000)).toMatch(/^environ 1 h 29 de plus pour 8\s000 produits$/);
  });
});

describe('describeImportJob with product pages', () => {
  it('announces the longer import before it starts, shows the page step while running, and sums it up at the end', () => {
    expect(describeImportJob({ ...job, status: 'awaiting_confirmation', processed: 0 })).toContain(
      'Lecture des pages produits ensuite : environ 12 minutes de plus pour 1'
    );
    expect(describeImportJob({ ...job, status: 'queued' })).toContain('sans crédits consommés');
    expect(describeImportJob({ ...job, page_stats: { toRead: 800, done: 120, enriched: 100, failed: 5 } })).toContain(
      'Lecture des pages produits : 120 sur 800, 100 fiches complétées, 5 illisibles ou indisponibles.'
    );
    expect(describeImportJob({ ...job, status: 'done', processed: 1000, page_stats: { toRead: 800, done: 800, enriched: 700, failed: 20 } })).toContain(
      'Pages produits : 800 lues, 700 fiches complétées, 20 illisibles ou indisponibles (ces fiches gardent les seules données du catalogue).'
    );
    expect(describeImportJob({ ...job, status: 'done', page_stats: { toRead: 0, done: 0, enriched: 0, failed: 0 } })).toContain(
      'aucune à lire (produits inchangés ou sans lien)'
    );
  });

  it('says nothing about pages without the option', () => {
    const plain = describeImportJob({ ...job, read_product_pages: false });
    expect(plain).toBe('« catalogue.csv » : 100 produits traités sur 1000 (100 ajoutés, 0 mis à jour, 0 inchangés, 0 en échec).');
    const { read_product_pages: _option, ...beforeMigration } = job;
    expect(describeImportJob(beforeMigration)).toBe(plain);
  });
});

describe('prepareCatalogImport with product pages', () => {
  it('records the option, refused like the catalogue below its plan', async () => {
    const pro = fakeClient('pro');
    const res = await prepareCatalogImport(pro.client, { organizationId: 'org1', chatbotId: 'c1', filename: 'catalogue.csv', readProductPages: true });
    expect(res.ok).toBe(true);
    expect(pro.inserted[0]).toMatchObject({ read_product_pages: true });

    const solo = fakeClient('solo');
    expect((await prepareCatalogImport(solo.client, { organizationId: 'org1', chatbotId: 'c1', filename: 'catalogue.csv', readProductPages: true })).ok).toBe(false);
    expect(solo.inserted).toHaveLength(0);
  });

  it('does not send the option when it is not checked', async () => {
    const { client, inserted } = fakeClient('pro');
    await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'catalogue.csv' });
    expect(inserted[0]).not.toHaveProperty('read_product_pages');
  });

  it('records the feed address of an import by address (roadmap V2 P3.26), and nothing for a file', async () => {
    const { client, inserted } = fakeClient('pro');
    await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'flux.xml', sourceUrl: 'https://boutique.test/flux.xml' });
    await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'catalogue.csv' });
    expect(inserted[0]).toMatchObject({ source_url: 'https://boutique.test/flux.xml' });
    expect(inserted[1]).not.toHaveProperty('source_url');
  });

  it('before migration 0070, starts the import without reading pages instead of failing', async () => {
    const { client, inserted } = fakeClient('pro', true);
    const res = await prepareCatalogImport(client, { organizationId: 'org1', chatbotId: 'c1', filename: 'catalogue.csv', readProductPages: true });
    expect(res.ok).toBe(true);
    expect(inserted).toHaveLength(2);
    expect(inserted[1]).not.toHaveProperty('read_product_pages');
  });
});
